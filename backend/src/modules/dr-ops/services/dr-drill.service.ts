import { randomUUID } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { DR_DOMAIN_EVENTS, type PaginatedResult } from '@packages/kernel/index.js';
import { AuditLogService } from '@packages/security/index.js';
import type { DrDrillEntity } from '../entities/dr-drill.entity.js';
import type { DrProfileEntity } from '../entities/dr-profile.entity.js';
import {
  DR_AUDIT_ACTIONS,
  DR_CHECKLIST_STEP_STATUS,
  DR_DRILL_STATUS,
  DR_DRILL_TYPE,
  DR_RECONCILE_STATUS,
  DR_SWITCH_DIRECTION,
  DR_SWITCH_MODE,
  DR_SYNC_SCOPE,
  DR_SYNC_TRIGGER,
  type DrDrillStatus,
  type DrDrillType,
} from '../enum/dr-ops.enum.js';
import { evaluateRpoCompliance, evaluateRtoCompliance } from '../helpers/dr-checklist.helper.js';
import {
  hasDrDbCredentials,
  hasSecondaryDrS3Bucket,
  measureStandbyDbReplicationLag,
  probeDrS3Bucket,
} from '../helpers/dr-infra-connector.helper.js';
import { DrDrillRepository, type ListDrDrillsFilter } from '../repositories/dr-drill.repository.js';
import { DrProfileRepository } from '../repositories/dr-profile.repository.js';
import { DrOpsResponseMapper } from '../responses/dr-ops.response.js';
import type { DrDrillView } from '../types/dr-ops.types.js';
import { DrAlertService } from './dr-alert.service.js';
import { DrProfileService } from './dr-profile.service.js';
import { DrReconciliationService } from './dr-reconciliation.service.js';
import { DrSwitchoverService } from './dr-switchover.service.js';
import { DrSyncService } from './dr-sync.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RunDrillInput {
  drillType?: DrDrillType | undefined;
  scenario?: string | undefined;
  measuredRpoSeconds?: number | undefined;
  measuredRtoSeconds?: number | undefined;
  lessonsLearned?: string | undefined;
  actorUserId?: number | null | undefined;
  actorName?: string | null | undefined;
}

/** Thông tin của buổi diễn tập, chốt từ đầu và dùng chung cho mọi bước */
interface DrillPlan {
  readonly input: RunDrillInput | undefined;
  readonly drillType: DrDrillType;
  readonly scenario: string;
  readonly actorName: string;
  readonly startedAt: Date;
  readonly drillCode: string;
}

/** Làm được tới đâu ghi tới đó, để khi một bước lỗi vẫn lưu được phần đã làm */
interface DrillProgress {
  readonly steps: Array<{ name: string; status: string; durationMs: number; detail?: string }>;
  switchExecutionId: number | null;
  reconciliationReportId: number | null;
  reconciliationDiscrepancies: number;
  rpoSeconds: number | null;
  errorMessage: string | null;
}

/** Kết quả chấm điểm của buổi diễn tập */
interface DrillScore {
  readonly completedAt: Date;
  readonly durationMs: number;
  readonly rtoSeconds: number;
  readonly rpoMet: boolean;
  readonly rtoMet: boolean;
  readonly status: DrDrillStatus;
}

@Injectable()
export class DrDrillService {
  private readonly logger = new Logger(DrDrillService.name);

  constructor(
    private readonly config: CoreConfigService,
    private readonly profileService: DrProfileService,
    private readonly profileRepo: DrProfileRepository,
    private readonly drillRepo: DrDrillRepository,
    private readonly syncService: DrSyncService,
    private readonly switchoverService: DrSwitchoverService,
    private readonly reconciliationService: DrReconciliationService,
    private readonly alertService: DrAlertService,
    @Optional() private readonly auditLog?: AuditLogService,
  ) {}

  /** Chạy diễn tập DR định kỳ hoặc thủ công: kiểm tra sync (RPO) + mô phỏng chuyển site (RTO) + đối soát. */
  public async runDrill(input?: RunDrillInput): Promise<DrDrillView> {
    try {
      return await this.executeRunDrill(input);
    } finally {
      this.profileService.invalidateOverviewCache?.();
    }
  }

