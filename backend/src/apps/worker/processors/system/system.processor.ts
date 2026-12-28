import { Inject, Logger, Optional } from '@nestjs/common';
import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { CoreConfigService } from '@packages/config/index.js';
import {
  BACKUP_QUEUE_TOPICS,
  COMPLIANCE_QUEUE_TOPICS,
  DATA_GOVERNANCE_QUEUE_TOPICS,
  DR_QUEUE_TOPICS,
  DomainEventBusService,
  ExportRegistryService,
  IDEMPOTENCY_QUEUE_TOPICS,
  OUTBOX_QUEUE_TOPICS,
  PRIVILEGED_ACCESS_QUEUE_TOPICS,
  RECONCILIATION_QUEUE_TOPICS,
  ReportRegistryService,
  defaultDomainEventBus,
  defaultExportRegistry,
  defaultModuleStateRegistry,
  defaultReportRegistry,
  type DomainEvent,
  type TriggeredReportScheduleItemResult,
} from '@packages/kernel/index.js';
import { MetricsRegistryService } from '@packages/metrics/index.js';
import { JOB_LOCK_DURATION_MS, QUEUES, type MessageEnvelope } from '@packages/messaging/index.js';
import { JobProgressTrackerService } from '@packages/queue/index.js';
import { FILES_PUBLIC_SERVICE, type IFilesPublicService } from '@modules/files/contracts/index.js';
import {
  NOTIFICATION_DELIVERY_PUBLIC_SERVICE,
  type INotificationDeliveryPublicService,
} from '@modules/notification-delivery/contracts/index.js';
import {
  WORKFLOWS_PUBLIC_SERVICE,
  type IWorkflowsPublicService,
} from '@modules/workflows/contracts/index.js';
import {
  CALENDAR_PUBLIC_SERVICE,
  type ICalendarPublicService,
} from '@modules/calendar/contracts/index.js';
import {
  WEBHOOKS_PUBLIC_SERVICE,
  WEBHOOKS_QUEUE_TOPICS,
  type IWebhooksPublicService,
  type QueuedWebhookDeliveryJobPayload,
} from '@modules/webhooks/contracts/index.js';
import {
  INBOUND_WEBHOOKS_PUBLIC_SERVICE,
  INBOUND_WEBHOOKS_QUEUE_TOPICS,
  type IInboundWebhooksPublicService,
  type QueuedInboundWebhookJobPayload,
} from '@modules/inbound-webhooks/contracts/index.js';
import {
  OUTBOX_PUBLIC_SERVICE,
  type IOutboxPublicService,
} from '@modules/outbox/contracts/index.js';
import {
  IDEMPOTENCY_PUBLIC_SERVICE,
  type IIdempotencyPublicService,
} from '@modules/idempotency/contracts/index.js';
import {
  RECONCILIATION_PUBLIC_SERVICE,
  type IReconciliationPublicService,
} from '@modules/reconciliation/contracts/index.js';
import type { QueuedReconciliationRunJobPayload } from '@modules/reconciliation/index.js';
import {
  BACKUP_OPS_PUBLIC_SERVICE,
  type IBackupOpsPublicService,
} from '@modules/backup-ops/contracts/index.js';
import type { BackupTargetType } from '@modules/backup-ops/index.js';
import {
  DR_OPS_PUBLIC_SERVICE,
  type IDrOpsPublicService,
} from '@modules/dr-ops/contracts/index.js';
import {
  PRIVILEGED_ACCESS_PUBLIC_SERVICE,
  type IPrivilegedAccessPublicService,
} from '@modules/privileged-access/contracts/index.js';
import {
  DATA_GOVERNANCE_PUBLIC_SERVICE,
  type IDataGovernancePublicService,
} from '@modules/data-governance/contracts/index.js';
import {
  COMPLIANCE_PUBLIC_SERVICE,
  type ICompliancePublicService,
} from '@modules/compliance/contracts/index.js';
import {
  EXPORTS_PUBLIC_SERVICE,
  type IExportsPublicService,
} from '@modules/exports/contracts/index.js';
import {
  REPORTS_PUBLIC_SERVICE,
  type IReportsPublicService,
} from '@modules/reports/contracts/index.js';
import { BaseQueueProcessor, isInstalledButSwitchedOff } from '../base-queue.processor.js';

