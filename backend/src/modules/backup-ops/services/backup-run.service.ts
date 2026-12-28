import { randomUUID } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  BACKUP_HISTORY_SIZE,
  databaseKeys,
  type DbBackupReportRecord,
} from '@packages/database/index.js';
import {
  BACKUP_DOMAIN_EVENTS,
  DomainEventBusService,
  defaultDomainEventBus,
} from '@packages/kernel/index.js';
import { RedisService } from '@packages/redis/index.js';
import { BaseStorageProvider } from '@packages/storage/index.js';
import type { BackupPolicyEntity } from '../entities/backup-policy.entity.js';
import type { BackupRecordEntity } from '../entities/backup-record.entity.js';
import {
  BACKUP_RECORD_STATUS,
  BACKUP_TARGET_TYPE,
  BACKUP_VERIFY_STATUS,
  type BackupTargetType,
  type BackupTriggerSource,
} from '../enum/backup-ops.enum.js';
import {
  BackupInProgressException,
  BackupPolicyNotFoundException,
} from '../exceptions/backup-ops.exceptions.js';
import { computeNextRunAt } from '../helpers/backup-cron.helper.js';
import { encryptBackupPayload } from '../helpers/backup-crypto.helper.js';
import { BackupPolicyRepository } from '../repositories/backup-policy.repository.js';
import { BackupRecordRepository } from '../repositories/backup-record.repository.js';
import { BackupOpsResponseMapper } from '../responses/backup-ops.response.js';
import type { BackupRecordView } from '../types/backup-ops.types.js';
import { BackupAlertService } from './backup-alert.service.js';
import { BackupRestoreDrillService } from './backup-restore-drill.service.js';
import { DatabaseBackupEngineService } from './database-backup-engine.service.js';
import { StorageBackupService } from './storage-backup.service.js';

const LOCK_TTL_SEC = 600;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface RunBackupInput {
  policyId?: number | undefined;
  policyCode?: string | undefined;
  targetType?: BackupTargetType | undefined;
  triggerSource: BackupTriggerSource;
  actorUserId?: number | null | undefined;
  actorName?: string | null | undefined;
  note?: string | undefined;
}

/** Cài đặt của một lượt sao lưu, chốt từ đầu và dùng chung cho mọi bước */
interface BackupPlan {
  readonly input: RunBackupInput;
  readonly policy: BackupPolicyEntity | null;
  readonly targetType: BackupTargetType;
  readonly startedAt: Date;
  readonly dateSlug: string;
  readonly backupCode: string;
  readonly retentionDays: number;
  readonly encrypt: boolean;
  readonly compress: boolean;
  readonly storagePrefix: string;
}

/** Dữ liệu gốc cần sao lưu, chưa nén và chưa mã hóa */
interface BackupSource {
  readonly payload: Buffer;
  readonly engine: string;
  readonly extraMeta: Record<string, unknown>;
}

/** File sao lưu đã cất xong vào kho */
interface StoredBackup {
  readonly packed: ReturnType<typeof encryptBackupPayload>;
  readonly storageKey: string;
  readonly completedAt: Date;
  readonly durationMs: number;
}

/** Chạy một lượt sao lưu từ đầu đến cuối: giữ khóa, lấy dữ liệu, mã hóa, cất vào kho và lưu kết quả */
@Injectable()
export class BackupRunService {
  private readonly logger = new Logger(BackupRunService.name);
  private readonly eventBus: DomainEventBusService;
  private readonly activeLocalLocks = new Set<string>();

  constructor(
    private readonly config: CoreConfigService,
    private readonly storage: BaseStorageProvider,
    private readonly policyRepo: BackupPolicyRepository,
    private readonly recordRepo: BackupRecordRepository,
    private readonly dbEngine: DatabaseBackupEngineService,
    private readonly storageBackup: StorageBackupService,
    private readonly drillService: BackupRestoreDrillService,
    private readonly alertService: BackupAlertService,
    @Optional() private readonly redis?: RedisService,
    @Optional() eventBus?: DomainEventBusService,
  ) {
    this.eventBus = eventBus ?? defaultDomainEventBus;
  }

