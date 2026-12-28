import { Logger, Optional, type OnApplicationBootstrap } from '@nestjs/common';
import { WorkerHost } from '@nestjs/bullmq';
import {
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  context,
  isSpanContextValid,
  propagation,
  trace,
} from '@opentelemetry/api';
import { DelayedError, UnrecoverableError, type Job } from 'bullmq';
import type { Counter, Histogram } from 'prom-client';
import { CoreConfigService } from '@packages/config/index.js';
import {
  IDEMPOTENCY_OUTCOME,
  IDEMPOTENCY_SCOPE,
  IdempotencyRegistryService,
  computeIdempotencyFingerprint,
  defaultIdempotencyRegistry,
  defaultModuleStateRegistry,
  normalizeIdempotencyKey,
} from '@packages/kernel/index.js';
import { RequestContextService } from '@packages/logging/index.js';
import { MetricsRegistryService } from '@packages/metrics/index.js';
import {
  JobError,
  QUEUE_PROFILES,
  classifyJobError,
  logLifecycle,
  parseEnvelope,
  resolveScheduledTaskId,
  scheduledEnvelope,
  toUnrecoverable,
  type MessageEnvelope,
  type QueueName,
} from '@packages/messaging/index.js';
import { JobProgressTrackerService, withJobExecutionTimeout } from '@packages/queue/index.js';

const TOPIC_PREFIX_TO_MODULE: ReadonlyArray<readonly [prefix: string, moduleName: string]> = [
  ['workflows.', 'workflows'],
  ['calendar.', 'calendar'],
  ['outbox.', 'outbox'],
  ['idempotency.', 'idempotency'],
  ['reconciliation.', 'reconciliation'],
  ['backup.', 'backup-ops'],
  ['dr.', 'dr-ops'],
  ['compliance.', 'compliance'],
  ['data_governance.', 'data-governance'],
  ['data-governance.', 'data-governance'],
  ['privileged_access.', 'privileged-access'],
  ['privileged-access.', 'privileged-access'],
  ['payments.', 'payments'],
  ['webhooks.', 'webhooks'],
  ['inbound-webhooks.', 'inbound-webhooks'],
  ['internal-requests.', 'internal-requests'],
  ['imports.', 'imports'],
  ['exports.', 'exports'],
  ['reports.', 'reports'],
  ['search.', 'search'],
  ['files.', 'files'],
  ['notification-delivery.', 'notification-delivery'],
  ['templates.', 'templates'],
  ['database.', 'database-ops'],
];

/**
 * Việc do module khác gửi vào nhưng chạy bằng bộ máy của một module tùy chọn: module đó được cài
 * mà đang tắt thì hoãn, còn bản cài không có module đó thì vẫn chạy như cũ.
 */
const OPTIONAL_ENGINE_TOPIC_PREFIXES: ReadonlyArray<readonly [prefix: string, moduleName: string]> =
  [
    ['notifications.', 'notification-delivery'],
    ['users.import', 'imports'],
    ['users.export', 'exports'],
    ['users.report', 'reports'],
  ];

const DISABLED_MODULE_RETRY_DELAY_MS = 10 * 60_000;
const DISABLED_MODULE_MAX_JOB_AGE_MS = 7 * 24 * 60 * 60_000;

/** Module có được cài trong bản này nhưng đang bị tắt */
export function isInstalledButSwitchedOff(moduleName: string): boolean {
  return (
    defaultModuleStateRegistry.isModuleBootEnabled(moduleName) &&
    !defaultModuleStateRegistry.isModuleEnabled(moduleName)
  );
}