export interface SystemMaintenanceTickPayload {
  readonly triggeredBy?: string | undefined;
  readonly now?: string | number | Date | undefined;
  readonly module?: string | undefined;
}

/** Số liệu cộng dồn của một lượt bảo trì */
interface MaintenanceTotals {
  purgedTrashCount: number;
  cleanedUnusedFilesCount: number;
  retriedDeliveriesCount: number;
  purgedExportArtifactsCount: number;
  purgedReportArtifactsCount: number;
  triggeredReportSchedulesCount: number;
  triggeredReportSchedules: readonly TriggeredReportScheduleItemResult[];
  workflowSlaWarningsCount: number;
  workflowSlaOverdueCount: number;
  calendarRemindersDispatchedCount: number;
}

/** Một việc trong lượt bảo trì, kèm module sở hữu việc đó */
interface MaintenanceStep {
  readonly moduleName: string;
  readonly run: () => Promise<void>;
}

/** Hai module này còn file tạm trong RAM cần dọn, kể cả khi dự án không cài */
const MODULES_WITH_FILES_IN_MEMORY: readonly string[] = ['exports', 'reports'];

/** Chỉ bảo trì module dự án có chọn và đang bật; module bị nạp ké thì không đụng tới */
function shouldRunMaintenance(moduleName: string): boolean {
  if (MODULES_WITH_FILES_IN_MEMORY.includes(moduleName)) {
    return !isInstalledButSwitchedOff(moduleName);
  }
  return defaultModuleStateRegistry.isModuleEnabled(moduleName);
}

/**
 * Consumer của queue `system.events` (`@nestjs/bullmq`). Mỗi job chạy trong correlation của envelope để lần theo
 * log; đếm `messages_consumed_total{queue,channel,result}` + histogram thời gian xử lý.
 */
@Processor(QUEUES.SYSTEM_EVENTS, { lockDuration: JOB_LOCK_DURATION_MS, name: 'worker' })
export class SystemProcessor extends BaseQueueProcessor {
  protected readonly logger = new Logger(SystemProcessor.name);
  public readonly queueName = QUEUES.SYSTEM_EVENTS;

  constructor(
    config: CoreConfigService,
    metrics: MetricsRegistryService,
    @Optional() progressTracker?: JobProgressTrackerService,
    @Optional()
    @Inject(FILES_PUBLIC_SERVICE)
    private readonly filesService?: IFilesPublicService,
    @Optional()
    @Inject(NOTIFICATION_DELIVERY_PUBLIC_SERVICE)
    private readonly notificationChannelsService?: INotificationDeliveryPublicService,
    @Optional() private readonly exportRegistry?: ExportRegistryService,
    @Optional() private readonly reportRegistry?: ReportRegistryService,
    @Optional()
    @Inject(WORKFLOWS_PUBLIC_SERVICE)
    private readonly workflowsService?: IWorkflowsPublicService,
    @Optional()
    @Inject(CALENDAR_PUBLIC_SERVICE)
    private readonly calendarService?: ICalendarPublicService,
    @Optional()
    @Inject(WEBHOOKS_PUBLIC_SERVICE)
    private readonly webhooksService?: IWebhooksPublicService,
    @Optional()
    @Inject(INBOUND_WEBHOOKS_PUBLIC_SERVICE)
    private readonly inboundWebhooksService?: IInboundWebhooksPublicService,
    @Optional()
    @Inject(OUTBOX_PUBLIC_SERVICE)
    private readonly outboxService?: IOutboxPublicService,
    @Optional()
    private readonly domainEventBus: DomainEventBusService = defaultDomainEventBus,
    @Optional()
    @Inject(IDEMPOTENCY_PUBLIC_SERVICE)
    private readonly idempotencyService?: IIdempotencyPublicService,
    @Optional()
    @Inject(RECONCILIATION_PUBLIC_SERVICE)
    private readonly reconciliationService?: IReconciliationPublicService,
    @Optional()
    @Inject(BACKUP_OPS_PUBLIC_SERVICE)
    private readonly backupOpsService?: IBackupOpsPublicService,
    @Optional()
    @Inject(DR_OPS_PUBLIC_SERVICE)
    private readonly drOpsService?: IDrOpsPublicService,
    @Optional()
    @Inject(PRIVILEGED_ACCESS_PUBLIC_SERVICE)
    private readonly privilegedAccessService?: IPrivilegedAccessPublicService,
    @Optional()
    @Inject(DATA_GOVERNANCE_PUBLIC_SERVICE)
    private readonly dataGovernanceService?: IDataGovernancePublicService,
    @Optional()
    @Inject(COMPLIANCE_PUBLIC_SERVICE)
    private readonly complianceService?: ICompliancePublicService,
    @Optional()
    @Inject(EXPORTS_PUBLIC_SERVICE)
    private readonly exportsService?: IExportsPublicService,
    @Optional()
    @Inject(REPORTS_PUBLIC_SERVICE)
    private readonly reportsService?: IReportsPublicService,
  ) {
    super(config, metrics, progressTracker);
  }