  /** Thực hiện một lượt sao lưu; `onFinished` được gọi ngay sau khi nhả khóa, kể cả khi sao lưu lỗi */
  public async runBackup(input: RunBackupInput, onFinished: () => void): Promise<BackupRecordView> {
    // Bước 1: chọn chính sách và giữ khóa, mỗi loại dữ liệu chỉ một lượt chạy cùng lúc
    const policy = await this.findPolicy(input);
    const targetType = input.targetType ?? policy?.targetType ?? BACKUP_TARGET_TYPE.DATABASE;
    const lockToken = await this.acquireRunLock(targetType.toLowerCase());
    if (!lockToken) {
      throw new BackupInProgressException(targetType);
    }

    // Từ đây trở đi, lỗi ở bước nào cũng phải nhả khóa
    const plan = this.planBackup(input, policy, targetType);
    let record: BackupRecordEntity | null = null;
    try {
      // Bước 2: lưu bản ghi với trạng thái đang chạy
      record = await this.saveRunningRecord(plan);

      // Bước 3: lấy dữ liệu gốc, rồi nén, mã hóa và cất vào kho
      const source = await this.readSourceData(plan);
      const stored = await this.packAndUpload(plan, source);

      // Bước 4: lưu kết quả thành công và giờ chạy tới của chính sách
      record = await this.saveSuccessRecord(record, source, stored);
      await this.savePolicyResult(policy, stored.completedAt, BACKUP_RECORD_STATUS.SUCCESS);

      // Bước 5: báo cho trang Database và các module khác
      await this.announceSuccess(plan, record, source, stored);

      // Bước 6: khôi phục thử bản vừa tạo nếu chính sách yêu cầu
      record = await this.autoVerify(plan, record);
      return BackupOpsResponseMapper.toRecordView(record);
    } catch (err) {
      if (record) await this.finishFailedRun(plan, record, err);
      throw err;
    } finally {
      await this.releaseRunLock(targetType.toLowerCase(), lockToken);
      onFinished();
    }
  }

  /** Tìm chính sách theo id hoặc mã; không chỉ định thì lấy chính sách đang bật của loại dữ liệu đó */
  private async findPolicy(input: RunBackupInput): Promise<BackupPolicyEntity | null> {
    if (input.policyId) {
      const policy = await this.policyRepo.findByIdSafe(input.policyId);
      if (!policy) throw new BackupPolicyNotFoundException(input.policyId);
      return policy;
    }
    if (input.policyCode) {
      const policy = await this.policyRepo.findByCodeSafe(input.policyCode);
      if (!policy) throw new BackupPolicyNotFoundException(input.policyCode);
      return policy;
    }
    return this.policyRepo.findFirstEnabledByTarget(
      input.targetType || BACKUP_TARGET_TYPE.DATABASE,
    );
  }

  /** Giữ khóa để mỗi loại dữ liệu chỉ có một lượt sao lưu chạy cùng lúc; đang có lượt khác thì trả null */
  private async acquireRunLock(lockName: string): Promise<string | null> {
    const token = randomUUID();
    if (this.redis?.isReady()) {
      const ok = await this.redis.client.set(
        this.redis.key('backup', 'lock', lockName),
        token,
        'EX',
        LOCK_TTL_SEC,
        'NX',
      );
      if (ok !== 'OK') return null;
      return token;
    }
    if (this.activeLocalLocks.has(lockName)) return null;
    this.activeLocalLocks.add(lockName);
    return token;
  }

  /** Nhả khóa sao lưu sau khi chạy xong, chỉ xóa khóa Redis do chính lượt này giữ */
  private async releaseRunLock(lockName: string, token: string): Promise<void> {
    this.activeLocalLocks.delete(lockName);
    if (this.redis?.isReady()) {
      const key = this.redis.key('backup', 'lock', lockName);
      const current = await this.redis.client.get(key).catch(() => null);
      if (current === token) {
        await this.redis.client.del(key).catch(() => undefined);
      }
    }
  }

