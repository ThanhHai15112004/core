import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import type { DbBackupReportRecord, DbBackupRunStatus } from '@packages/database/index.js';
import { DatabaseNotConnectedException } from '../exceptions/database-ops.exceptions.js';
import { MINUTE } from '../helpers/database-time.helper.js';
import type { DbBackupSummaryDto } from '../responses/database-ops.response.js';
import { DatabaseStoreService } from './database-store.service.js';

export interface BackupReportInput {
  status: DbBackupRunStatus;
  at?: string | undefined;
  durationMs?: number | null | undefined;
  sizeBytes?: number | null | undefined;
  location?: string | null | undefined;
  provider?: string | null | undefined;
  retentionDays?: number | null | undefined;
  nextScheduledAt?: string | null | undefined;
  error?: string | null | undefined;
  reportedBy?: string | null | undefined;
}

/** Phần Sao lưu của trang Database: tình trạng bản sao lưu gần nhất do cron / script báo về */
@Injectable()
export class DatabaseBackupStatusService {
  constructor(
    private readonly store: DatabaseStoreService,
    private readonly config: CoreConfigService,
  ) {}

  /** Đọc trạng thái backup database gần nhất và lịch sử các lần chạy đã báo cáo. */
  public async getBackupStatus(): Promise<DbBackupSummaryDto> {
    const maxAgeHours = this.config.database.backupMaxAgeHours ?? 26;
    if (!this.store.isAvailable()) {
      return {
        status: 'unknown',
        stale: false,
        maxAgeHours,
        source: 'unconfigured',
        latest: null,
        history: [],
      };
    }
    const [latest, history] = await Promise.all([
      this.store.getBackupStatus().catch(() => null),
      this.store.getBackupHistory().catch(() => [] as DbBackupReportRecord[]),
    ]);
    if (!latest) {
      return {
        status: 'unknown',
        stale: false,
        maxAgeHours,
        source: 'unconfigured',
        latest: null,
        history,
      };
    }
    const atMs = Date.parse(latest.at);
    const stale = !Number.isNaN(atMs) && Date.now() - atMs > maxAgeHours * 60 * MINUTE;
    const status =
      latest.status === 'failed'
        ? 'critical'
        : stale
          ? 'warning'
          : latest.status === 'unknown'
            ? 'unknown'
            : 'healthy';
    return {
      status,
      stale,
      maxAgeHours,
      source: 'reported',
      latest,
      history,
    };
  }

  /** Ghi nhận báo cáo kết quả backup mới từ cron / script vận hành. */
  public async saveReport(input: BackupReportInput): Promise<void> {
    if (!this.store.isAvailable()) {
      throw new DatabaseNotConnectedException('Redis store unavailable');
    }
    const record: DbBackupReportRecord = {
      id: `bkp-${randomUUID()}`,
      at: input.at ?? new Date().toISOString(),
      status: input.status,
      durationMs: input.durationMs ?? null,
      sizeBytes: input.sizeBytes ?? null,
      location: input.location ?? null,
      provider: input.provider ?? null,
      retentionDays: input.retentionDays ?? null,
      nextScheduledAt: input.nextScheduledAt ?? null,
      error: input.error ?? null,
      reportedBy: input.reportedBy ?? null,
    };
    await this.store.saveBackupReport(record);
  }
}