  public get concurrency(): number {
    return this.config.runtime.worker.eventsConcurrency;
  }

  /** Điều phối sự kiện hệ thống sang hàm xử lý chuyên biệt theo từng topic */
  protected async handle(envelope: MessageEnvelope, job: Job): Promise<unknown> {
    this.logger.debug(
      `Processing message "${envelope.topic}" (${envelope.id}) from ${envelope.producer ?? 'unknown'}`,
    );

    if (envelope.topic === WEBHOOKS_QUEUE_TOPICS.DELIVERY_SEND) {
      if (!this.webhooksService) {
        this.logger.warn(
          `Received "${envelope.topic}" (${envelope.id}) but WebhooksService is not available`,
        );
        return { handled: false, skipped: true, reason: 'webhooks_service_unavailable' };
      }
      const payload = (envelope.payload ?? {}) as QueuedWebhookDeliveryJobPayload;
      return this.webhooksService.processQueuedDelivery(payload, {
        attemptNumber: (job.attemptsMade ?? 0) + 1,
        maxAttempts: job.opts?.attempts ?? 1,
        jobId: String(job.id ?? envelope.id),
      });
    }

    if (envelope.topic === INBOUND_WEBHOOKS_QUEUE_TOPICS.EVENT_PROCESS) {
      if (!this.inboundWebhooksService) {
        this.logger.warn(
          `Received "${envelope.topic}" (${envelope.id}) but InboundWebhooksService is not available`,
        );
        return { handled: false, skipped: true, reason: 'inbound_webhooks_service_unavailable' };
      }
      const payload = (envelope.payload ?? {}) as QueuedInboundWebhookJobPayload;
      return this.inboundWebhooksService.processQueuedEvent(payload, {
        attemptNumber: (job.attemptsMade ?? 0) + 1,
        maxAttempts: job.opts?.attempts ?? 1,
        jobId: String(job.id ?? envelope.id),
      });
    }

    if (envelope.topic === OUTBOX_QUEUE_TOPICS.DOMAIN_EVENT) {
      const payload = (envelope.payload ?? {}) as {
        readonly outboxId?: number;
        readonly event?: DomainEvent;
      };
      if (!payload.event || typeof payload.event !== 'object') {
        this.logger.warn(
          `Received "${envelope.topic}" (${envelope.id}) without valid DomainEvent payload`,
        );
        return { handled: false, skipped: true, reason: 'invalid_outbox_domain_event' };
      }
      const dispatchReport = await this.domainEventBus.publish(payload.event, {
        enforceIdempotency: true,
        clientIdentifier: 'outbox:relay',
      });
      return {
        handled: true,
        outboxId: payload.outboxId ?? null,
        eventId: dispatchReport.event.id,
        eventType: dispatchReport.event.type,
        matchedHandlers: dispatchReport.matchedHandlers,
        succeededCount: dispatchReport.succeededCount,
        skippedDuplicateCount: dispatchReport.skippedDuplicateCount ?? 0,
        failedOptionalCount: dispatchReport.failedOptionalCount,
      };
    }

    if (envelope.topic === IDEMPOTENCY_QUEUE_TOPICS.CLEANUP_TICK) {
      if (!this.idempotencyService) {
        return { handled: false, skipped: true, reason: 'idempotency_service_unavailable' };
      }
      return this.idempotencyService.purgeExpiredRecords({
        reason: 'Scheduled cleanup of expired idempotency records',
      });
    }

    if (envelope.topic === OUTBOX_QUEUE_TOPICS.CLEANUP_TICK) {
      if (!this.outboxService) {
        return { handled: false, skipped: true, reason: 'outbox_service_unavailable' };
      }
      return this.outboxService.purgeExpiredEvents();
    }

    if (envelope.topic === OUTBOX_QUEUE_TOPICS.LAG_ALERT_TICK) {
      if (!this.outboxService) {
        return { handled: false, skipped: true, reason: 'outbox_service_unavailable' };
      }
      return this.outboxService.checkLagAndAlert();
    }

    if (envelope.topic === RECONCILIATION_QUEUE_TOPICS.RUN_JOB) {
      if (!this.reconciliationService) {
        return { handled: false, skipped: true, reason: 'reconciliation_service_unavailable' };
      }
      const payload = (envelope.payload ?? {}) as QueuedReconciliationRunJobPayload;
      return this.reconciliationService.processQueuedRun(payload);
    }

    if (envelope.topic === RECONCILIATION_QUEUE_TOPICS.SCHEDULE_TICK) {
      if (!this.reconciliationService) {
        return { handled: false, skipped: true, reason: 'reconciliation_service_unavailable' };
      }
      return this.reconciliationService.triggerDueScheduledJobs();
    }

    if (envelope.topic === BACKUP_QUEUE_TOPICS.SCHEDULE_TICK) {
      if (!this.backupOpsService) {
        return { handled: false, skipped: true, reason: 'backup_ops_service_unavailable' };
      }
      return this.backupOpsService.triggerDueScheduledBackups();
    }

    if (envelope.topic === BACKUP_QUEUE_TOPICS.RETENTION_PRUNE_TICK) {
      if (!this.backupOpsService) {
        return { handled: false, skipped: true, reason: 'backup_ops_service_unavailable' };
      }
      return this.backupOpsService.pruneExpiredBackups();
    }

    if (envelope.topic === BACKUP_QUEUE_TOPICS.VERIFY_DRILL_TICK) {
      if (!this.backupOpsService) {
        return { handled: false, skipped: true, reason: 'backup_ops_service_unavailable' };
      }
      return (
        (await this.backupOpsService.runScheduledVerifyDrill()) ?? {
          handled: true,
          skipped: true,
          reason: 'no_backup_candidate_or_drill_disabled',
        }
      );
    }

    if (envelope.topic === BACKUP_QUEUE_TOPICS.RUN_JOB) {
      if (!this.backupOpsService) {
        return { handled: false, skipped: true, reason: 'backup_ops_service_unavailable' };
      }
      const payload = (envelope.payload ?? {}) as {
        policyId?: number;
        policyCode?: string;
        targetType?: BackupTargetType;
        actorName?: string;
        note?: string;
      };
      return this.backupOpsService.runBackup({
        ...payload,
        triggerSource: 'SCHEDULED',
      });
    }

    if (envelope.topic === DR_QUEUE_TOPICS.SYNC_TICK) {
      if (!this.drOpsService) {
        return { handled: false, skipped: true, reason: 'dr_ops_service_unavailable' };
      }
      return this.drOpsService.runScheduledSync();
    }

    if (envelope.topic === DR_QUEUE_TOPICS.DRILL_CHECK_TICK) {
      if (!this.drOpsService) {
        return { handled: false, skipped: true, reason: 'dr_ops_service_unavailable' };
      }
      return this.drOpsService.runScheduledDrillCheck();
    }

    if (envelope.topic === PRIVILEGED_ACCESS_QUEUE_TOPICS.EXPIRATION_SWEEP_TICK) {
      if (!this.privilegedAccessService) {
        return { handled: false, skipped: true, reason: 'privileged_access_service_unavailable' };
      }
      return this.privilegedAccessService.sweepExpiredAccess();
    }

    if (envelope.topic === PRIVILEGED_ACCESS_QUEUE_TOPICS.REVIEW_SCHEDULE_TICK) {
      if (!this.privilegedAccessService) {
        return { handled: false, skipped: true, reason: 'privileged_access_service_unavailable' };
      }
      return this.privilegedAccessService.runScheduledReviewCheck();
    }

    if (envelope.topic === DATA_GOVERNANCE_QUEUE_TOPICS.RETENTION_SWEEP_TICK) {
      if (!this.dataGovernanceService) {
        return { handled: false, skipped: true, reason: 'data_governance_service_unavailable' };
      }
      return this.dataGovernanceService.runRetentionSweep();
    }

    if (envelope.topic === DATA_GOVERNANCE_QUEUE_TOPICS.GOVERNANCE_EXPIRATION_TICK) {
      if (!this.dataGovernanceService) {
        return { handled: false, skipped: true, reason: 'data_governance_service_unavailable' };
      }
      return this.dataGovernanceService.runExpirationSweep();
    }

    if (envelope.topic === COMPLIANCE_QUEUE_TOPICS.REVIEW_REMINDER_SWEEP_TICK) {
      if (!this.complianceService) {
        return { handled: false, skipped: true, reason: 'compliance_service_unavailable' };
      }
      return this.complianceService.runReviewReminderSweep();
    }

    if (
      envelope.topic === 'system.maintenance.tick' ||
      envelope.topic === 'reports.schedule.tick' ||
      envelope.topic === 'workflows.sla.tick' ||
      envelope.topic === 'calendar.reminder.tick'
    ) {
      return this.handleMaintenanceTick(envelope);
    }

    return this.handleGenericSystemEvent(envelope);
  }

