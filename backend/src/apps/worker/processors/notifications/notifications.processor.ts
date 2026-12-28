import { Inject, Logger, Optional } from '@nestjs/common';
import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { CoreConfigService } from '@packages/config/index.js';
import { MetricsRegistryService } from '@packages/metrics/index.js';
import {
  JobError,
  QUEUE_PROFILES,
  QUEUES,
  type MessageEnvelope,
} from '@packages/messaging/index.js';
import { JobProgressTrackerService } from '@packages/queue/index.js';
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_ERROR_TYPE,
  NotificationChannelAdapterRegistry,
  type NotificationChannelCode,
  type INotificationChannelProviderAdapter,
  findConfiguredProvider,
} from '@modules/notification-delivery/contracts/index.js';
import {
  NOTIFICATIONS_PUBLIC_SERVICE,
  type DispatchNotificationPublicInput,
  type INotificationsPublicService,
  type NotificationCategoryCode,
  type NotificationCategoryName,
  type NotificationChannelName,
  type NotificationPriorityCode,
  type NotificationPriorityName,
  type NotificationTargetTypeCode,
  type NotificationTargetTypeName,
} from '@modules/notifications/contracts/index.js';
import { BaseQueueProcessor } from '../base-queue.processor.js';

export interface NotificationQueueRecipient {
  readonly userId?: number | null;
  readonly recipientAddress: string;
}

export interface NotificationQueueJobPayload {
  readonly channel?: string;
  readonly providerCode?: string;
  readonly templateCode?: string;
  readonly subject?: string | null;
  readonly body?: string;
  readonly htmlBody?: string | null;
  readonly metadata?: Record<string, unknown> | null;
  readonly recipients?: readonly NotificationQueueRecipient[];
  readonly batchSize?: number;
  readonly title?: string;
  readonly content?: string;
  readonly templateVariables?: Record<string, unknown> | null;
  readonly locale?: string;
  readonly idempotencyKey?: string | null;
  readonly category?: NotificationCategoryCode | NotificationCategoryName | string;
  readonly priority?: NotificationPriorityCode | NotificationPriorityName | string;
  readonly targetType?: NotificationTargetTypeCode | NotificationTargetTypeName | string;
  readonly userId?: number;
  readonly userIds?: readonly number[];
  readonly roleIds?: readonly number[];
  readonly roleCodes?: readonly string[];
  readonly organizationUnitIds?: readonly number[];
  readonly includeSubUnits?: boolean;
  readonly channels?: readonly (NotificationChannelCode | NotificationChannelName | string)[];
  readonly actionUrl?: string | null;
  readonly referenceModule?: string | null;
  readonly referenceType?: string | null;
  readonly referenceId?: string | null;
  readonly senderUserId?: number | null;
  readonly organizationUnitId?: number | null;
  readonly forceDeliver?: boolean;
}

interface NotificationBatchDispatchResult {
  readonly processed: number;
  readonly deliveredCount: number;
  readonly failedCount: number;
  readonly providerMessageIds: string[];
  readonly firstTransientError: string | null;
  readonly firstPermanentError: string | null;
}

const NOTIFICATION_JOB_PHASES = ['Prepare Template', 'Dispatch Batches', 'Finalize'] as const;

function resolveNotificationChannelCode(channel?: string): NotificationChannelCode {
  const upper = (channel ?? 'EMAIL').trim().toUpperCase();
  if (upper === 'SMS' || upper === '3') return NOTIFICATION_CHANNEL.SMS;
  if (upper === 'PUSH' || upper === '4') return NOTIFICATION_CHANNEL.PUSH;
  return NOTIFICATION_CHANNEL.EMAIL;
}

/**
 * Consumer chuyên biệt cho hàng đợi `system.notifications`:
 * Xử lý gửi Email theo template, SMS, Push Notification đơn lẻ hoặc theo batch qua `NotificationChannelAdapterRegistry`,
 * có báo cáo tiến độ từng lô và kiểm tra huỷ hợp tác giữa các batch.
 */