  /** Chạy một buổi diễn tập DR: đồng bộ, giả lập chuyển site, đối soát, rồi lưu kết quả đạt hay không */
  private async executeRunDrill(input?: RunDrillInput): Promise<DrDrillView> {
    const profile = await this.profileService.getOrCreateDefaultProfile();
    const drill = this.planDrill(input);
    const progress: DrillProgress = {
      steps: [],
      switchExecutionId: null,
      reconciliationReportId: null,
      reconciliationDiscrepancies: 0,
      rpoSeconds: input?.measuredRpoSeconds ?? null,
      errorMessage: null,
    };

    try {
      // Bước 1: thử nối tới DB và kho file của site dự phòng (nếu đã cấu hình thật)
      await this.probeStandbySite(progress);

      // Bước 2: đồng bộ dữ liệu và đo xem site dự phòng trễ bao nhiêu (RPO)
      await this.syncAndMeasureRpo(drill, progress);

      // Bước 3: giả lập chuyển site rồi đối soát dữ liệu
      if (
        drill.drillType === DR_DRILL_TYPE.MANUAL_SIMULATION ||
        drill.drillType === DR_DRILL_TYPE.SCHEDULED_SIMULATION
      ) {
        await this.simulateFailover(drill, progress);
      }
    } catch (err) {
      progress.errorMessage = err instanceof Error ? err.message : String(err);
      progress.steps.push({
        name: 'drill_execution_error',
        status: 'FAILED',
        durationMs: Math.max(0, Date.now() - drill.startedAt.getTime()),
        detail: progress.errorMessage,
      });
    }

    // Bước 4: chấm đạt hay không rồi lưu buổi diễn tập, kể cả khi có bước lỗi
    const score = this.scoreDrill(drill, progress, profile);
    const saved = await this.saveDrill(drill, progress, score, profile);

    // Bước 5: ghi vào hồ sơ DR lần diễn tập này và hạn lần tới
    await this.saveDrillToProfile(profile, score);

    // Bước 6: báo kết quả và ghi nhật ký kiểm toán
    await this.announceResult(saved.drillCode, progress, score, profile);
    await this.recordDrillAudit(saved.drillCode, drill, progress, score);

    return DrOpsResponseMapper.toDrillView(saved);
  }

  /** Chốt loại diễn tập, kịch bản, người chạy và đặt mã cho buổi diễn tập */
  private planDrill(input?: RunDrillInput): DrillPlan {
    const startedAt = new Date();
    return {
      input,
      drillType: input?.drillType ?? DR_DRILL_TYPE.MANUAL_SIMULATION,
      scenario:
        input?.scenario?.trim() || 'Diễn tập chuyển đổi DC chính → DR và đo RTO/RPO thực tế',
      actorName: input?.actorName?.trim() || 'system-dr-drill',
      startedAt,
      drillCode: `DRD-${startedAt.toISOString().slice(0, 10).replace(/-/g, '')}-${randomUUID().slice(0, 8).toUpperCase()}`,
    };
  }

  /** Thử nối tới DB và kho S3 của site dự phòng; nơi nào chưa cấu hình thì bỏ qua */
  private async probeStandbySite(progress: DrillProgress): Promise<void> {
    if (hasDrDbCredentials(this.config.dr.db)) {
      const probeStart = Date.now();
      const dbProbe = await measureStandbyDbReplicationLag(
        this.config.database.connection,
        this.config.dr.db,
        this.config.database.port,
      );
      progress.steps.push({
        name: 'dr_standby_db_live_probe',
        status: dbProbe.reachable ? 'PASSED' : 'FAILED',
        durationMs: Date.now() - probeStart,
        detail: `[LIVE_VERIFIED] ${dbProbe.note}`,
      });
      if (!dbProbe.reachable) {
        progress.errorMessage = dbProbe.note;
      }
    }
    if (hasSecondaryDrS3Bucket(this.config.dr.storage)) {
      const probeStart = Date.now();
      const s3Probe = await probeDrS3Bucket(this.config.dr.storage);
      progress.steps.push({
        name: 'dr_s3_bucket_live_probe',
        status: s3Probe.reachable ? 'PASSED' : 'FAILED',
        durationMs: s3Probe.latencyMs || Date.now() - probeStart,
        detail: `[LIVE_VERIFIED] ${s3Probe.note}`,
      });
      if (!s3Probe.reachable && !progress.errorMessage) {
        progress.errorMessage = s3Probe.note;
      }
    }
  }

