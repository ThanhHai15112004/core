import { Injectable, Logger, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  BACKUP_DOMAIN_EVENTS,
  DomainEventBusService,
  InMemoryTtlCache,
  defaultDomainEventBus,
  type PaginatedResult,
} from '@packages/kernel/index.js';
import { AuditLogService } from '@packages/security/index.js';
import { BaseStorageProvider } from '@packages/storage/index.js';
import type { IBackupOpsPublicService } from '../contracts/index.js';
import {
  BACKUP_AUDIT_ACTIONS,
  BACKUP_RECORD_STATUS,
  BACKUP_TARGET_TYPE,
  BACKUP_TRIGGER_SOURCE,
  BACKUP_VERIFY_STATUS,
} from '../enum/backup-ops.enum.js';
import {
  BackupPolicyCodeDuplicateException,
  BackupPolicyNotFoundException,
  BackupRecordNotFoundException,
} from '../exceptions/backup-ops.exceptions.js';
import type { BackupPolicyEntity } from '../entities/backup-policy.entity.js';
import type { BackupRecordEntity } from '../entities/backup-record.entity.js';
import { computeNextRunAt, isCronDue } from '../helpers/backup-cron.helper.js';
import { buildBackupRunbook } from '../helpers/backup-runbook.helper.js';
import { BackupPolicyRepository } from '../repositories/backup-policy.repository.js';
import {
  BackupRecordRepository,
  type ListBackupRecordsFilter,
} from '../repositories/backup-record.repository.js';
import type {
  CreateBackupPolicyRequest,
  UpdateBackupPolicyRequest,
} from '../requests/backup-ops.requests.js';
import { BackupOpsResponseMapper } from '../responses/backup-ops.response.js';
import type {
  BackupOverviewView,
  BackupPolicyView,
  BackupPruneResult,
  BackupRecordView,
  BackupRunbookView,
  StorageVersioningStatusView,
} from '../types/backup-ops.types.js';
import { BackupAlertService } from './backup-alert.service.js';
import { BackupRestoreDrillService } from './backup-restore-drill.service.js';
import { BackupRunService, type RunBackupInput } from './backup-run.service.js';
import { StorageBackupService } from './storage-backup.service.js';

const BACKUP_OVERVIEW_CACHE_TTL_MS = 20_000;

// Số giờ kể từ lần chạy trước; chưa chạy lần nào thì tính từ lúc tạo chính sách
function hoursSinceLastRun(policy: BackupPolicyEntity, nowMs: number): number {
  const since = policy.lastRunAt ?? policy.createdAt;
  return (nowMs - new Date(since).getTime()) / 3_600_000;
}

@Injectable()
export class BackupOrchestratorService implements IBackupOpsPublicService {
  private readonly logger = new Logger(BackupOrchestratorService.name);
  private readonly eventBus: DomainEventBusService;
  private readonly overviewCache = new InMemoryTtlCache<BackupOverviewView>({
    defaultTtlMs: BACKUP_OVERVIEW_CACHE_TTL_MS,
  });

  constructor(
    private readonly config: CoreConfigService,
    private readonly storage: BaseStorageProvider,
    private readonly policyRepo: BackupPolicyRepository,
    private readonly recordRepo: BackupRecordRepository,
    private readonly backupRun: BackupRunService,
    private readonly storageBackup: StorageBackupService,
    private readonly drillService: BackupRestoreDrillService,
    private readonly alertService: BackupAlertService,
    @Optional() private readonly auditLog?: AuditLogService,
    @Optional() eventBus?: DomainEventBusService,
  ) {
    this.eventBus = eventBus ?? defaultDomainEventBus;
  }

  /** Xóa số liệu tổng quan sao lưu đang lưu tạm để lần xem sau tính lại */
  public clearOverviewCache(): void {
    this.overviewCache.clear();
  }

  /** Trả về tổng quan sao lưu, dùng lại kết quả đã tính trong 20 giây gần nhất */
  public getOverview(): Promise<BackupOverviewView> {
    return this.overviewCache.getOrLoad('overview', () => this.computeOverview());
  }