function resolveJobOwnerModule(envelope: MessageEnvelope): string | null {
  const payload = envelope.payload as Record<string, unknown> | null | undefined;
  if (payload && typeof payload === 'object' && typeof payload['module'] === 'string') {
    const rawMod = payload['module'].trim().toLowerCase();
    if (rawMod) return rawMod;
  }
  const topicLower = envelope.topic.trim().toLowerCase();
  for (const [prefix, mod] of TOPIC_PREFIX_TO_MODULE) {
    if (topicLower.startsWith(prefix)) return mod;
  }
  for (const [prefix, mod] of OPTIONAL_ENGINE_TOPIC_PREFIXES) {
    if (topicLower.startsWith(prefix) && isInstalledButSwitchedOff(mod)) return mod;
  }
  return null;
}

/**
 * Lớp cơ sở dùng chung cho các BullMQ Worker Processor trên các hàng đợi (`system.critical`,
 * `system.notifications`, `system.heavy`, `system.events`).
 * Tự động xử lý:
 * - Thiết lập số lượng worker đồng thời (`concurrency`) theo cấu hình môi trường
 * - Ghi nhận Prometheus metrics & Lifecycle logs (`received`, `completed`, `failed`, `dead_lettered`)
 * - Giới hạn thời gian chờ thực thi (`timeoutMs`) chống treo worker
 * - Kiểm tra tín hiệu huỷ hợp tác (`Cooperative Cancellation`)
 * - Lưu trữ danh sách job thất bại cuối cùng vào `FailedJobArchive` và chặn retry lỗi không phục hồi được
 */
export abstract class BaseQueueProcessor extends WorkerHost implements OnApplicationBootstrap {
  protected abstract readonly logger: Logger;
  public abstract readonly queueName: QueueName;

  private readonly consumed: Counter<'queue' | 'channel' | 'result'>;
  private readonly published: Counter<'queue' | 'channel' | 'result'>;
  private readonly duration: Histogram<'queue' | 'channel'>;
  private readonly wait: Histogram<'queue'>;
  private readonly attemptFailures: Counter<'queue' | 'channel' | 'final'>;
  private readonly recovered: Counter<'queue'>;
  private readonly timeouts: Counter<'queue' | 'channel'>;
  private readonly retries: Counter<'queue' | 'channel' | 'reason'>;
  /** Số job đã xử lý xong (thành công hoặc lỗi) từ khi process chạy — để tính job/phút. */
  public processed = 0;

  constructor(
    protected readonly config: CoreConfigService,
    metrics: MetricsRegistryService,
    @Optional() protected readonly progressTracker?: JobProgressTrackerService,
    @Optional()
    protected readonly idempotencyRegistry: IdempotencyRegistryService = defaultIdempotencyRegistry,
  ) {
    super();
    this.consumed = metrics.counter('messages_consumed_total', 'Messages consumed', [
      'queue',
      'channel',
      'result',
    ]);
    this.published = metrics.counter('messages_published_total', 'Messages published', [
      'queue',
      'channel',
      'result',
    ]);
    this.duration = metrics.histogram('job_duration_seconds', 'Job processing duration', [
      'queue',
      'channel',
    ]);
    this.wait = metrics.histogram('job_wait_seconds', 'Time from enqueue to processing', ['queue']);
    this.attemptFailures = metrics.counter(
      'job_attempt_failures_total',
      'Failed job attempts (final = no attempts left)',
      ['queue', 'channel', 'final'],
    );
    this.recovered = metrics.counter('job_recovered_total', 'Jobs that succeeded after a retry', [
      'queue',
    ]);
    this.timeouts = metrics.counter(
      'job_timeouts_total',
      'Total background jobs that exceeded execution timeout',
      ['queue', 'channel'],
    );
    this.retries = metrics.counter(
      'job_retries_total',
      'Total background job retry attempts scheduled by queue, channel and error type',
      ['queue', 'channel', 'reason'],
    );
  }

  /** Số luồng xử lý đồng thời của processor này (đọc từ cấu hình môi trường). */
  public abstract get concurrency(): number;

  /** Cấu hình mức độ concurrency cho BullMQ worker khi ứng dụng hoàn tất bootstrap */
  public onApplicationBootstrap(): void {
    if (this.worker) {
      this.worker.concurrency = this.concurrency;
    }
  }