  /** Chốt mã, thời hạn giữ, cách nén và mã hóa của lượt này theo chính sách hoặc cấu hình chung */
  private planBackup(
    input: RunBackupInput,
    policy: BackupPolicyEntity | null,
    targetType: BackupTargetType,
  ): BackupPlan {
    const startedAt = new Date();
    const dateSlug = startedAt.toISOString().slice(0, 10);
    return {
      input,
      policy,
      targetType,
      startedAt,
      dateSlug,
      backupCode: `BKP-${targetType === BACKUP_TARGET_TYPE.DATABASE ? 'DB' : 'STG'}-${dateSlug.replace(/-/g, '')}-${randomUUID().slice(0, 8).toUpperCase()}`,
      retentionDays: policy?.retentionDays ?? this.config.backup.defaultRetentionDays,
      encrypt: policy ? policy.encryptionEnabled : this.config.backup.encryptionEnabled,
      compress: policy ? policy.compressionEnabled : true,
      storagePrefix: (policy?.storagePrefix || this.config.backup.storagePrefix).replace(
        /^\/+|\/+$/g,
        '',
      ),
    };
  }

  /** Lưu bản ghi sao lưu với trạng thái đang chạy, trước khi lấy dữ liệu */
  private saveRunningRecord(plan: BackupPlan): Promise<BackupRecordEntity> {
    const { input, policy, startedAt, retentionDays } = plan;
    return this.recordRepo.saveEntity({
      backupCode: plan.backupCode,
      policyId: policy ? Number(policy.id) : null,
      policyCode: policy?.code ?? null,
      targetType: plan.targetType,
      triggerSource: input.triggerSource,
      status: BACKUP_RECORD_STATUS.RUNNING,
      engine: null,
      storageDriver: this.storage.driverName,
      storageKey: null,
      encrypted: plan.encrypt,
      encryptionAlgorithm: null,
      compressed: plan.compress,
      originalSizeBytes: null,
      storedSizeBytes: null,
      plaintextSha256: null,
      artifactSha256: null,
      retentionDays,
      expiresAt: new Date(startedAt.getTime() + retentionDays * DAY_MS),
      startedAt,
      completedAt: null,
      durationMs: null,
      verifyStatus: BACKUP_VERIFY_STATUS.PENDING,
      triggeredByUserId: input.actorUserId ?? null,
      triggeredByName: input.actorName ?? input.triggerSource,
      errorMessage: null,
      metadataJson: input.note ? JSON.stringify({ note: input.note }) : null,
    });
  }

  /** Lấy dữ liệu cần sao lưu: bản dump của DB, hoặc toàn bộ file trong kho */
  private async readSourceData(plan: BackupPlan): Promise<BackupSource> {
    const note = plan.input.note ? { note: plan.input.note } : {};
    if (plan.targetType === BACKUP_TARGET_TYPE.DATABASE) {
      const dump = await this.dbEngine.dumpDatabase();
      return {
        payload: dump.payload,
        engine: dump.engine,
        extraMeta: {
          ...note,
          tableCount: dump.tableCount,
          rowCountEstimate: dump.rowCountEstimate,
        },
      };
    }
    const snap = await this.storageBackup.createStorageSnapshot(plan.storagePrefix);
    return {
      payload: snap.payload,
      engine: 'storage-snapshot-v1',
      extraMeta: {
        ...note,
        objectCount: snap.objectCount,
        totalPlainBytes: snap.totalPlainBytes,
        truncated: snap.truncated,
      },
    };
  }

