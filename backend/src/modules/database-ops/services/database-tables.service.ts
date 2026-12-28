import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  DatabaseConnectionService,
  DatabaseMonitoringService,
  type DbTable,
} from '@packages/database/index.js';
import { round } from '@packages/metrics/index.js';
import { DatabaseNotFoundException } from '../exceptions/database-ops.exceptions.js';
import { growthPercent } from '../helpers/database-growth.helper.js';
import { mapSection, sectionError } from '../helpers/database-section.helper.js';
import { DAY, startOfDay } from '../helpers/database-time.helper.js';
import type {
  DbStorageDto,
  DbTableDetailDto,
  DbTableRowDto,
  DbTablesDto,
} from '../responses/database-ops.response.js';
import { DatabaseStoreService, type StorageSnapshot } from './database-store.service.js';

const TABLE_NAME = /^[\w$]{1,64}$/;

/** Phần Bảng và Dung lượng của trang Database */
@Injectable()
export class DatabaseTablesService {
  constructor(
    private readonly connection: DatabaseConnectionService,
    private readonly monitoring: DatabaseMonitoringService,
    private readonly store: DatabaseStoreService,
    private readonly config: CoreConfigService,
  ) {}

  /** Lấy danh sách bảng kèm dung lượng, mức tăng trưởng và lượng đọc ghi */
  public async getTables(): Promise<DbTablesDto> {
    const now = Date.now();
    const [tables, storage, io] = await Promise.all([
      this.monitoring.section('tables', (ctx) => this.monitoring.provider.tables(ctx)),
      this.store.storageSnapshots().catch(() => [] as StorageSnapshot[]),
      this.store.tableIo().catch(() => new Map()),
    ]);
    return {
      tables: mapSection(tables, (list) => list.map((t) => this.tableRow(t, storage, io, now))),
    };
  }

  /** Chuyển đổi dữ liệu bảng thành hàng hiển thị trên giao diện */
  private tableRow<T extends DbTable>(
    t: T,
    storage: StorageSnapshot[],
    io: Awaited<ReturnType<DatabaseStoreService['tableIo']>>,
    now: number,
  ): T & Pick<DbTableRowDto, 'growthPercent' | 'readsPerSec' | 'writesPerSec'> {
    const rate = io.get(t.name);
    return {
      ...t,
      growthPercent: growthPercent(t, storage, now),
      readsPerSec: rate ? round(rate.readsPerSec, 2) : null,
      writesPerSec: rate ? round(rate.writesPerSec, 2) : null,
    };
  }

  /** Truy vấn chi tiết thông tin bảng trong cơ sở dữ liệu */
  public async getTableDetail(name: string): Promise<DbTableDetailDto> {
    if (!TABLE_NAME.test(name))
      throw new DatabaseNotFoundException('database.error.tableNotFound', { name });
    const now = Date.now();
    const [detail, storage, io] = await Promise.all([
      this.monitoring.section('tables', (ctx) => this.monitoring.provider.tableDetail(ctx, name)),
      this.store.storageSnapshots().catch(() => [] as StorageSnapshot[]),
      this.store.tableIo().catch(() => new Map()),
    ]);
    if (!detail.available) throw sectionError(detail, this.connection.driver);
    if (!detail.data) throw new DatabaseNotFoundException('database.error.tableNotFound', { name });
    return this.tableRow(detail.data, storage, io, now);
  }

  /** Tính dung lượng DB hiện tại, phần trăm so với giới hạn và mức tăng hôm nay, 30 ngày qua */
  public async getStorage(): Promise<DbStorageDto> {
    const now = Date.now();
    const [storage, snapshots] = await Promise.all([
      this.monitoring.section('storage', (ctx) => this.monitoring.provider.storage(ctx)),
      this.store.storageSnapshots().catch(() => [] as StorageSnapshot[]),
    ]);
    const current = storage.available
      ? storage.data.totalBytes
      : (snapshots[0]?.totalBytes ?? null);
    const limitBytes =
      this.config.database.storageLimitGb > 0
        ? this.config.database.storageLimitGb * 1024 ** 3
        : null;
    const oldestToday = [...snapshots].reverse().find((s) => s.at >= startOfDay(now));
    const monthAgo = snapshots.find((s) => s.at <= now - 29 * DAY);
    return {
      storage,
      limitBytes,
      percent: current !== null && limitBytes ? round((current / limitBytes) * 100, 1) : null,
      growthTodayBytes: current !== null && oldestToday ? current - oldestToday.totalBytes : null,
      growth30dBytes: current !== null && monthAgo ? current - monthAgo.totalBytes : null,
      history: [...snapshots].reverse().map((s) => ({ t: s.at, value: s.totalBytes })),
    };
  }
}
