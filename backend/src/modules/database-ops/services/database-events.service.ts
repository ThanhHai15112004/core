import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import type { DbErrorKind, DbErrorRecord, DbEventRecord } from '@packages/database/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import { DB_RANGES, MINUTE } from '../helpers/database-time.helper.js';
import type {
  DbErrorRecordDto,
  DbErrorsDto,
  DbEventDto,
  DbRange,
} from '../responses/database-ops.response.js';
import { RULE_TAB, type DbRule } from './database-rules.js';
import { DatabaseStoreService } from './database-store.service.js';

const ERROR_LIST_LIMIT = 200;
const ERROR_KINDS: DbErrorKind[] = [
  'query',
  'timeout',
  'connection',
  'deadlock',
  'lock_timeout',
  'cancelled',
];

/** Phần Sự kiện và Lỗi của trang Database; các phần khác cũng lấy lỗi và sự kiện từ đây */
@Injectable()
export class DatabaseEventsService {
  constructor(
    private readonly store: DatabaseStoreService,
    private readonly config: CoreConfigService,
    private readonly i18n: CoreI18nService,
  ) {}

  /** Lấy các sự kiện của DB trong khoảng thời gian chọn */
  public async getEvents(range: DbRange): Promise<DbEventDto[]> {
    const events = await this.eventsSince(Date.now() - DB_RANGES[range] * MINUTE);
    return events.map((e) => this.eventDto(e));
  }

  /** Lấy số lượng lỗi từng loại và danh sách lỗi DB gần đây */
  public async getErrors(range: DbRange): Promise<DbErrorsDto> {
    const now = Date.now();
    const errors = await this.errorsSince(now - DB_RANGES[range] * MINUTE);
    const counts = Object.fromEntries(
      ERROR_KINDS.map((k) => [k, errors.filter((e) => e.kind === k).length]),
    ) as Record<DbErrorKind, number>;
    return {
      counts,
      items: errors.slice(0, ERROR_LIST_LIMIT).map((e) => this.errorDto(e)),
    };
  }

  /** Lấy danh sách các sự kiện ghi nhận từ mốc thời gian chỉ định */
  public async eventsSince(from: number): Promise<DbEventRecord[]> {
    return (await this.store.events().catch(() => [] as DbEventRecord[])).filter(
      (e) => e.at >= from,
    );
  }

  /** Lấy danh sách các lỗi ghi nhận từ mốc thời gian chỉ định */
  public async errorsSince(from: number): Promise<DbErrorRecord[]> {
    return (await this.store.errors().catch(() => [] as DbErrorRecord[])).filter(
      (e) => e.at >= from,
    );
  }

  /** Chuyển đổi dữ liệu sự kiện nội bộ sang đối tượng Event DTO */
  public eventDto(e: DbEventRecord): DbEventDto {
    const rule = typeof e.params['rule'] === 'string' ? e.params['rule'] : null;
    const params = {
      ...e.params,
      ...(rule ? { alert: this.i18n.t(`database.alert.${rule}.title`) } : {}),
      runtime: e.runtime ? this.i18n.t(`runtime.name.${e.runtime}`) : '',
    };
    // Cảnh báo bắt đầu: dùng đúng câu mô tả của rule (có ngưỡng khi rule có ngưỡng).
    const message =
      e.type === 'alert_started' && rule
        ? `${params.alert}: ${this.i18n.t(`database.alert.${rule}.message`, { ...e.params, limit: this.config.database.maxConnections })}`
        : this.i18n.t(`database.event.${e.type}`, params);
    return {
      id: e.id,
      at: new Date(e.at).toISOString(),
      type: e.type,
      severity: e.severity,
      message,
      runtime: e.runtime,
      tab: rule
        ? (RULE_TAB[rule as DbRule] ?? null)
        : e.type === 'deadlock'
          ? 'transactions'
          : e.type.startsWith('migration')
            ? 'migrations'
            : e.type === 'query_cancelled' || e.type === 'session_terminated'
              ? 'connections'
              : null,
    };
  }

  /** Chuyển đổi thông tin lỗi sang đối tượng Error DTO */
  public errorDto(e: DbErrorRecord): DbErrorRecordDto {
    return {
      at: new Date(e.at).toISOString(),
      kind: e.kind,
      code: e.code,
      message: e.message,
      sql: e.sql,
      runtime: e.runtime,
      correlationId: e.correlationId,
    };
  }
}