@Processor(QUEUES.SYSTEM_NOTIFICATIONS, {
  lockDuration: QUEUE_PROFILES[QUEUES.SYSTEM_NOTIFICATIONS].lockDurationMs,
  name: 'worker',
})
export class NotificationsProcessor extends BaseQueueProcessor {
  protected readonly logger = new Logger(NotificationsProcessor.name);
  public readonly queueName = QUEUES.SYSTEM_NOTIFICATIONS;
  private readonly adapterRegistry: NotificationChannelAdapterRegistry;

  constructor(
    config: CoreConfigService,
    metrics: MetricsRegistryService,
    @Optional() progressTracker?: JobProgressTrackerService,
    @Optional() adapterRegistry?: NotificationChannelAdapterRegistry,
    @Optional()
    @Inject(NOTIFICATIONS_PUBLIC_SERVICE)
    private readonly notificationsService?: INotificationsPublicService,
  ) {
    super(config, metrics, progressTracker);
    this.adapterRegistry = adapterRegistry ?? new NotificationChannelAdapterRegistry();
  }

  public get concurrency(): number {
    return this.config.runtime.worker.notificationsConcurrency;
  }

  /** Điều phối gửi thông báo: khởi tạo phase -> gửi từng batch -> kiểm tra lỗi -> hoàn tất */
  protected async handle(envelope: MessageEnvelope, job: Job): Promise<unknown> {
    const payload = (envelope.payload ?? {}) as NotificationQueueJobPayload;
    const recipients = Array.isArray(payload.recipients)
      ? payload.recipients.filter(
          (rec) =>
            typeof rec?.recipientAddress === 'string' && rec.recipientAddress.trim().length > 0,
        )
      : [];

    const isDomainDispatch =
      envelope.topic === 'notifications.dispatch' ||
      (recipients.length === 0 && Boolean(payload.targetType));

    if (isDomainDispatch) {
      return this.handleDomainDispatch(envelope, job, payload);
    }

    if (recipients.length === 0) {
      await this.initJobPhases(
        job,
        NOTIFICATION_JOB_PHASES,
        1,
        `No recipients to dispatch for ${payload.templateCode ?? envelope.topic}`,
        ['Prepare Template'],
        'Finalize',
      );
      await this.completeJobProgress(job, 1, 'No recipients to dispatch', NOTIFICATION_JOB_PHASES);
      this.logger.warn(
        `[NotificationsQueue] Skipped "${envelope.topic}" (${envelope.id}) because recipients list is empty`,
      );
      return {
        queue: this.queueName,
        topic: envelope.topic,
        processed: 0,
        total: 0,
        deliveredCount: 0,
        failedCount: 0,
        providerMessageIds: [],
      };
    }

    const total = recipients.length;
    const batchSize = Math.max(1, payload.batchSize ?? 50);

    await this.initJobPhases(
      job,
      NOTIFICATION_JOB_PHASES,
      total,
      `Prepared ${payload.templateCode ?? envelope.topic}`,
      ['Prepare Template'],
      'Dispatch Batches',
    );

    const outcome = await this.dispatchNotificationBatches(
      envelope,
      job,
      payload,
      recipients,
      total,
      batchSize,
    );

    this.assertBatchDeliverySuccess(outcome);

    await this.completeJobProgress(
      job,
      total,
      'All notification batches dispatched',
      NOTIFICATION_JOB_PHASES,
    );

    this.logger.log(
      `[NotificationsQueue] Processed "${envelope.topic}" (${envelope.id}) — total=${total}, delivered=${outcome.deliveredCount}, failed=${outcome.failedCount}`,
    );

    return {
      queue: this.queueName,
      topic: envelope.topic,
      processed: outcome.processed,
      total,
      deliveredCount: outcome.deliveredCount,
      failedCount: outcome.failedCount,
      providerMessageIds: outcome.providerMessageIds,
    };
  }