  /** Nén và mã hóa dữ liệu theo cài đặt của lượt chạy, rồi đưa file lên kho lưu trữ */
  private async packAndUpload(plan: BackupPlan, source: BackupSource): Promise<StoredBackup> {
    const packed = encryptBackupPayload(source.payload, this.config.backup.encryptionKey, {
      encrypt: plan.encrypt,
      compress: plan.compress,
    });

    const storageKey = `${plan.storagePrefix}/${plan.targetType.toLowerCase()}/${plan.dateSlug}/${plan.backupCode}.cbkp`;
    await this.storage.upload(storageKey, packed.artifact, 'application/octet-stream');

    const completedAt = new Date();
    const durationMs = Math.max(0, completedAt.getTime() - plan.startedAt.getTime());
    return { packed, storageKey, completedAt, durationMs };
  }

  /** Điền kết quả vào bản ghi đang chạy rồi lưu thành công */
  private saveSuccessRecord(
    record: BackupRecordEntity,
    source: BackupSource,
    stored: StoredBackup,
  ): Promise<BackupRecordEntity> {
    const { packed } = stored;
    record.status = BACKUP_RECORD_STATUS.SUCCESS;
    record.engine = source.engine;
    record.storageKey = stored.storageKey;
    record.encrypted = packed.encrypted;
    record.encryptionAlgorithm = packed.encryptionAlgorithm;
    record.compressed = packed.compressed;
    record.originalSizeBytes = packed.originalSizeBytes;
    record.storedSizeBytes = packed.storedSizeBytes;
    record.plaintextSha256 = packed.plaintextSha256;
    record.artifactSha256 = packed.artifactSha256;
    record.completedAt = stored.completedAt;
    record.durationMs = stored.durationMs;
    record.metadataJson = JSON.stringify(source.extraMeta);
    return this.recordRepo.saveEntity(record);
  }

  /** Ghi vào chính sách kết quả lượt vừa chạy và giờ chạy tới; ghi lỗi thì chỉ ghi log, kết quả sao lưu vẫn giữ */
  private async savePolicyResult(
    policy: BackupPolicyEntity | null,
    completedAt: Date,
    status: typeof BACKUP_RECORD_STATUS.SUCCESS | typeof BACKUP_RECORD_STATUS.FAILED,
  ): Promise<void> {
    if (policy) {
      policy.lastRunAt = completedAt;
      policy.lastStatus = status;
      policy.nextRunAt = computeNextRunAt(policy.scheduleCron, completedAt, policy.timezone);
      await this.policyRepo.saveEntity(policy).catch((policyErr) => {
        this.logger.warn(
          `Could not save the ${status} result to backup policy ${policy.code}: ${policyErr instanceof Error ? policyErr.message : String(policyErr)}`,
        );
      });
    }
  }

  /** Báo sao lưu thành công cho trang Database và phát sự kiện cho các module khác */
  private async announceSuccess(
    plan: BackupPlan,
    record: BackupRecordEntity,
    source: BackupSource,
    stored: StoredBackup,
  ): Promise<void> {
    const { input, policy, targetType } = plan;
    const { packed, storageKey } = stored;
    if (targetType === BACKUP_TARGET_TYPE.DATABASE) {
      await this.syncDatabaseOpsBackupStatus({
        id: record.backupCode,
        at: stored.completedAt.toISOString(),
        status: 'success',
        durationMs: stored.durationMs,
        sizeBytes: packed.storedSizeBytes,
        location: storageKey,
        provider: `${this.storage.driverName}:${source.engine}`,
        retentionDays: plan.retentionDays,
        nextScheduledAt: policy?.nextRunAt ? policy.nextRunAt.toISOString() : null,
        error: null,
        reportedBy: input.actorName ?? 'backup-ops',
      });
    }

    await this.eventBus
      .publish({
        type: BACKUP_DOMAIN_EVENTS.COMPLETED,
        dotName: BACKUP_DOMAIN_EVENTS.COMPLETED,
        sourceModule: 'backup-ops',
        aggregateType: 'BackupRecord',
        aggregateId: record.backupCode,
        payload: {
          backupCode: record.backupCode,
          targetType,
          engine: source.engine,
          storageKey,
          storedSizeBytes: packed.storedSizeBytes,
          encrypted: packed.encrypted,
        },
      })
      .catch(() => undefined);
  }