  /**
   * 1. Xử lý topic `system.maintenance.tick` / `reports.schedule.tick`:
   * - Dọn thùng rác quá hạn (`FilesService.purgeExpiredTrash`)
   * - Retry các thông báo gửi lỗi đến hạn (`NotificationChannelsService.retryDueDeliveries`)
   * - Tự động thu hồi file Export & Report tạm đã hết hạn (`8.3.8` & `8.4.6`)
   * - Tự động kích hoạt các Lịch gửi báo cáo định kỳ đến hạn (`DAILY` / `WEEKLY` / `MONTHLY` — `8.4.5` & `8.4.6`)
   */
  private async handleMaintenanceTick(envelope: MessageEnvelope): Promise<unknown> {
    const payload = (envelope.payload ?? {}) as SystemMaintenanceTickPayload;
    const effectiveNow =
      payload.now instanceof Date
        ? payload.now
        : typeof payload.now === 'string' || typeof payload.now === 'number'
          ? new Date(payload.now)
          : new Date();
    const nowDate = Number.isNaN(effectiveNow.getTime()) ? new Date() : effectiveNow;

    const totals: MaintenanceTotals = {
      purgedTrashCount: 0,
      cleanedUnusedFilesCount: 0,
      retriedDeliveriesCount: 0,
      purgedExportArtifactsCount: 0,
      purgedReportArtifactsCount: 0,
      triggeredReportSchedulesCount: 0,
      triggeredReportSchedules: [],
      workflowSlaWarningsCount: 0,
      workflowSlaOverdueCount: 0,
      calendarRemindersDispatchedCount: 0,
    };
    await this.runMaintenanceSteps(this.listMaintenanceSteps(nowDate, payload.module, totals));

    return { handled: true, topic: envelope.topic, id: envelope.id, ...totals };
  }