  /** Điều phối thông báo nghiệp vụ (`notifications.dispatch`) sang `NotificationsService.dispatch` */
  private async handleDomainDispatch(
    envelope: MessageEnvelope,
    job: Job,
    payload: NotificationQueueJobPayload,
  ): Promise<unknown> {
    await this.initJobPhases(
      job,
      NOTIFICATION_JOB_PHASES,
      1,
      `Dispatching domain notification (${payload.referenceType ?? envelope.topic})`,
      ['Prepare Template'],
      'Dispatch Batches',
    );

    const hasUserTargets =
      typeof payload.userId === 'number' ||
      (Array.isArray(payload.userIds) && payload.userIds.length > 0) ||
      (Array.isArray(payload.roleIds) && payload.roleIds.length > 0) ||
      (Array.isArray(payload.roleCodes) && payload.roleCodes.length > 0) ||
      (Array.isArray(payload.organizationUnitIds) && payload.organizationUnitIds.length > 0);

    const externalRecipientEmails = Array.isArray(payload.metadata?.['recipientEmails'])
      ? (payload.metadata?.['recipientEmails'] as unknown[])
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((email) => email.trim())
      : [];

    if (!hasUserTargets && externalRecipientEmails.length > 0) {
      const emailRecipients: NotificationQueueRecipient[] = externalRecipientEmails.map(
        (email) => ({
          recipientAddress: email,
        }),
      );
      const outcome = await this.dispatchNotificationBatches(
        envelope,
        job,
        {
          ...payload,
          channel: 'EMAIL',
          subject: payload.title ?? payload.subject ?? envelope.topic,
          body: payload.content ?? payload.body ?? payload.title ?? envelope.topic,
        },
        emailRecipients,
        emailRecipients.length,
        Math.max(1, payload.batchSize ?? 50),
      );
      this.assertBatchDeliverySuccess(outcome);
      await this.completeJobProgress(
        job,
        emailRecipients.length,
        'Dispatched external report email notifications',
        NOTIFICATION_JOB_PHASES,
      );
      return {
        queue: this.queueName,
        topic: envelope.topic,
        processed: outcome.processed,
        total: emailRecipients.length,
        deliveredCount: outcome.deliveredCount,
        failedCount: outcome.failedCount,
        providerMessageIds: outcome.providerMessageIds,
      };
    }

    if (!this.notificationsService) {
      this.logger.warn(
        `[NotificationsQueue] Cannot dispatch "${envelope.topic}" (${envelope.id}): NOTIFICATIONS_PUBLIC_SERVICE is unavailable`,
      );
      await this.completeJobProgress(
        job,
        1,
        'Skipped domain notification dispatch (service unavailable)',
        NOTIFICATION_JOB_PHASES,
      );
      return {
        queue: this.queueName,
        topic: envelope.topic,
        processed: 0,
        total: 0,
        deliveredCount: 0,
        failedCount: 0,
        providerMessageIds: [],
      };
    }

    const resolvedTargetType = (payload.targetType ??
      (Array.isArray(payload.userIds) && payload.userIds.length > 1
        ? 'USER_GROUP'
        : 'SINGLE_USER')) as DispatchNotificationPublicInput['targetType'];

    const dispatchInput: DispatchNotificationPublicInput = {
      ...(payload.title !== undefined ? { title: payload.title } : {}),
      ...(payload.content !== undefined ? { content: payload.content } : {}),
      ...(payload.templateCode !== undefined ? { templateCode: payload.templateCode } : {}),
      ...(payload.templateVariables !== undefined
        ? { templateVariables: payload.templateVariables }
        : {}),
      ...(payload.locale !== undefined ? { locale: payload.locale } : {}),
      idempotencyKey: payload.idempotencyKey ?? envelope.id,
      ...(payload.category !== undefined
        ? { category: payload.category as DispatchNotificationPublicInput['category'] }
        : {}),
      ...(payload.priority !== undefined
        ? { priority: payload.priority as DispatchNotificationPublicInput['priority'] }
        : {}),
      targetType: resolvedTargetType,
      ...(payload.userId !== undefined ? { userId: payload.userId } : {}),
      ...(payload.userIds !== undefined ? { userIds: payload.userIds } : {}),
      ...(payload.roleIds !== undefined ? { roleIds: payload.roleIds } : {}),
      ...(payload.roleCodes !== undefined ? { roleCodes: payload.roleCodes } : {}),
      ...(payload.organizationUnitIds !== undefined
        ? { organizationUnitIds: payload.organizationUnitIds }
        : {}),
      ...(payload.includeSubUnits !== undefined
        ? { includeSubUnits: payload.includeSubUnits }
        : {}),
      ...(payload.channels !== undefined
        ? {
            channels: payload.channels as DispatchNotificationPublicInput['channels'],
          }
        : {}),
      ...(payload.actionUrl !== undefined ? { actionUrl: payload.actionUrl } : {}),
      ...(payload.referenceModule !== undefined
        ? { referenceModule: payload.referenceModule }
        : {}),
      ...(payload.referenceType !== undefined ? { referenceType: payload.referenceType } : {}),
      ...(payload.referenceId !== undefined ? { referenceId: payload.referenceId } : {}),
      ...(payload.metadata !== undefined ? { metadata: payload.metadata } : {}),
      ...(payload.senderUserId !== undefined ? { senderUserId: payload.senderUserId } : {}),
      ...(payload.organizationUnitId !== undefined
        ? { organizationUnitId: payload.organizationUnitId }
        : {}),
      ...(payload.forceDeliver !== undefined ? { forceDeliver: payload.forceDeliver } : {}),
    };

    const detail = await this.notificationsService.dispatch(dispatchInput);
    const total = Math.max(0, detail.totalTargeted ?? 0);
    const deliveredCount = Math.max(0, detail.totalDelivered ?? 0);

    await this.completeJobProgress(
      job,
      Math.max(1, total),
      `Dispatched domain notification ${detail.code}`,
      NOTIFICATION_JOB_PHASES,
    );

    this.logger.log(
      `[NotificationsQueue] Dispatched "${envelope.topic}" (${envelope.id}) -> ${detail.code} (targeted=${total}, delivered=${deliveredCount})`,
    );

    return {
      queue: this.queueName,
      topic: envelope.topic,
      notificationId: detail.id,
      notificationCode: detail.code,
      processed: total,
      total,
      deliveredCount,
      failedCount: 0,
      providerMessageIds: [],
    };
  }