  /** Đồng bộ sang site dự phòng và ghi lại độ trễ dữ liệu; đã nhập số đo tay thì giữ số đó */
  private async syncAndMeasureRpo(drill: DrillPlan, progress: DrillProgress): Promise<void> {
    const syncStart = Date.now();
    const syncRes = await this.syncService.runSync({
      scope: DR_SYNC_SCOPE.FULL,
      triggerSource: DR_SYNC_TRIGGER.PRE_SWITCH,
      actorUserId: drill.input?.actorUserId,
      actorName: drill.actorName,
    });
    if (progress.rpoSeconds === null) {
      progress.rpoSeconds = syncRes.actualRpoSeconds;
    }
    progress.steps.push({
      name: 'sync_and_rpo_check',
      status: syncRes.rpoMet ? 'PASSED' : 'WARNING',
      durationMs: Date.now() - syncStart,
      detail: `sync=${syncRes.syncCode}, rpo=${syncRes.actualRpoSeconds ?? 'unknown'}s`,
    });
  }

  /** Giả lập chuyển sang site dự phòng: đánh dấu xong các việc bắt buộc, đối soát rồi hoàn tất */
  private async simulateFailover(drill: DrillPlan, progress: DrillProgress): Promise<void> {
    const { drillCode, actorName } = drill;
    const actorUserId = drill.input?.actorUserId;
    const switchStart = Date.now();
    const sw = await this.switchoverService.initiateSwitch({
      direction: DR_SWITCH_DIRECTION.FAILOVER,
      mode: DR_SWITCH_MODE.SIMULATED,
      reason: `DR Drill (${drillCode}): ${drill.scenario}`,
      actorUserId,
      actorName,
    });
    progress.switchExecutionId = sw.id;

    for (const item of sw.checklist) {
      if (item.required) {
        await this.switchoverService.updateChecklistStep(sw.id, item.stepKey, {
          status: DR_CHECKLIST_STEP_STATUS.COMPLETED,
          note: `Verified in DR drill ${drillCode}`,
          actorUserId,
          actorName,
        });
      }
    }

    const reportId = await this.reconcileAfterSwitch(sw.id, drill, progress);

    const completedSwitch = await this.switchoverService.completeSwitch(sw.id, {
      reconciliationReportId: reportId,
      actorUserId,
      actorName,
    });
    progress.steps.push({
      name: 'simulated_failover_checklist',
      status: 'PASSED',
      durationMs: Date.now() - switchStart,
      detail: `[SIMULATED] switch=${completedSwitch.switchCode}`,
    });
  }

  /** Đối soát dữ liệu hai site sau khi chuyển, trả về id của báo cáo đối soát */
  private async reconcileAfterSwitch(
    switchExecutionId: number,
    drill: DrillPlan,
    progress: DrillProgress,
  ): Promise<number> {
    const reconcileStart = Date.now();
    const rec = await this.reconciliationService.runReconciliation({
      scope: DR_SYNC_SCOPE.FULL,
      switchExecutionId,
      actorUserId: drill.input?.actorUserId,
      actorName: drill.actorName,
    });
    progress.reconciliationReportId = rec.id;
    progress.reconciliationDiscrepancies = rec.totalDiscrepancies ?? 0;
    progress.steps.push({
      name: 'post_switch_reconciliation',
      status: rec.status === DR_RECONCILE_STATUS.PASSED ? 'PASSED' : 'FAILED',
      durationMs: Date.now() - reconcileStart,
      detail: `[LIVE_VERIFIED] report=${rec.reportCode}, discrepancies=${progress.reconciliationDiscrepancies}`,
    });
    return rec.id;
  }