  /** Danh sách việc bảo trì theo thứ tự chạy: mỗi việc thuộc module nào và làm gì */
  private listMaintenanceSteps(
    nowDate: Date,
    onlyModule: string | undefined,
    totals: MaintenanceTotals,
  ): readonly MaintenanceStep[] {
    const exportRegistry = this.exportRegistry ?? defaultExportRegistry;
    const reportRegistry = this.reportRegistry ?? defaultReportRegistry;
    const reportFilter = onlyModule ? { module: onlyModule } : undefined;

    return [
      {
        moduleName: 'files',
        run: async () => {
          if (!this.filesService) return;
          const trashRes = await this.filesService.purgeExpiredTrash(undefined, {
            skipQueuePublish: true,
          });
          totals.purgedTrashCount = trashRes.purgedCount;

          if (typeof this.filesService.cleanupUnusedFiles !== 'function') return;
          const unusedRes = await this.filesService
            .cleanupUnusedFiles({ action: 'trash' })
            .catch(() => null);
          totals.cleanedUnusedFilesCount = unusedRes?.cleanedCount ?? 0;
        },
      },
      {
        moduleName: 'notification-delivery',
        run: async () => {
          if (!this.notificationChannelsService) return;
          const retryRes = await this.notificationChannelsService.retryDueDeliveries();
          totals.retriedDeliveriesCount = retryRes.retriedCount;
        },
      },
      {
        moduleName: 'exports',
        run: async () => {
          const purged = this.exportsService
            ? await this.exportsService.purgeExpiredExports(nowDate)
            : exportRegistry.purgeExpiredArtifacts(nowDate);
          totals.purgedExportArtifactsCount = purged.purgedCount;
        },
      },
      {
        moduleName: 'reports',
        run: async () => {
          const purged =
            this.reportsService && typeof this.reportsService.purgeExpiredReports === 'function'
              ? await this.reportsService.purgeExpiredReports(nowDate)
              : reportRegistry.purgeExpiredReportArtifacts(nowDate);
          totals.purgedReportArtifactsCount = purged.purgedCount;
        },
      },
      {
        moduleName: 'workflows',
        run: async () => {
          if (!this.workflowsService) return;
          const slaRes = await this.workflowsService.scanSlaAndNotifyOverdue(nowDate);
          totals.workflowSlaWarningsCount = slaRes.warningsTriggeredCount;
          totals.workflowSlaOverdueCount = slaRes.overdueMarkedCount;
        },
      },
      {
        moduleName: 'calendar',
        run: async () => {
          if (!this.calendarService) return;
          const calRes = await this.calendarService.scanAndDispatchReminders(nowDate);
          totals.calendarRemindersDispatchedCount = calRes.dispatchedCount;
        },
      },
      {
        moduleName: 'reports',
        run: async () => {
          const dueScheduleResult = this.reportsService
            ? await this.reportsService.triggerDueReportSchedules(nowDate, reportFilter)
            : await reportRegistry.triggerDueSchedules(nowDate, reportFilter);
          totals.triggeredReportSchedulesCount = dueScheduleResult.triggeredCount;
          totals.triggeredReportSchedules = dueScheduleResult.results;
        },
      },
    ];
  }

  /** Chạy lần lượt, bỏ qua module không dùng; một việc lỗi không chặn việc sau, cuối lượt mới báo lỗi */
  private async runMaintenanceSteps(steps: readonly MaintenanceStep[]): Promise<void> {
    const failures: unknown[] = [];
    for (const step of steps) {
      if (!shouldRunMaintenance(step.moduleName)) continue;
      try {
        await step.run();
      } catch (err) {
        this.logger.error(
          `Maintenance step of module "${step.moduleName}" failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        failures.push(err);
      }
    }
    if (failures.length > 0) throw failures[0];
  }

  /** 2. Xử lý các sự kiện nội bộ mặc định trên hàng đợi `system.events` */
  private handleGenericSystemEvent(envelope: MessageEnvelope): unknown {
    return {
      handled: true,
      topic: envelope.topic,
      id: envelope.id,
    };
  }
}
