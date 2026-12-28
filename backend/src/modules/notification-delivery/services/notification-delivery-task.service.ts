import { Inject, Injectable, Optional } from '@nestjs/common';
import { ProviderRegistryService, defaultProviderRegistry } from '@packages/kernel/index.js';
import {
  type ITemplatesPublicService,
  renderNotificationTemplateContent,
  TEMPLATES_PUBLIC_SERVICE,
} from '@modules/templates/contracts/index.js';
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_DELIVERY_STATUS,
  NOTIFICATION_ERROR_TYPE,
  NOTIFICATION_SUPPRESSION_REASON,
} from '../contracts/index.js';
import type { NotificationDeliveryEntity } from '../entities/notification-delivery.entity.js';
import {
  buildDeliveryIdempotencyKey,
  calculateChannelEstimatedCost,
  calculateSmsSegments,
  resolveCurrentQuotaPeriodKeys,
  validateAndNormalizeDestination,
} from '../helpers/notification-delivery-policy.helper.js';
import {
  buildDeliveryRecord,
  type DeliveryDraft,
  type DeliveryDraftResult,
} from '../helpers/notification-delivery-record.helper.js';
import type { PendingChannelDeliveryTask } from '../helpers/notification-delivery-task.helper.js';
import { resolveChannelProviderSelection } from '../helpers/notification-provider-selection.helper.js';
import { resolveNotificationTemplate } from '../helpers/notification-template-lookup.helper.js';
import { NotificationDeliveryRepository } from '../repositories/notification-delivery.repository.js';
import type { ResolvedNotificationRuntimeConfig } from '../types/notification-delivery.types.js';
import { NotificationDeliveryGovernanceService } from './notification-delivery-governance.service.js';
import { NotificationProviderSendService } from './notification-provider-send.service.js';

type DestinationCheck = ReturnType<typeof validateAndNormalizeDestination>;

/** Xử lý một lượt gửi tới một địa chỉ: chống gửi trùng, điền mẫu, kiểm tra chặn và hạn mức */
@Injectable()
export class NotificationDeliveryTaskService {
  constructor(
    private readonly channelsRepo: NotificationDeliveryRepository,
    private readonly governanceService: NotificationDeliveryGovernanceService,
    private readonly sendService: NotificationProviderSendService,
    @Optional()
    @Inject(TEMPLATES_PUBLIC_SERVICE)
    private readonly templatesPublicService?: ITemplatesPublicService | null,
    @Optional()
    private readonly providerRegistry: ProviderRegistryService = defaultProviderRegistry,
  ) {}

  /** Đi qua các bước kiểm tra theo thứ tự rồi mới gửi */
  public async execute(params: {
    task: PendingChannelDeliveryTask;
    batchKey: string;
    suppressedSet: Set<string>;
    runtimeConfig: ResolvedNotificationRuntimeConfig;
  }): Promise<{ readonly entity: NotificationDeliveryEntity; readonly deduplicated: boolean }> {
    const { task, batchKey, suppressedSet, runtimeConfig } = params;
    // Bước 1: đã gửi rồi thì không gửi lần nữa
    const { providerSelection, destValidation, normalizedDest, idempotencyKey } =
      this.identifyDelivery(task, runtimeConfig);
    const providerCode = providerSelection.providerCode;
    const existingDelivery = await this.channelsRepo.findDeliveryByIdempotencyKey(idempotencyKey);
    if (existingDelivery) {
      return { entity: existingDelivery, deduplicated: true };
    }

    // Bước 2: điền mẫu, tính số đoạn SMS
    const { draft, renderedHtml } = await this.prepareDraft({
      task,
      batchKey,
      providerCode,
      destination: normalizedDest,
      idempotencyKey,
      runtimeConfig,
    });

    // Bước 3: địa chỉ sai hoặc đang bị chặn thì không gửi
    if (!destValidation.valid || suppressedSet.has(normalizedDest.toLowerCase())) {
      const saved = await this.saveSuppressed(draft, destValidation, suppressedSet);
      return { entity: saved, deduplicated: false };
    }

    // Bước 4: hết hạn mức hoặc nhà cung cấp bị chặn thì ghi nhận thất bại
    const estimatedCost = calculateChannelEstimatedCost(
      task.channel,
      draft.segmentsCount,
      runtimeConfig,
    );
    const rejection = await this.findRejection(
      draft,
      estimatedCost,
      providerSelection.blockedReason,
    );
    if (rejection) {
      const saved = await this.saveRejected(draft, rejection, { failedDelta: 1 });
      return { entity: saved, deduplicated: false };
    }

    // Bước 5: ghi lượt gửi đang chờ rồi gọi nhà cung cấp
    const queuedEntity = await this.saveQueued(draft, estimatedCost);
    const updatedEntity = await this.sendService.attempt({
      delivery: queuedEntity,
      renderedHtml,
      pushSubscription: task.pushSubscription ?? null,
      metadata: task.metadata,
      runtimeConfig,
      suppressedSet,
    });
    return { entity: updatedEntity, deduplicated: false };
  }