  /** Chia danh sách người nhận thành các lô (batch) và gửi tuần tự kèm cập nhật tiến độ */
  private async dispatchNotificationBatches(
    envelope: MessageEnvelope,
    job: Job,
    payload: NotificationQueueJobPayload,
    recipients: readonly NotificationQueueRecipient[],
    total: number,
    batchSize: number,
  ): Promise<NotificationBatchDispatchResult> {
    const channelCode = resolveNotificationChannelCode(payload.channel);
    const adapter = this.adapterRegistry.getAdapter(channelCode);
    const configuredProvider = findConfiguredProvider(channelCode);
    const providerCode = (payload.providerCode || configuredProvider.providerCode)
      .trim()
      .toUpperCase();
    const payloadToSend: NotificationQueueJobPayload = payload.providerCode
      ? payload
      : {
          ...payload,
          metadata: { ...payload.metadata, providerConfig: configuredProvider.providerConfig },
        };

    let processed = 0;
    let deliveredCount = 0;
    let failedCount = 0;
    const providerMessageIds: string[] = [];
    let firstTransientError: string | null = null;
    let firstPermanentError: string | null = null;

    for (let offset = 0; offset < total; offset += batchSize) {
      const batch = recipients.slice(offset, offset + batchSize);
      const batchResult = await this.sendSingleBatch(
        envelope,
        payloadToSend,
        batch,
        offset,
        channelCode,
        providerCode,
        adapter,
      );

      deliveredCount += batchResult.deliveredCount;
      failedCount += batchResult.failedCount;
      providerMessageIds.push(...batchResult.providerMessageIds);
      firstTransientError ??= batchResult.firstTransientError;
      firstPermanentError ??= batchResult.firstPermanentError;

      processed = Math.min(total, offset + batchSize);
      await this.reportJobProgress(job, {
        processed,
        total,
        step: `Dispatched ${processed}/${total} notifications (${payload.channel ?? 'MULTI'})`,
        completedPhases: ['Prepare Template'],
        activePhase: 'Dispatch Batches',
      });
    }

    return {
      processed,
      deliveredCount,
      failedCount,
      providerMessageIds,
      firstTransientError,
      firstPermanentError,
    };
  }