  /** Khôi phục thử bản DB vừa sao lưu nếu chính sách bật; thử lỗi thì chỉ ghi log, bản sao lưu vẫn giữ */
  private async autoVerify(
    plan: BackupPlan,
    record: BackupRecordEntity,
  ): Promise<BackupRecordEntity> {
    const { input, policy, targetType } = plan;
    if (!policy?.autoVerifyDrill || targetType !== BACKUP_TARGET_TYPE.DATABASE) return record;

    await this.drillService
      .verifyBackupRecord(Number(record.id), {
        actorUserId: input.actorUserId ?? null,
        actorName: input.actorName ?? 'auto-verify-drill',
        reason: `Auto verify drill after ${record.backupCode}`,
      })
      .catch((drillErr) => {
        this.logger.warn(
          `Auto verify drill failed for ${record.backupCode}: ${drillErr instanceof Error ? drillErr.message : String(drillErr)}`,
        );
      });
    const verified = await this.recordRepo.findByIdSafe(Number(record.id)).catch(() => null);
    return verified ?? record;
  }

  /** Sao lưu lỗi: lưu bản ghi và chính sách là FAILED, báo cho trang Database rồi gửi cảnh báo */
  private async finishFailedRun(
    plan: BackupPlan,
    record: BackupRecordEntity,
    err: unknown,
  ): Promise<void> {
    const { input, policy, targetType, backupCode } = plan;
    const completedAt = new Date();
    const durationMs = Math.max(0, completedAt.getTime() - plan.startedAt.getTime());
    const message = err instanceof Error ? err.message : String(err);

    record.status = BACKUP_RECORD_STATUS.FAILED;
    record.completedAt = completedAt;
    record.durationMs = durationMs;
    record.errorMessage = message;
    // Mất kết nối DB thì không lưu được, nhưng vẫn phải gửi cảnh báo ở phía dưới
    await this.recordRepo.saveEntity(record).catch((saveErr) => {
      this.logger.warn(
        `Could not save the FAILED result of backup ${backupCode}: ${saveErr instanceof Error ? saveErr.message : String(saveErr)}`,
      );
    });
    await this.savePolicyResult(policy, completedAt, BACKUP_RECORD_STATUS.FAILED);

    if (targetType === BACKUP_TARGET_TYPE.DATABASE) {
      await this.syncDatabaseOpsBackupStatus({
        id: record.backupCode,
        at: completedAt.toISOString(),
        status: 'failed',
        durationMs,
        sizeBytes: null,
        location: null,
        provider: this.storage.driverName,
        retentionDays: plan.retentionDays,
        nextScheduledAt: policy?.nextRunAt ? policy.nextRunAt.toISOString() : null,
        error: message.slice(0, 480),
        reportedBy: input.actorName ?? 'backup-ops',
      });
    }

    if (!policy || policy.alertOnFailure) {
      await this.alertService.emitAlert({
        eventName: BACKUP_DOMAIN_EVENTS.FAILED,
        alertCode: 'BACKUP_EXECUTION_FAILED',
        title: `Sao lưu ${targetType} thất bại (${backupCode})`,
        description: `Quá trình sao lưu ${targetType} gặp lỗi: ${message}`,
        severity: 'P1',
        backupCode,
        policyCode: policy?.code ?? null,
        targetType,
        metadata: { error: message, durationMs },
      });
    }
  }

  /** Đồng bộ kết quả backup DB gần nhất sang Redis để tab Database Monitor (`database-ops`) giữ tương thích ngược. */
  private async syncDatabaseOpsBackupStatus(record: DbBackupReportRecord): Promise<void> {
    if (!this.redis?.isReady()) return;
    try {
      const keys = databaseKeys(this.redis);
      const json = JSON.stringify(record);
      await this.redis.client
        .multi()
        .set(keys.backupStatus(), json)
        .lpush(keys.backupHistory(), json)
        .ltrim(keys.backupHistory(), 0, BACKUP_HISTORY_SIZE - 1)
        .exec();
    } catch {
      // Best-effort sync with database-ops Redis dashboard
    }
  }
}
