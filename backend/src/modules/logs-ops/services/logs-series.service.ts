import { Injectable } from '@nestjs/common';
import { LogsStoreService } from './logs-store.service.js';
import { LOGS_RANGES } from '../helpers/log-options.js';
import { entryTime } from '../helpers/log-query.helper.js';
import { entriesBetween } from '../helpers/log-stats.helper.js';
import type { LogsRange, LogsSeriesDto } from '../responses/logs-ops.response.js';

/** Độ rộng bucket biểu đồ theo khoảng thời gian (giây). */
const BUCKET_SEC: Record<LogsRange, number> = {
  '15m': 30,
  '1h': 60,
  '6h': 300,
  '24h': 900,
  '7d': 3600,
};

/** Biểu đồ số log theo thời gian. */
@Injectable()
export class LogsSeriesService {
  constructor(private readonly store: LogsStoreService) {}

  /** Lấy chuỗi dữ liệu chuỗi thời gian (time series) theo dải thời gian */
  public async getSeries(range: LogsRange, now: number): Promise<LogsSeriesDto> {
    const bucketSec = BUCKET_SEC[range];
    const step = bucketSec * 1000;
    const from = now - LOGS_RANGES[range] * 60_000;
    const start = Math.floor(from / step) * step;
    const n = Math.ceil((now - start) / step);
    const points = Array.from({ length: n }, (_, i) => ({
      t: new Date(start + i * step).toISOString(),
      debug: 0,
      info: 0,
      warn: 0,
      error: 0,
      fatal: 0,
    }));
    if (this.store.isAvailable()) {
      const snap = await this.store.logs();
      for (const e of entriesBetween(snap, from)) {
        const p = points[Math.min(n - 1, Math.floor((entryTime(e) - start) / step))];
        if (!p) continue;
        if (e.level === 'verbose' || e.level === 'debug') p.debug++;
        else p[e.level]++;
      }
    }
    return { bucketSec, points, spike: null };
  }
}