  /** Gửi thông báo cho từng người nhận trong 1 batch qua Channel Adapter */
  private async sendSingleBatch(
    envelope: MessageEnvelope,
    payload: NotificationQueueJobPayload,
    batch: readonly NotificationQueueRecipient[],
    batchOffset: number,
    channelCode: NotificationChannelCode,
    providerCode: string,
    adapter?: INotificationChannelProviderAdapter | null,
  ): Promise<Omit<NotificationBatchDispatchResult, 'processed'>> {
    if (!adapter || batch.length === 0) {
      return {
        deliveredCount: 0,
        failedCount: 0,
        providerMessageIds: [],
        firstTransientError: null,
        firstPermanentError: null,
      };
    }

    let deliveredCount = 0;
    let failedCount = 0;
    const providerMessageIds: string[] = [];
    let firstTransientError: string | null = null;
    let firstPermanentError: string | null = null;

    for (let idx = 0; idx < batch.length; idx++) {
      const recipient = batch[idx]!;
      const sendRes = await adapter.send({
        channel: channelCode,
        providerCode,
        destination: recipient.recipientAddress,
        subject: payload.subject ?? payload.templateCode ?? envelope.topic,
        body:
          payload.body ??
          `Notification [${payload.templateCode ?? envelope.topic}] for ${recipient.recipientAddress}`,
        htmlBody: payload.htmlBody ?? null,
        idempotencyKey: `${envelope.id}:${recipient.userId ?? batchOffset + idx}:${recipient.recipientAddress}`,
        metadata: payload.metadata ?? null,
      });

      if (sendRes.success) {
        deliveredCount++;
        if (sendRes.providerMessageId) {
          providerMessageIds.push(sendRes.providerMessageId);
        }
        continue;
      }

      failedCount++;
      const isTransient =
        sendRes.errorType === NOTIFICATION_ERROR_TYPE.TRANSIENT ||
        sendRes.errorType === NOTIFICATION_ERROR_TYPE.RATE_LIMITED;

      if (isTransient) {
        firstTransientError ??=
          sendRes.errorMessage ?? 'Upstream notification provider temporary failure';
      } else {
        firstPermanentError ??= sendRes.errorMessage ?? 'Permanent notification delivery failure';
      }
    }

    return {
      deliveredCount,
      failedCount,
      providerMessageIds,
      firstTransientError,
      firstPermanentError,
    };
  }

  /** Kiểm tra lỗi sau khi gửi batch: ném lỗi Retryable nếu lỗi mạng, hoặc Unrecoverable nếu hỏng toàn bộ */
  private assertBatchDeliverySuccess(outcome: NotificationBatchDispatchResult): void {
    if (outcome.firstTransientError) {
      throw new JobError('UpstreamTimeout', outcome.firstTransientError, {
        retryable: true,
        dependency: 'http',
      });
    }

    if (outcome.firstPermanentError && outcome.deliveredCount === 0) {
      throw new JobError('ValidationError', outcome.firstPermanentError, {
        retryable: false,
        dependency: 'http',
      });
    }
  }
}
