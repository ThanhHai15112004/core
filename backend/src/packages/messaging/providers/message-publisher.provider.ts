import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  SpanKind,
  SpanStatusCode,
  context,
  isSpanContextValid,
  propagation,
  trace,
} from '@opentelemetry/api';
import type { Counter } from 'prom-client';
import { ServiceUnavailableAppException } from '@packages/kernel/index.js';
import { RequestContextService } from '@packages/logging/index.js';
import { MetricsRegistryService } from '@packages/metrics/index.js';
import { RUNTIME_IDENTITY, type RuntimeIdentity } from '@packages/runtime/index.js';
import type {
  MessageEnvelope,
  MessagePublisherContract,
} from '../contracts/message-publisher.contract.js';
import type { JobMeta, JobSource, PublishOptions } from '../contracts/job-meta.types.js';
import { QUEUE_PROFILES, QUEUES, type QueueName } from '../constants/queues.constant.js';
import { serializeMessage } from '../serializers/message.serializer.js';
import { sanitizeMessagingMessage } from '../utils/messaging-errors.js';
import { MessagingConnectionService } from './messaging-connection.service.js';
import { QueueRegistry } from './queue-registry.service.js';

const MAX_INDEX_FIELDS = 10;

/** Giá trị index an toàn (bỏ khoảng trắng thừa, cắt ngắn). */
const indexValue = (v: string | number) => String(v).trim().slice(0, 200);

/** Nguồn tạo job theo context hiện tại (HTTP request / lần chạy Scheduler / job cha / CLI), không có → hệ thống. */
export function jobSourceOf(producer: string | null): JobSource {
  const src = RequestContextService.current()?.source;
  if (src) {
    const kind = src.kind === 'cli' ? 'manual' : src.kind;
    return { kind, id: src.id, name: src.name, detail: src.detail ?? null };
  }
  return { kind: producer === 'cli' ? 'manual' : 'system', id: null, name: producer, detail: null };
}

/**
 * Publisher mỏng trên BullMQ: dựng envelope (producer, correlation, meta), `queue.add` có timeout, đếm
 * `messages_published_total{queue,channel,result}` bằng prom-client. Không tự lưu lịch sử message.
 */
@Injectable()
export class BaseMessagePublisherProvider implements MessagePublisherContract {
  private readonly logger = new Logger(BaseMessagePublisherProvider.name);
  private readonly published: Counter<'queue' | 'channel' | 'result'> | undefined;

  constructor(
    private readonly queues: QueueRegistry,
    @Optional() metrics?: MetricsRegistryService,
    @Optional() private readonly connection?: MessagingConnectionService,
    @Optional() @Inject(RUNTIME_IDENTITY) private readonly identity?: RuntimeIdentity,
  ) {
    this.published = metrics?.counter('messages_published_total', 'Messages published', [
      'queue',
      'channel',
      'result',
    ]);
  }

  /** Phát hành một tin nhắn mới vào hàng đợi truyền tin */
  public async publish<T>(
    topic: string,
    payload: T,
    queue: QueueName = QUEUES.SYSTEM_EVENTS,
    options: PublishOptions = {},
  ): Promise<MessageEnvelope<T>> {
    if (typeof this.queues.isEnabled === 'function' && !this.queues.isEnabled()) {
      throw new ServiceUnavailableAppException(
        'Queue/Messaging subsystem is currently disabled',
        [{ queue, topic }],
        undefined,
        'QUEUE_DISABLED',
      );
    }
    const tracer = trace.getTracer('core-framework');
    return tracer.startActiveSpan(
      `queue.publish ${queue}/${topic}`,
      {
        kind: SpanKind.PRODUCER,
        attributes: {
          'core.span.category': 'job',
          'messaging.system': 'bullmq',
          'messaging.destination.name': queue,
          'messaging.operation.name': 'publish',
          'messaging.message.topic': topic,
        },
      },
      context.active(),
      async (span) => {
        const producer = this.identity?.id ?? null;
        const correlationId = RequestContextService.currentCorrelationId() ?? null;
        const sc = span.spanContext();
        const activeTraceId = isSpanContextValid(sc) ? sc.traceId : null;
        const traceId = activeTraceId ?? RequestContextService.currentTraceId() ?? null;
        const traceContext: Record<string, string> = {};
        propagation.inject(context.active(), traceContext);

        const profile = QUEUE_PROFILES[queue];
        const resolvedPriority =
          options.priority !== undefined && options.priority > 0
            ? Math.round(options.priority)
            : profile?.defaultPriority;
        const envelope = serializeMessage(topic, payload, {
          producer,
          correlationId,
          traceId,
          job: this.meta(producer, queue, options, traceContext),
        });
        span.setAttribute('messaging.message.id', envelope.id);

        const opts = {
          ...this.queues.jobOptions(envelope.id, queue, options),
          ...(options.delayMs && options.delayMs > 0 ? { delay: Math.round(options.delayMs) } : {}),
          ...(resolvedPriority && resolvedPriority > 0 ? { priority: resolvedPriority } : {}),
        };
        try {
          await this.queues.withTimeout(this.queues.get(queue).add(topic, envelope, opts));
        } catch (err) {
          this.recordPublished(queue, topic, false);
          this.logger.warn(`Publish ${queue}/${topic} failed: ${sanitizeMessagingMessage(err)}`);
          span.recordException(err instanceof Error ? err : new Error(String(err)));
          span.setStatus({
            code: SpanStatusCode.ERROR,
            message: err instanceof Error ? err.message : String(err),
          });
          span.end();
          throw err;
        }
        this.recordPublished(queue, topic, true);
        this.logger.log(`[EventPublished] ${queue}/${topic} ID:${envelope.id}`);
        span.setStatus({ code: SpanStatusCode.OK });
        span.end();
        return envelope;
      },
    );
  }

  /**
   * Đếm một lần đưa job vào queue. Nơi buộc phải tự `queue.add` (Run Now của Scheduler cần `jobId` riêng) gọi hàm
   * này để `messages_published_total` không bỏ sót.
   */
  public recordPublished(queue: string, channel: string, ok: boolean): void {
    this.published?.inc({ queue, channel, result: ok ? 'success' : 'failed' });
    if (ok) this.connection?.markPublished();
  }

  /** Trích xuất thông tin metadata từ đối tượng hoặc tin nhắn */
  private meta(
    producer: string | null,
    queue: QueueName,
    options: PublishOptions,
    traceContext?: Record<string, string>,
  ): JobMeta {
    const source = jobSourceOf(producer);
    const index: Record<string, string> = {};
    for (const [k, v] of Object.entries(options.index ?? {}).slice(0, MAX_INDEX_FIELDS)) {
      const key = k.trim().slice(0, 50);
      if (key && (typeof v === 'string' || typeof v === 'number')) index[key] = indexValue(v);
    }
    const timeoutMs =
      options.timeoutMs && options.timeoutMs > 0
        ? Math.round(options.timeoutMs)
        : (QUEUE_PROFILES[queue]?.defaultTimeoutMs ?? null);
    return {
      source,
      requestId: source.kind === 'http' ? source.id : null,
      idempotencyKey: options.idempotencyKey ? indexValue(options.idempotencyKey) : null,
      ...(options.idempotencyTtlSec && options.idempotencyTtlSec > 0
        ? { idempotencyTtlSec: Math.round(options.idempotencyTtlSec) }
        : {}),
      index,
      schema: options.schema ?? null,
      timeoutMs,
      ...(traceContext && Object.keys(traceContext).length > 0 ? { traceContext } : {}),
    };
  }
}