  /** Chấm buổi diễn tập: đạt khi không lỗi, dữ liệu khớp, và cả RPO lẫn RTO nằm trong mục tiêu */
  private scoreDrill(
    drill: DrillPlan,
    progress: DrillProgress,
    profile: DrProfileEntity,
  ): DrillScore {
    const completedAt = new Date();
    const durationMs = Math.max(0, completedAt.getTime() - drill.startedAt.getTime());
    const rtoSeconds =
      drill.input?.measuredRtoSeconds ?? Math.max(0, Math.round(durationMs / 1000));

    const rpoEval = evaluateRpoCompliance(progress.rpoSeconds, profile.rpoTargetSeconds);
    const rtoEval = evaluateRtoCompliance(rtoSeconds, profile.rtoTargetSeconds);
    const passed =
      progress.errorMessage === null &&
      progress.reconciliationDiscrepancies === 0 &&
      rpoEval.met &&
      rtoEval.met;
    return {
      completedAt,
      durationMs,
      rtoSeconds,
      rpoMet: rpoEval.met,
      rtoMet: rtoEval.met,
      status: passed ? DR_DRILL_STATUS.PASSED : DR_DRILL_STATUS.FAILED,
    };
  }

  /** Lưu buổi diễn tập kèm số đo và kết quả từng bước */
  private saveDrill(
    drill: DrillPlan,
    progress: DrillProgress,
    score: DrillScore,
    profile: DrProfileEntity,
  ): Promise<DrDrillEntity> {
    return this.drillRepo.saveEntity({
      drillCode: drill.drillCode,
      profileCode: profile.code,
      drillType: drill.drillType,
      scenario: drill.scenario,
      status: score.status,
      rpoTargetSeconds: profile.rpoTargetSeconds,
      rtoTargetSeconds: profile.rtoTargetSeconds,
      measuredRpoSeconds: progress.rpoSeconds,
      measuredRtoSeconds: score.rtoSeconds,
      rpoMet: score.rpoMet,
      rtoMet: score.rtoMet,
      switchExecutionId: progress.switchExecutionId,
      reconciliationReportId: progress.reconciliationReportId,
      stepsJson: JSON.stringify(progress.steps),
      lessonsLearned: drill.input?.lessonsLearned?.trim() || null,
      actorUserId: drill.input?.actorUserId ?? null,
      actorName: drill.actorName,
      startedAt: drill.startedAt,
      completedAt: score.completedAt,
      durationMs: score.durationMs,
      errorMessage: progress.errorMessage,
    });
  }

  /** Ghi vào hồ sơ DR thời điểm diễn tập, RTO đo được và hạn diễn tập lần tới */
  private async saveDrillToProfile(profile: DrProfileEntity, score: DrillScore): Promise<void> {
    profile.lastDrillAt = score.completedAt;
    profile.lastRtoSeconds = score.rtoSeconds;
    profile.nextDrillDueAt = new Date(
      score.completedAt.getTime() + profile.drillIntervalDays * DAY_MS,
    );
    if (this.profileRepo.isDatabaseReady()) {
      await this.profileRepo.saveEntity(profile);
    }
  }

  /** Diễn tập đạt thì phát sự kiện, không đạt thì gửi cảnh báo */
  private async announceResult(
    drillCode: string,
    progress: DrillProgress,
    score: DrillScore,
    profile: DrProfileEntity,
  ): Promise<void> {
    const measured = {
      drillCode,
      measuredRpoSeconds: progress.rpoSeconds,
      measuredRtoSeconds: score.rtoSeconds,
    };
    if (score.status === DR_DRILL_STATUS.PASSED) {
      await this.alertService.publishEvent(
        DR_DOMAIN_EVENTS.DRILL_PASSED,
        'DrDrill',
        drillCode,
        measured,
      );
    } else {
      await this.alertService.emitAlert({
        eventName: DR_DOMAIN_EVENTS.DRILL_FAILED,
        alertCode: 'DR_DRILL_FAILED',
        title: `Diễn tập DR không đạt mục tiêu (${drillCode})`,
        description: `RPO=${progress.rpoSeconds ?? 'N/A'}s (mục tiêu ${profile.rpoTargetSeconds}s), RTO=${score.rtoSeconds}s (mục tiêu ${profile.rtoTargetSeconds}s).${progress.errorMessage ? ` Lỗi: ${progress.errorMessage}` : ''}`,
        severity: 'P1',
        aggregateId: drillCode,
        metadata: measured,
      });
    }
  }