  /** Xác định nhà cung cấp, địa chỉ đã chuẩn hóa và khóa chống gửi trùng của lượt gửi */
  private identifyDelivery(
    task: PendingChannelDeliveryTask,
    runtimeConfig: ResolvedNotificationRuntimeConfig,
  ) {
    const providerSelection = resolveChannelProviderSelection(
      this.providerRegistry,
      task.channel,
      runtimeConfig,
      task.notification.organizationUnitId ?? null,
    );
    const destValidation = validateAndNormalizeDestination(task.channel, task.destination);
    const normalizedDest = destValidation.normalizedDestination || task.destination || 'MISSING';

    const idempotencyKey = buildDeliveryIdempotencyKey({
      callerIdempotencyKey: task.callerIdempotencyKey,
      notificationId: Number(task.notification.id),
      recipientUserId: task.recipientUserId,
      channel: task.channel,
      destination: normalizedDest,
    });
    return { providerSelection, destValidation, normalizedDest, idempotencyKey };
  }

  /** Gom nội dung đã điền mẫu, số đoạn SMS và thời điểm thành bản chuẩn bị gửi */
  private async prepareDraft(
    base: Pick<
      DeliveryDraft,
      'task' | 'batchKey' | 'providerCode' | 'destination' | 'idempotencyKey' | 'runtimeConfig'
    >,
  ): Promise<{ readonly draft: DeliveryDraft; readonly renderedHtml: string | null }> {
    const { renderedSubject, renderedBody, renderedHtml } = await this.renderContent(base.task);
    const segmentsCount =
      base.task.channel === NOTIFICATION_CHANNEL.SMS
        ? calculateSmsSegments(renderedBody).segmentsCount
        : 1;
    return {
      draft: { ...base, renderedSubject, renderedBody, segmentsCount, now: new Date() },
      renderedHtml,
    };
  }

  /** Lấy tiêu đề và nội dung: có mẫu thì điền mẫu, không thì dùng nguyên thông báo */
  private async renderContent(task: PendingChannelDeliveryTask) {
    let renderedSubject: string | null = task.notification.title;
    let renderedBody = task.notification.content;
    let renderedHtml: string | null = null;

    if (task.templateCode) {
      const tpl = await resolveNotificationTemplate(
        this.channelsRepo,
        this.templatesPublicService,
        task.templateCode,
        task.channel,
        task.locale,
      );
      if (tpl) {
        const rendered = renderNotificationTemplateContent({
          subjectTemplate: tpl.subjectTemplate ?? task.notification.title,
          bodyTemplate: tpl.bodyTemplate,
          htmlTemplate: tpl.htmlTemplate,
          variables: task.templateVariables,
        });
        renderedSubject = rendered.renderedSubject ?? task.notification.title;
        renderedBody = rendered.renderedBody || task.notification.content;
        renderedHtml = rendered.renderedHtml;
      }
    }
    return { renderedSubject, renderedBody, renderedHtml };
  }

