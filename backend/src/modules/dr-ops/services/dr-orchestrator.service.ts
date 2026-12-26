import { Injectable } from '@nestjs/common';
import type { IDrOpsPublicService } from '../contracts/index.js';
import type { DrDrillType, DrSyncScope, DrSyncTrigger } from '../enum/dr-ops.enum.js';
import type {
  DrDrillView,
  DrOverviewView,
  DrReconciliationReportView,
  DrSyncRunView,
} from '../types/dr-ops.types.js';
import { DrDrillService } from './dr-drill.service.js';
import { DrProfileService } from './dr-profile.service.js';
import { DrReconciliationService } from './dr-reconciliation.service.js';
import { DrSyncService } from './dr-sync.service.js';

@Injectable()
export class DrOrchestratorService implements IDrOpsPublicService {
  constructor(
    private readonly profileService: DrProfileService,
    private readonly syncService: DrSyncService,
    private readonly reconciliationService: DrReconciliationService,
    private readonly drillService: DrDrillService,
  ) {}

  /** Lấy bức tranh chung về DR: sức khỏe, lần đồng bộ, đối soát và diễn tập gần nhất */
  public getOverview(): Promise<DrOverviewView> {
    return this.profileService.getOverview();
  }

  /** Chép file sang site dự phòng ngay, còn DB thì chỉ đo độ trễ; trả về kết quả lần chạy */
  public runSync(input?: {
    scope?: DrSyncScope | undefined;
    triggerSource?: DrSyncTrigger | undefined;
    actorUserId?: number | null | undefined;
    actorName?: string | null | undefined;
  }): Promise<DrSyncRunView> {
    return this.syncService.runSync(input);
  }

  /** Đồng bộ sang site dự phòng theo lịch; DR đang tắt thì bỏ qua */
  public runScheduledSync(): Promise<DrSyncRunView | { skipped: true; reason: string }> {
    return this.syncService.runScheduledSync();
  }

  /** Kiểm tra hạn diễn tập DR; quá hạn thì tự chạy diễn tập hoặc gửi cảnh báo, tùy cấu hình */
  public runScheduledDrillCheck(): Promise<
    DrDrillView | { overdue: boolean; action: string; nextDrillDueAt: string | null }
  > {
    return this.drillService.runScheduledDrillCheck();
  }

  /** So dữ liệu giữa site chính và site dự phòng, trả về báo cáo phần thiếu, trùng, lệch */
  public runReconciliation(input?: {
    scope?: DrSyncScope | undefined;
    switchExecutionId?: number | null | undefined;
    actorUserId?: number | null | undefined;
    actorName?: string | null | undefined;
  }): Promise<DrReconciliationReportView> {
    return this.reconciliationService.runReconciliation(input);
  }

  /** Chạy một buổi diễn tập DR và trả về kết quả đo được */
  public runDrill(input?: {
    drillType?: DrDrillType | undefined;
    scenario?: string | undefined;
    actorUserId?: number | null | undefined;
    actorName?: string | null | undefined;
    lessonsLearned?: string | undefined;
  }): Promise<DrDrillView> {
    return this.drillService.runDrill(input);
  }
}