  /** Ghi nhật ký kiểm toán cho buổi diễn tập; ghi lỗi thì bỏ qua */
  private async recordDrillAudit(
    drillCode: string,
    drill: DrillPlan,
    progress: DrillProgress,
    score: DrillScore,
  ): Promise<void> {
    if (this.auditLog) {
      await this.auditLog
        .record({
          module: 'dr-ops',
          feature: 'dr_drill',
          action: DR_AUDIT_ACTIONS.DRILL_EXECUTED,
          resourceType: 'DR_DRILL',
          resourceId: drillCode,
          actorUserId: drill.input?.actorUserId ?? null,
          actorIdentifier: drill.actorName,
          afterData: {
            drillCode,
            status: score.status,
            measuredRpoSeconds: progress.rpoSeconds,
            measuredRtoSeconds: score.rtoSeconds,
            rpoMet: score.rpoMet,
            rtoMet: score.rtoMet,
          },
        })
        .catch(() => undefined);
    }
  }

  /** Kiểm tra hạn diễn tập định kỳ; nếu quá hạn sẽ chạy tự động hoặc phát cảnh báo quá hạn. */
  public async runScheduledDrillCheck(): Promise<
    DrDrillView | { overdue: boolean; action: string; nextDrillDueAt: string | null }
  > {
    const profile = await this.profileService.getOrCreateDefaultProfile();
    if (!this.config.dr.enabled && !profile.isEnabled) {
      this.logger.debug('Skipping DR scheduled drill check because DR is disabled');
      return {
        overdue: false,
        action: 'skipped_dr_disabled',
        nextDrillDueAt: profile.nextDrillDueAt
          ? new Date(profile.nextDrillDueAt).toISOString()
          : null,
      };
    }

    const dueAtMs = profile.nextDrillDueAt ? new Date(profile.nextDrillDueAt).getTime() : 0;
    const isOverdue = dueAtMs === 0 || dueAtMs <= Date.now();
    if (!isOverdue) {
      return {
        overdue: false,
        action: 'not_due',
        nextDrillDueAt: profile.nextDrillDueAt
          ? new Date(profile.nextDrillDueAt).toISOString()
          : null,
      };
    }

    if (this.config.dr.autoExecuteScheduledDrill) {
      return this.runDrill({
        drillType: DR_DRILL_TYPE.SCHEDULED_SIMULATION,
        scenario: 'Scheduled periodic DR simulation drill',
        actorName: 'scheduler-dr-drill',
      });
    }

    await this.alertService.emitAlert({
      eventName: DR_DOMAIN_EVENTS.DRILL_OVERDUE,
      alertCode: 'DR_DRILL_OVERDUE',
      title: 'Quá hạn diễn tập Disaster Recovery định kỳ',
      description: `Hồ sơ DR ${profile.code} đã quá hạn diễn tập định kỳ (chu kỳ ${profile.drillIntervalDays} ngày). Vui lòng tổ chức DR Drill để đo RTO/RPO thực tế.`,
      severity: 'P2',
      aggregateId: profile.code,
      metadata: {
        nextDrillDueAt: profile.nextDrillDueAt
          ? new Date(profile.nextDrillDueAt).toISOString()
          : null,
      },
    });

    return {
      overdue: true,
      action: 'alert_emitted',
      nextDrillDueAt: profile.nextDrillDueAt
        ? new Date(profile.nextDrillDueAt).toISOString()
        : null,
    };
  }

  /** Liệt kê các buổi diễn tập DR theo bộ lọc, có phân trang */
  public async listDrills(filter: ListDrDrillsFilter): Promise<PaginatedResult<DrDrillView>> {
    const page = await this.drillRepo.listPaginated(filter);
    return {
      ...page,
      data: page.data.map((item) => DrOpsResponseMapper.toDrillView(item)),
    };
  }
}