  /** Xác định thời gian chờ tối đa (ms) cho một job trước khi bị ngắt Timeout */
  public resolveExecutionTimeoutMs(envelope: MessageEnvelope): number {
    const metaTimeout = envelope.meta?.timeoutMs;
    if (typeof metaTimeout === 'number' && metaTimeout > 0) {
      return metaTimeout;
    }
    const profile = QUEUE_PROFILES[this.queueName];
    return profile?.defaultTimeoutMs ?? this.config.runtime.worker.jobTimeoutMs ?? 60_000;
  }

  /** Tiếp nhận, xác thực envelope và thực thi xử lý một BullMQ job */
  public async process(job: Job, token?: string): Promise<unknown> {
    const envelope = parseEnvelope(job.data) ?? scheduledEnvelope(job);
    if (!envelope) {
      this.consumed.inc({ queue: job.queueName, channel: job.name, result: 'failed' });
      throw new UnrecoverableError(`Malformed envelope for job ${job.id ?? '?'}`);
    }

    const attempt = (job.attemptsMade ?? 0) + 1;
    const jobId = String(job.id ?? envelope.id);
    const ownerModule = resolveJobOwnerModule(envelope);
    if (ownerModule && !defaultModuleStateRegistry.isModuleEnabled(ownerModule)) {
      return this.holdJobOfDisabledModule(job, envelope, ownerModule, token);
    }

    logLifecycle(job, 'received', {
      attempt,
      runtime: 'worker',
      consumer: this.constructor.name,
    });

    if (job.repeatJobKey && job.attemptsMade === 0 && job.attemptsStarted <= 1) {
      this.published.inc({ queue: job.queueName, channel: envelope.topic, result: 'success' });
    }
    if (job.timestamp > 0) {
      this.wait.observe(
        { queue: job.queueName },
        Math.max(0, ((job.processedOn ?? Date.now()) - job.timestamp) / 1000),
      );
    }

    const startedMs = Date.now();
    const waitMs =
      job.timestamp > 0 ? Math.max(0, (job.processedOn ?? Date.now()) - job.timestamp) : null;
    const end = this.duration.startTimer({ queue: job.queueName, channel: envelope.topic });
    const timeoutMs = this.resolveExecutionTimeoutMs(envelope);
    const scheduledTaskId = resolveScheduledTaskId(job) ?? envelope.meta?.index?.['taskId'] ?? null;
    const jobBusinessKey = normalizeIdempotencyKey(envelope.meta?.idempotencyKey);
    const jobScopeTarget = `${job.queueName}:${envelope.topic}`;
    let lockAcquired = false;
    let jobIdempotencyRecordId: number | null = null;
    let jobIdempotencyLockAcquired = false;

    const parentTraceCtx = envelope.meta?.traceContext
      ? propagation.extract(ROOT_CONTEXT, envelope.meta.traceContext)
      : ROOT_CONTEXT;
    const tracer = trace.getTracer('core-framework');
    const consumerSpan = tracer.startSpan(
      `queue.process ${job.queueName}/${envelope.topic}`,
      {
        kind: SpanKind.CONSUMER,
        attributes: {
          'core.span.category': 'job',
          'messaging.system': 'bullmq',
          'messaging.destination.name': job.queueName,
          'messaging.operation.name': 'process',
          'messaging.message.id': jobId,
          'messaging.message.topic': envelope.topic,
          'job.attempt': attempt,
          ...(waitMs !== null ? { 'job.wait_ms': waitMs } : {}),
        },
      },
      parentTraceCtx,
    );
    const consumerSc = consumerSpan.spanContext();
    const traceId = isSpanContextValid(consumerSc)
      ? consumerSc.traceId
      : (envelope.traceId ?? undefined);
    const spanId = isSpanContextValid(consumerSc) ? consumerSc.spanId : undefined;

    try {
      if (this.progressTracker) {
        await this.progressTracker.assertNotCancelled(job.queueName, jobId, job);
      }

      if (jobBusinessKey && this.idempotencyRegistry.isReady()) {
        const jobFingerprint = computeIdempotencyFingerprint(envelope.payload ?? null);
        const acquired = await this.idempotencyRegistry.acquire({
          scope: IDEMPOTENCY_SCOPE.JOB,
          scopeTarget: jobScopeTarget,
          idempotencyKey: jobBusinessKey,
          requestFingerprint: jobFingerprint,
          ttlSec: envelope.meta?.idempotencyTtlSec ?? undefined,
          lockOwner: jobId,
          clientIdentifier: envelope.producer
            ? `producer:${envelope.producer}`
            : `queue:${job.queueName}`,
          correlationId: envelope.correlationId ?? envelope.id,
          allowSameOwnerRetry: true,
        });

        if (acquired.outcome === IDEMPOTENCY_OUTCOME.REPLAYED) {
          logLifecycle(job, 'skipped', {
            attempt,
            runtime: 'worker',
            consumer: this.constructor.name,
            error: `Idempotent duplicate skipped for job business key "${jobBusinessKey}"`,
          });
          this.consumed.inc({ queue: job.queueName, channel: envelope.topic, result: 'success' });
          consumerSpan.setAttribute('job.skipped', 'idempotent_duplicate');
          consumerSpan.setStatus({ code: SpanStatusCode.OK });
          return {
            skipped: true,
            duplicate: true,
            reason: 'idempotent_duplicate',
            idempotencyKey: jobBusinessKey,
            previousResult: acquired.response?.body ?? null,
          };
        }

        if (acquired.outcome === IDEMPOTENCY_OUTCOME.PAYLOAD_MISMATCH) {
          throw new JobError(
            'IDEMPOTENCY_PAYLOAD_MISMATCH',
            `Job business key "${jobBusinessKey}" on "${jobScopeTarget}" was reused with mismatched payload`,
            { retryable: false },
          );
        }

        if (acquired.outcome === IDEMPOTENCY_OUTCOME.IN_PROGRESS) {
          throw new JobError(
            'IDEMPOTENCY_IN_PROGRESS',
            `Another job with business key "${jobBusinessKey}" on "${jobScopeTarget}" is currently in progress`,
            { retryable: true },
          );
        }

        jobIdempotencyRecordId = acquired.recordId;
        jobIdempotencyLockAcquired = acquired.persisted;
      }

      if (scheduledTaskId && this.progressTracker) {
        const lockRes = await this.progressTracker.acquireScheduledTaskLock(
          scheduledTaskId,
          jobId,
          this.config.scheduler?.lockTtlSec,
        );
        if (!lockRes.acquired) {
          logLifecycle(job, 'skipped', {
            attempt,
            runtime: 'worker',
            consumer: this.constructor.name,
            error: `Overlap prevented: task "${scheduledTaskId}" is already locked by execution "${lockRes.holder ?? 'unknown'}"`,
          });
          consumerSpan.setAttribute('job.skipped', 'overlap_prevented');
          consumerSpan.setStatus({ code: SpanStatusCode.OK });
          return {
            skipped: true,
            reason: 'overlap_prevented',
            taskId: scheduledTaskId,
            holderExecutionId: lockRes.holder,
          };
        }
        lockAcquired = true;
      }

      const activeSpanCtx = trace.setSpan(parentTraceCtx, consumerSpan);
      const result = await context.with(activeSpanCtx, () =>
        RequestContextService.runWith(
          {
            correlationId: envelope.correlationId ?? envelope.id,
            ...(traceId ? { traceId } : {}),
            ...(spanId ? { spanId } : {}),
            jobId,
            source: { kind: 'job', id: jobId, name: job.name, detail: job.queueName },
          },
          () =>
            withJobExecutionTimeout(
              () => this.handle(envelope, job),
              timeoutMs,
              `${job.queueName}/${envelope.topic}`,
            ),
        ),
      );

      if (jobIdempotencyLockAcquired && jobBusinessKey) {
        await this.idempotencyRegistry.complete({
          scope: IDEMPOTENCY_SCOPE.JOB,
          scopeTarget: jobScopeTarget,
          idempotencyKey: jobBusinessKey,
          recordId: jobIdempotencyRecordId,
          lockOwner: jobId,
          statusCode: 200,
          responseBody: result,
        });
      }

      if (scheduledTaskId && this.progressTracker) {
        await this.progressTracker.recordScheduledTaskCheckpoint(scheduledTaskId, Date.now());
      }

      logLifecycle(job, 'completed', {
        attempt,
        runtime: 'worker',
        consumer: this.constructor.name,
        ms: Math.max(0, Date.now() - startedMs),
      });
      this.consumed.inc({ queue: job.queueName, channel: envelope.topic, result: 'success' });
      if (job.attemptsMade > 0) this.recovered.inc({ queue: job.queueName });
      consumerSpan.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (err) {
      this.consumed.inc({ queue: job.queueName, channel: envelope.topic, result: 'failed' });
      const info = classifyJobError(err);
      consumerSpan.recordException(err instanceof Error ? err : new Error(info.message));
      consumerSpan.setStatus({ code: SpanStatusCode.ERROR, message: info.message });

      if (jobIdempotencyLockAcquired && jobBusinessKey) {
        await this.idempotencyRegistry
          .fail({
            scope: IDEMPOTENCY_SCOPE.JOB,
            scopeTarget: jobScopeTarget,
            idempotencyKey: jobBusinessKey,
            recordId: jobIdempotencyRecordId,
            lockOwner: jobId,
            errorCode: info.type,
            errorMessage: info.message,
          })
          .catch(() => undefined);
      }
      const maxAttempts = Math.max(1, job.opts?.attempts ?? 1);
      const unrecoverable = info.retryable === false;
      const final = unrecoverable || attempt >= maxAttempts;

      this.attemptFailures.inc({
        queue: job.queueName,
        channel: envelope.topic,
        final: String(final),
      });
      if (info.type === 'Timeout' || /timeout/i.test(info.type)) {
        this.timeouts.inc({ queue: job.queueName, channel: envelope.topic });
      }
      if (!final) {
        this.retries.inc({
          queue: job.queueName,
          channel: envelope.topic,
          reason: info.type,
        });
      }

      logLifecycle(job, 'failed', {
        attempt,
        runtime: 'worker',
        consumer: this.constructor.name,
        ms: Math.max(0, Date.now() - startedMs),
        error: info.message,
        errorType: info.type,
        retryable: info.retryable,
        dependency: info.dependency,
      });

      if (final) {
        logLifecycle(job, 'dead_lettered', {
          attempt,
          runtime: 'worker',
          consumer: this.constructor.name,
          error: info.message,
          errorType: info.type,
        });
        if (this.progressTracker) {
          await this.progressTracker.recordFailedJob({
            id: jobId,
            queue: job.queueName,
            type: envelope.topic,
            errorType: info.type,
            error: info.message,
            stacktrace: err instanceof Error && err.stack ? [err.stack] : [],
            attempts: attempt,
            maxAttempts,
            dependency: info.dependency,
            retryable: info.retryable,
            correlationId: envelope.correlationId ?? null,
            producer: envelope.producer ?? null,
            failedAt: Date.now(),
          });
          if (scheduledTaskId) {
            await this.progressTracker.notifyScheduledTaskFailure({
              taskId: scheduledTaskId,
              taskName: envelope.topic,
              queue: job.queueName,
              executionId: jobId,
              error: info.message,
              attemptsMade: attempt,
            });
          }
        }
      }

      if (unrecoverable && !(err instanceof UnrecoverableError)) {
        throw toUnrecoverable(err, info);
      }
      throw err;
    } finally {
      if (lockAcquired && scheduledTaskId && this.progressTracker) {
        await this.progressTracker.releaseScheduledTaskLock(scheduledTaskId, jobId);
      }
      consumerSpan.end();
      this.processed++;
      end();
    }
  }

  /** Module đang tắt: tick định kỳ thì bỏ lượt; job khác thì hẹn 10 phút sau, quá 7 ngày thì báo lỗi */
  private async holdJobOfDisabledModule(
    job: Job,
    envelope: MessageEnvelope,
    ownerModule: string,
    token: string | undefined,
  ): Promise<unknown> {
    const jobId = String(job.id ?? envelope.id);
    const reason = `Owning module "${ownerModule}" is disabled`;
    const lifecycle = {
      attempt: (job.attemptsMade ?? 0) + 1,
      runtime: 'worker' as const,
      consumer: this.constructor.name,
      error: reason,
    };
    const labels = { queue: job.queueName, channel: envelope.topic };

    const isTooOld =
      job.timestamp > 0 && Date.now() - job.timestamp > DISABLED_MODULE_MAX_JOB_AGE_MS;
    if (!job.repeatJobKey && isTooOld) {
      logLifecycle(job, 'failed', lifecycle);
      this.consumed.inc({ ...labels, result: 'failed' });
      throw new UnrecoverableError(
        `${reason} and job ${jobId} (${envelope.topic}) is older than 7 days, so it was not run`,
      );
    }

    this.logger.warn(`Skipping job ${jobId} (${envelope.topic}): ${reason}`);
    logLifecycle(job, 'skipped', lifecycle);
    this.consumed.inc({ ...labels, result: 'skipped' });
    if (job.repeatJobKey) {
      return { skipped: true, reason: 'module_disabled', module: ownerModule };
    }

    // Trả job về hàng đợi: không tính là một lần thử, bật lại module thì job chạy tiếp
    await job.moveToDelayed(Date.now() + DISABLED_MODULE_RETRY_DELAY_MS, token);
    throw new DelayedError();
  }

  /** Xử lý nghiệp vụ cụ thể của từng hàng đợi */
  protected abstract handle(envelope: MessageEnvelope, job: Job): Promise<unknown>;

  /** Khởi tạo danh sách các pha (phases) và đánh dấu bước đầu tiên của job */
  protected async initJobPhases(
    job: Job,
    phases: readonly string[],
    total: number,
    initialStep: string,
    completedPhases: readonly string[] = [phases[0] ?? 'Validate'],
    activePhase: string | undefined = phases[1] ?? phases[0],
  ): Promise<void> {
    if (!this.progressTracker) return;
    await this.progressTracker.initPhases(job, phases, total);
    await this.progressTracker.updateProgress(job, {
      processed: 0,
      total,
      step: initialStep,
      completedPhases,
      ...(activePhase ? { activePhase } : {}),
    });
  }

  /** Cập nhật tiến độ xử lý từng phần (chunk/batch) của job đang chạy */
  protected async reportJobProgress(
    job: Job,
    input: {
      readonly percent?: number;
      readonly processed: number;
      readonly total: number;
      readonly remaining?: number | null;
      readonly successCount?: number | null;
      readonly createdCount?: number | null;
      readonly updatedCount?: number | null;
      readonly skippedCount?: number | null;
      readonly failedCount?: number | null;
      readonly step: string;
      readonly completedPhases?: readonly string[];
      readonly activePhase?: string;
    },
  ): Promise<void> {
    if (!this.progressTracker) return;
    await this.progressTracker.updateProgress(job, input);
  }

  /** Đánh dấu job hoàn tất 100% cùng toàn bộ các phase */
  protected async completeJobProgress(
    job: Job,
    total: number,
    step: string,
    phases?: readonly string[],
  ): Promise<void> {
    if (!this.progressTracker) return;
    await this.progressTracker.updateProgress(job, {
      percent: 100,
      processed: total,
      total,
      step,
      ...(phases ? { completedPhases: [...phases] } : {}),
    });
  }
}