  /** Tính tình hình sao lưu và xếp mức khỏe: tốt, cảnh báo, nghiêm trọng hoặc chưa rõ */
  private async computeOverview(): Promise<BackupOverviewView> {
    const [policies, stats, latestDb, latestStorage, versioning] = await Promise.all([
      this.policyRepo.listAll(),
      this.recordRepo.getStatsSnapshot(),
      this.recordRepo.findLatestByTarget(BACKUP_TARGET_TYPE.DATABASE),
      this.recordRepo.findLatestByTarget(BACKUP_TARGET_TYPE.STORAGE),
      this.storageBackup.getVersioningStatus().catch((): StorageVersioningStatusView => ({
        driver: this.storage.driverName,
        supported: false,
        status: 'unsupported',
        bucket: null,
      })),
    ]);

    const nowMs = Date.now();
    let stalePoliciesCount = 0;
    for (const p of policies) {
      if (!p.isEnabled) continue;
      const ageHours = hoursSinceLastRun(p, nowMs);
      if (ageHours > p.staleThresholdHours) stalePoliciesCount++;
    }

    let healthStatus: BackupOverviewView['healthStatus'] = 'unknown';
    if (stats.failedRecords24h > 0 || latestDb?.status === BACKUP_RECORD_STATUS.FAILED) {
      healthStatus = 'critical';
    } else if (stalePoliciesCount > 0 || latestDb?.verifyStatus === BACKUP_VERIFY_STATUS.FAILED) {
      healthStatus = 'warning';
    } else if (latestDb?.status === BACKUP_RECORD_STATUS.SUCCESS) {
      healthStatus = 'healthy';
    }

    return {
      enabled: this.config.backup.enabled,
      healthStatus,
      encryptionConfigured: this.config.backup.encryptionKey.trim().length >= 16,
      encryptionEnabled: this.config.backup.encryptionEnabled,
      restoreExecutionEnabled: this.config.backup.restoreExecutionEnabled,
      stalePoliciesCount,
      totalRecords: stats.totalRecords,
      successfulRecords: stats.successfulRecords,
      failedRecords24h: stats.failedRecords24h,
      totalStoredBytes: stats.totalStoredBytes,
      drillTotalCount: stats.drillTotalCount,
      drillPassedCount: stats.drillPassedCount,
      latestDatabaseBackup: latestDb ? BackupOpsResponseMapper.toRecordView(latestDb) : null,
      latestStorageBackup: latestStorage
        ? BackupOpsResponseMapper.toRecordView(latestStorage)
        : null,
      storageVersioning: versioning,
      policies: policies.map((p) => BackupOpsResponseMapper.toPolicyView(p)),
    };
  }

  /** Lấy tất cả chính sách sao lưu để hiển thị */
  public async listPolicies(): Promise<BackupPolicyView[]> {
    const rows = await this.policyRepo.listAll();
    return rows.map((row) => BackupOpsResponseMapper.toPolicyView(row));
  }

  /** Tạo chính sách sao lưu, tính giờ chạy tới và ghi nhật ký kiểm toán; trùng mã thì báo lỗi */
  public async createPolicy(input: CreateBackupPolicyRequest): Promise<BackupPolicyView> {
    const existing = await this.policyRepo.findByCodeSafe(input.code);
    if (existing) {
      throw new BackupPolicyCodeDuplicateException(input.code);
    }
    const entity = await this.policyRepo.saveEntity({
      code: input.code,
      name: input.name,
      targetType: input.targetType,
      scheduleCron: input.scheduleCron,
      timezone: input.timezone,
      isEnabled: input.isEnabled,
      encryptionEnabled: input.encryptionEnabled,
      compressionEnabled: input.compressionEnabled,
      retentionDays: input.retentionDays,
      maxKeepCount: input.maxKeepCount,
      autoVerifyDrill: input.autoVerifyDrill,
      alertOnFailure: input.alertOnFailure,
      staleThresholdHours: input.staleThresholdHours,
      storagePrefix: input.storagePrefix,
      nextRunAt: computeNextRunAt(input.scheduleCron, new Date(), input.timezone),
    });

    await this.auditLog
      ?.record({
        module: 'backup-ops',
        feature: 'backup_policies',
        action: BACKUP_AUDIT_ACTIONS.POLICY_CREATED,
        resourceType: 'BACKUP_POLICY',
        resourceId: entity.code,
        afterData: {
          code: entity.code,
          targetType: entity.targetType,
          scheduleCron: entity.scheduleCron,
        },
      })
      .catch(() => undefined);

    this.clearOverviewCache();
    return BackupOpsResponseMapper.toPolicyView(entity);
  }

