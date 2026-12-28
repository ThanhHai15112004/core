import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import type { LogEntry } from '@packages/logging/index.js';
import { LogsStoreService } from './logs-store.service.js';
import { LogsSeriesService } from './logs-series.service.js';
import { logRow } from './log-rows.js';
import { LOGS_RANGES } from '../helpers/log-options.js';
import { entryTime } from '../helpers/log-query.helper.js';
import { assertLogsAvailable, countBy, entriesBetween } from '../helpers/log-stats.helper.js';
import { buildErrorGroups, dependencyOf } from '../helpers/log-error-groups.helper.js';
import { LogNotFoundException } from '../exceptions/logs-ops.exceptions.js';
import type {
  ErrorGroupDetailDto,
  ErrorGroupsDto,
  LogsRange,
  LogsSeriesDto,
} from '../responses/logs-ops.response.js';

/** Màn nhóm lỗi: danh sách và chi tiết một nhóm. */
@Injectable()
export class LogsErrorsService {
  constructor(
    private readonly config: CoreConfigService,
    private readonly store: LogsStoreService,
    private readonly series: LogsSeriesService,
  ) {}

  /** Danh sách nhóm lỗi trong khoảng thời gian, lọc theo từ khoá */
  public async getErrors(range: LogsRange, q: string | null, now: number): Promise<ErrorGroupsDto> {
    if (!this.store.isAvailable()) return { items: [], otherCount: 0 };
    const from = now - LOGS_RANGES[range] * 60_000;
    const snap = await this.store.logs();
    const text = q?.toLowerCase().trim() ?? '';
    const groups = buildErrorGroups(entriesBetween(snap, from), from, now, this.config.logs.rules);
    const items = groups.filter(
      (g) =>
        !text ||
        `${g.errorType ?? ''} ${g.template} ${g.module ?? ''} ${g.fingerprint}`
          .toLowerCase()
          .includes(text),
    );
    return { items, otherCount: 0 };
  }

  /** Lấy thông tin chi tiết về một nhóm lỗi cụ thể */
  public async getErrorGroup(
    fingerprint: string,
    range: LogsRange,
    now: number,
  ): Promise<ErrorGroupDetailDto> {
    assertLogsAvailable(this.store);
    const from = now - LOGS_RANGES[range] * 60_000;
    const snap = await this.store.logs();
    const list = entriesBetween(snap, from).filter((e) => e.fingerprint === fingerprint);
    const row = buildErrorGroups(list, from, now, this.config.logs.rules)[0];
    if (!row) throw new LogNotFoundException('ERROR_GROUP_NOT_FOUND', { fingerprint });
    const series = await this.series.getSeries(range, now);
    const minutes = LOGS_RANGES[range];
    return {
      ...row,
      series: this.countPerBucket(list, series, from),
      baselinePerMin: Math.round((list.length / minutes) * 100) / 100,
      currentPerMin: null,
      affected: {
        runtimes: countBy(list.map((e) => e.runtime)),
        jobTypes: countBy(list.map((e) => e.jobType)),
        routes: countBy(list.map((e) => e.route)),
      },
      samples: list.slice(0, 20).map(logRow),
      nearestStart: null,
      dependency: list[0] ? dependencyOf(list[0]) : null,
    };
  }

  /** Đếm lỗi của nhóm theo đúng các ô thời gian của biểu đồ chung */
  private countPerBucket(list: LogEntry[], series: LogsSeriesDto, from: number) {
    const step = series.bucketSec * 1000;
    const start = Date.parse(series.points[0]?.t ?? new Date(from).toISOString());
    const buckets = series.points.map((p) => ({ t: p.t, count: 0 }));
    for (const e of list) {
      const b = buckets[Math.min(buckets.length - 1, Math.floor((entryTime(e) - start) / step))];
      if (b) b.count++;
    }
    return buckets;
  }
}