  /** Ghi lượt gửi bị chặn; địa chỉ sai định dạng thì đưa luôn vào danh sách chặn */
  private async saveSuppressed(
    draft: DeliveryDraft,
    destValidation: DestinationCheck,
    suppressedSet: Set<string>,
  ): Promise<NotificationDeliveryEntity> {
    const { task, destination } = draft;
    const lookupKey = destination.toLowerCase();
    const isSuppressedAlready = suppressedSet.has(lookupKey);
    const reasonCode = destValidation.invalidReason ?? NOTIFICATION_SUPPRESSION_REASON.HARD_BOUNCE;

    if (
      !isSuppressedAlready &&
      !destValidation.valid &&
      destination !== 'MISSING' &&
      draft.runtimeConfig.autoSuppressOnPermanentFailure
    ) {
      await this.channelsRepo.upsertSuppression({
        channel: task.channel,
        destination,
        reason: reasonCode,
        providerCode: draft.providerCode,
        errorCode: 'INVALID_DESTINATION_FORMAT',
        errorMessage: destValidation.errorMessage ?? 'Invalid destination format',
        sourceNotificationId: Number(task.notification.id),
      });
      suppressedSet.add(lookupKey);
    }

    return this.saveRejected(
      draft,
      {
        status: NOTIFICATION_DELIVERY_STATUS.SUPPRESSED,
        errorType: NOTIFICATION_ERROR_TYPE.SUPPRESSED,
        errorCode: isSuppressedAlready ? 'DESTINATION_SUPPRESSED' : 'INVALID_DESTINATION_FORMAT',
        errorMessage: isSuppressedAlready
          ? `Destination ${destination} is in active suppression list`
          : (destValidation.errorMessage ?? 'Invalid destination address or token'),
        attemptCount: 0,
        estimatedCost: '0.0000',
        failedAt: draft.now,
      },
      { suppressedDelta: 1 },
    );
  }

  /** Kiểm tra hạn mức rồi tới chính sách nhà cung cấp; được gửi thì trả null */
  private async findRejection(
    draft: DeliveryDraft,
    estimatedCost: number,
    blockedReason: string | null,
  ): Promise<DeliveryDraftResult | null> {
    const quotaCheck = await this.governanceService.checkQuotaAvailability({
      channel: draft.task.channel,
      providerCode: draft.providerCode,
      segmentsToConsume: draft.segmentsCount,
      costToConsume: estimatedCost,
      runtimeConfig: draft.runtimeConfig,
      now: draft.now,
    });
    const failed = {
      status: NOTIFICATION_DELIVERY_STATUS.FAILED,
      attemptCount: 1,
      estimatedCost: '0.0000',
      failedAt: draft.now,
    };

    if (!quotaCheck.allowed && draft.runtimeConfig.quotaHardStopOnExceed) {
      return {
        ...failed,
        errorType: NOTIFICATION_ERROR_TYPE.QUOTA_EXCEEDED,
        errorCode: quotaCheck.errorCode ?? 'QUOTA_EXCEEDED',
        errorMessage: quotaCheck.errorMessage ?? 'Provider quota or monthly budget exceeded',
      };
    }
    if (blockedReason) {
      return {
        ...failed,
        errorType: NOTIFICATION_ERROR_TYPE.TRANSIENT,
        errorCode: blockedReason,
        errorMessage: `Provider blocked or paused by Provider Registry policy (${blockedReason})`,
      };
    }
    return null;
  }

  /** Lưu lượt gửi không được gửi đi rồi cộng vào số liệu hạn mức */
  private async saveRejected(
    draft: DeliveryDraft,
    result: DeliveryDraftResult,
    quotaDelta: { suppressedDelta?: number; failedDelta?: number },
  ): Promise<NotificationDeliveryEntity> {
    const entity = this.channelsRepo.repository.create(buildDeliveryRecord(draft, result));
    const saved = await this.channelsRepo.saveEntity(entity);
    const periodKeys = resolveCurrentQuotaPeriodKeys(draft.now);
    await this.channelsRepo.recordQuotaDelta({
      channel: draft.task.channel,
      providerCode: draft.providerCode,
      dailyPeriodKey: periodKeys.dailyPeriodKey,
      monthlyPeriodKey: periodKeys.monthlyPeriodKey,
      currency: draft.runtimeConfig.quotaCurrency,
      ...quotaDelta,
    });
    return saved;
  }

  /** Lưu lượt gửi ở trạng thái đang chờ, trước khi gọi nhà cung cấp */
  private async saveQueued(
    draft: DeliveryDraft,
    estimatedCost: number,
  ): Promise<NotificationDeliveryEntity> {
    const entity = this.channelsRepo.repository.create(
      buildDeliveryRecord(draft, {
        status: NOTIFICATION_DELIVERY_STATUS.QUEUED,
        errorType: NOTIFICATION_ERROR_TYPE.NONE,
        errorCode: null,
        errorMessage: null,
        attemptCount: 0,
        estimatedCost: estimatedCost.toFixed(4),
        failedAt: null,
      }),
    );
    return this.channelsRepo.saveEntity(entity);
  }
}