  /** Sửa chính sách sao lưu; đổi lịch thì tính lại giờ chạy tới, có ghi nhật ký kiểm toán */
  public async updatePolicy(
    id: number,
    input: UpdateBackupPolicyRequest,
  ): Promise<BackupPolicyView> {
    const entity = await this.policyRepo.findByIdSafe(id);
    if (!entity) {
      throw new BackupPolicyNotFoundException(id);
    }

    if (input.name !== undefined) entity.name = input.name;
    if (input.scheduleCron !== undefined) entity.scheduleCron = input.scheduleCron;
    if (input.timezone !== undefined) entity.timezone = input.timezone;
    if (input.scheduleCron !== undefined || input.timezone !== undefined) {
      entity.nextRunAt = computeNextRunAt(entity.scheduleCron, new Date(), entity.timezone);
    }
    if (input.isEnabled !== undefined) entity.isEnabled = input.isEnabled;
    if (input.encryptionEnabled !== undefined) entity.encryptionEnabled = input.encryptionEnabled;
    if (input.compressionEnabled !== undefined)
      entity.compressionEnabled = input.compressionEnabled;
    if (input.retentionDays !== undefined) entity.retentionDays = input.retentionDays;
    if (input.maxKeepCount !== undefined) entity.maxKeepCount = input.maxKeepCount;
    if (input.autoVerifyDrill !== undefined) entity.autoVerifyDrill = input.autoVerifyDrill;
    if (input.alertOnFailure !== undefined) entity.alertOnFailure = input.alertOnFailure;
    if (input.staleThresholdHours !== undefined)
      entity.staleThresholdHours = input.staleThresholdHours;
    if (input.storagePrefix !== undefined) entity.storagePrefix = input.storagePrefix;

    const saved = await this.policyRepo.saveEntity(entity);
    await this.auditLog
      ?.record({
        module: 'backup-ops',
        feature: 'backup_policies',
        action: BACKUP_AUDIT_ACTIONS.POLICY_UPDATED,
        resourceType: 'BACKUP_POLICY',
        resourceId: saved.code,
        afterData: {
          scheduleCron: saved.scheduleCron,
          isEnabled: saved.isEnabled,
          retentionDays: saved.retentionDays,
        },
      })
      .catch(() => undefined);

    this.clearOverviewCache();
    return BackupOpsResponseMapper.toPolicyView(saved);
  }

  /** Lấy danh sách bản sao lưu theo bộ lọc, có phân trang */
  public async listRecords(
    filter: ListBackupRecordsFilter,
  ): Promise<PaginatedResult<BackupRecordView>> {
    const page = await this.recordRepo.listPaginated(filter);
    return {
      ...page,
      data: page.data.map((r) => BackupOpsResponseMapper.toRecordView(r)),
    };
  }

  /** Lấy chi tiết một bản sao lưu; không có thì báo lỗi */
  public async getRecordById(id: number): Promise<BackupRecordView> {
    const record = await this.recordRepo.findByIdSafe(id);
    if (!record) throw new BackupRecordNotFoundException(id);
    return BackupOpsResponseMapper.toRecordView(record);
  }

  /** Thực thi sao lưu Database hoặc Object Storage, mã hóa, upload và đồng bộ trạng thái. */
  public runBackup(input: RunBackupInput): Promise<BackupRecordView> {
    return this.backupRun.runBackup(input, () => this.clearOverviewCache());
  }

  /** Quét các chính sách đến hạn theo Cron và kiểm tra chính sách quá hạn (stale). */
  public async triggerDueScheduledBackups(now: Date = new Date()): Promise<{
    triggeredCount: number;
    staleCount: number;
    results: readonly { policyCode: string; status: string; backupCode?: string; error?: string }[];
  }> {
    if (!this.config.backup.enabled) {
      return { triggeredCount: 0, staleCount: 0, results: [] };
    }

    const policies = await this.policyRepo.listEnabled();
    const results: Array<{
      policyCode: string;
      status: string;
      backupCode?: string;
      error?: string;
    }> = [];
    let triggeredCount = 0;

    for (const policy of policies) {
      // Chính sách chưa chạy lần nào thì tính giờ hẹn từ lúc được tạo
      const since = policy.lastRunAt ?? policy.createdAt;
      if (!isCronDue(policy.scheduleCron, since, now, policy.timezone)) {
        continue;
      }
      try {
        const record = await this.runBackup({
          policyId: Number(policy.id),
          triggerSource: BACKUP_TRIGGER_SOURCE.SCHEDULED,
          actorName: 'scheduler',
        });
        triggeredCount++;
        results.push({ policyCode: policy.code, status: 'SUCCESS', backupCode: record.backupCode });
      } catch (err) {
        results.push({
          policyCode: policy.code,
          status: 'FAILED',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const staleCount = await this.checkStaleBackups(now);
    return { triggeredCount, staleCount, results };
  }

  /** Cảnh báo nếu chính sách đang bật bị quá hạn sao lưu (`staleThresholdHours`). */
  public async checkStaleBackups(now: Date = new Date()): Promise<number> {
    const policies = await this.policyRepo.listEnabled();
    let staleCount = 0;
    for (const p of policies) {
      const ageHours = hoursSinceLastRun(p, now.getTime());
      if (ageHours > p.staleThresholdHours) {
        staleCount++;
        if (p.alertOnFailure) {
          await this.alertService.emitAlert({
            eventName: BACKUP_DOMAIN_EVENTS.STALE,
            alertCode: 'BACKUP_SCHEDULE_STALE',
            title: `Chính sách sao lưu quá hạn: ${p.code}`,
            description: `Chính sách ${p.name} (${p.code}) đã ${Math.round(ageHours)}h chưa có bản sao lưu mới (ngưỡng ${p.staleThresholdHours}h).`,
            severity: 'P2',
            policyCode: p.code,
            targetType: p.targetType,
            metadata: { ageHours: Math.round(ageHours), thresholdHours: p.staleThresholdHours },
          });
        }
      }
    }
    return staleCount;
  }

  /**
   * Dọn các bản backup hết hạn theo `expiresAt` và `maxKeepCount` của từng policy/target.
   * Luôn giữ lại ít nhất 1 bản SUCCESS mới nhất cho mỗi nhóm để không bao giờ xóa trắng điểm khôi phục.
   */
  public async pruneExpiredBackups(now: Date = new Date()): Promise<BackupPruneResult> {
    const [policies, records] = await Promise.all([
      this.policyRepo.listAll(),
      this.recordRepo.listSuccessfulRecords(),
    ]);

    const policyByCode = new Map(policies.map((p) => [p.code, p]));
    const groups = this.groupRecordsByPolicy(records);
    const purgedBackupCodes: string[] = [];
    let skippedLastGoodCount = 0;

    for (const [groupKey, groupRecords] of groups.entries()) {
      const policy = policyByCode.get(groupKey);
      const maxKeep = policy?.maxKeepCount ?? this.config.backup.defaultMaxKeepCount;

      for (let idx = 0; idx < groupRecords.length; idx++) {
        const rec = groupRecords[idx]!;
        if (idx === 0) {
          // Luôn giữ lại bản SUCCESS mới nhất của nhóm
          if (rec.expiresAt && new Date(rec.expiresAt).getTime() <= now.getTime()) {
            skippedLastGoodCount++;
          }
          continue;
        }

        const isExpiredByAge =
          rec.expiresAt !== null && new Date(rec.expiresAt).getTime() <= now.getTime();
        const exceedsMaxCount = idx >= maxKeep;

        if (!isExpiredByAge && !exceedsMaxCount) continue;

        await this.purgeRecord(rec);
        purgedBackupCodes.push(rec.backupCode);
      }
    }

    if (purgedBackupCodes.length > 0) {
      this.clearOverviewCache();
      await this.announcePruned(purgedBackupCodes);
    }

    return {
      scannedCount: records.length,
      purgedCount: purgedBackupCodes.length,
      purgedBackupCodes,
      skippedLastGoodCount,
    };
  }

  /** Gom bản sao lưu theo chính sách; bản không có chính sách thì gom theo loại dữ liệu */
  private groupRecordsByPolicy(records: BackupRecordEntity[]): Map<string, BackupRecordEntity[]> {
    const groups = new Map<string, BackupRecordEntity[]>();
    for (const r of records) {
      const groupKey = r.policyCode ?? `__NO_POLICY_${r.targetType}`;
      const list = groups.get(groupKey) ?? [];
      list.push(r);
      groups.set(groupKey, list);
    }
    return groups;
  }

  /** Xóa file của bản sao lưu khỏi kho rồi đánh dấu đã dọn; xóa file lỗi thì chỉ ghi log */
  private async purgeRecord(rec: BackupRecordEntity): Promise<void> {
    if (rec.storageKey) {
      await this.storage.delete(rec.storageKey).catch((err) => {
        this.logger.warn(
          `Failed deleting expired backup object ${rec.storageKey}: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    }

    rec.status = BACKUP_RECORD_STATUS.PURGED;
    await this.recordRepo.saveEntity(rec);
  }

  /** Phát sự kiện và ghi nhật ký kiểm toán sau khi dọn bản sao lưu cũ */
  private async announcePruned(purgedBackupCodes: string[]): Promise<void> {
    await this.eventBus
      .publish({
        type: BACKUP_DOMAIN_EVENTS.PRUNED,
        dotName: BACKUP_DOMAIN_EVENTS.PRUNED,
        sourceModule: 'backup-ops',
        aggregateType: 'BackupRetention',
        aggregateId: 'retention-prune',
        payload: { purgedCount: purgedBackupCodes.length, purgedBackupCodes },
      })
      .catch(() => undefined);

    await this.auditLog
      ?.record({
        module: 'backup-ops',
        feature: 'backup_retention',
        action: BACKUP_AUDIT_ACTIONS.BACKUP_PRUNED,
        resourceType: 'BACKUP_RETENTION',
        resourceId: 'retention-prune',
        afterData: { purgedCount: purgedBackupCodes.length, purgedBackupCodes },
      })
      .catch(() => undefined);
  }

  /** Xem kho file có hỗ trợ và đang bật giữ nhiều phiên bản hay không */
  public getStorageVersioningStatus(): Promise<StorageVersioningStatusView> {
    return this.storageBackup.getVersioningStatus();
  }

  /** Bật giữ nhiều phiên bản file cho kho lưu trữ và ghi nhật ký kiểm toán */
  public async enableStorageVersioning(actor?: {
    userId?: number | null;
    name?: string | null;
  }): Promise<StorageVersioningStatusView> {
    try {
      const res = await this.storageBackup.enableBucketVersioning();
      await this.auditLog
        ?.record({
          module: 'backup-ops',
          feature: 'storage_versioning',
          action: BACKUP_AUDIT_ACTIONS.STORAGE_VERSIONING_ENABLED,
          resourceType: 'STORAGE_BUCKET',
          resourceId: res.bucket ?? res.driver,
          actorUserId: actor?.userId ?? null,
          actorIdentifier: actor?.name ?? null,
          afterData: res,
        })
        .catch(() => undefined);
      return res;
    } finally {
      this.clearOverviewCache();
    }
  }

  /** Kiểm tra bản sao lưu dùng được không (khôi phục thử hoặc soát nội dung), rồi làm mới số liệu tổng quan */
  public async verifyBackupRecord(
    recordId: number,
    options?: {
      actorUserId?: number | null | undefined;
      actorName?: string | null | undefined;
      reason?: string | undefined;
    },
  ) {
    try {
      return await this.drillService.verifyBackupRecord(recordId, options);
    } finally {
      this.clearOverviewCache();
    }
  }

  /** Chạy khôi phục thử định kỳ cho bản sao lưu database, rồi làm mới số liệu tổng quan */
  public async runScheduledVerifyDrill() {
    try {
      return await this.drillService.runScheduledVerifyDrill();
    } finally {
      this.clearOverviewCache();
    }
  }

  /** Khôi phục dữ liệu thật hoặc chỉ ghi lại lần khôi phục bằng tay, rồi làm mới số liệu tổng quan */
  public async executeOrRecordRestore(
    input: Parameters<BackupRestoreDrillService['executeOrRecordRestore']>[0],
  ) {
    try {
      return await this.drillService.executeOrRecordRestore(input);
    } finally {
      this.clearOverviewCache();
    }
  }

  /** Trả về tài liệu hướng dẫn các bước sao lưu và khôi phục */
  public getRunbook(): BackupRunbookView {
    return buildBackupRunbook();
  }
}
