import { messageTemplate, type LogEntry } from '@packages/logging/index.js';
import type { ErrorGroupRowDto, LogLinksDto } from '../responses/logs-ops.response.js';
import { entryTime } from './log-query.helper.js';
import { countBy, iso } from './log-stats.helper.js';

const SPARK_POINTS = 24;

/** Ngưỡng lấy từ cấu hình logs.rules dùng để đánh dấu lỗi mới / lỗi tăng vọt. */
export interface ErrorGroupRules {
  newErrorMin: number;
  spikeFactor: number;
  spikeMinPerMin: number;
}

/** Khung thời gian đang xem, dùng chung cho mọi nhóm lỗi. */
interface GroupWindow {
  from: number;
  span: number;
  newSince: number;
}

/** Thành phần hạ tầng liên quan tới lỗi (theo loại lỗi / message) — để mở đúng màn. */
export function dependencyOf(e: LogEntry): LogLinksDto['dependency'] {
  const hay = `${e.errorType ?? ''} ${e.context ?? ''} ${e.message}`.toLowerCase();
  if (/sql|database|typeorm|knex|prisma|mysql|postgres/.test(hay)) return 'database';
  if (/cache/.test(hay)) return 'cache';
  if (/storage|s3|minio|bucket/.test(hay)) return 'storage';
  if (/queue|bullmq|messag|broker/.test(hay)) return 'messaging';
  if (/fetch|http|axios|econnrefused|etimedout/.test(hay)) return 'http';
  return null;
}

/** Gom log lỗi cùng fingerprint thành từng nhóm, nhóm nhiều lỗi nhất đứng đầu */
export function buildErrorGroups(
  entries: LogEntry[],
  from: number,
  now: number,
  rules: ErrorGroupRules,
): ErrorGroupRowDto[] {
  const byFp = new Map<string, LogEntry[]>();
  for (const e of entries) {
    if (!e.fingerprint) continue;
    const list = byFp.get(e.fingerprint) ?? [];
    list.push(e);
    byFp.set(e.fingerprint, list);
  }
  const window: GroupWindow = {
    from,
    span: Math.max(1, now - from),
    newSince: now - rules.newErrorMin * 60_000,
  };
  return [...byFp]
    .map(([fingerprint, list]) => errorGroupRow(fingerprint, list, window, rules))
    .sort((a, b) => b.count - a.count);
}

/** Tóm tắt một nhóm lỗi: số lần, lần đầu / cuối, xu hướng, nơi xảy ra */
function errorGroupRow(
  fingerprint: string,
  list: LogEntry[],
  window: GroupWindow,
  rules: ErrorGroupRules,
): ErrorGroupRowDto {
  const sample = list[0]!;
  const first = entryTime(list[list.length - 1]!);
  const last = entryTime(sample);
  return {
    fingerprint,
    errorType: sample.errorType ?? null,
    template: messageTemplate(sample.message),
    module: sample.context ?? null,
    frame: null,
    count: list.length,
    total: list.length,
    firstSeen: iso(first),
    lastSeen: iso(last),
    ...errorTrend(list, window, first >= window.newSince, rules),
    runtimes: countBy(list.map((e) => e.runtime)).map((c) => c.name),
    jobTypes: countBy(list.map((e) => e.jobType)).map((c) => c.name),
    routes: countBy(list.map((e) => e.route)).map((c) => c.name),
    spark: sparkline(list, window),
  };
}

/** So nửa sau với nửa đầu khung giờ để biết lỗi đang tăng, giảm hay tăng vọt */
function errorTrend(
  list: LogEntry[],
  window: GroupWindow,
  isNew: boolean,
  rules: ErrorGroupRules,
): Pick<ErrorGroupRowDto, 'trend' | 'changePercent' | 'isNew' | 'spiking'> {
  const mid = window.from + window.span / 2;
  const halfMin = window.span / 2 / 60_000;
  const late = list.filter((e) => entryTime(e) >= mid).length;
  const early = list.length - late;
  const changePercent = early > 0 ? Math.round(((late - early) / early) * 100) : null;
  const trend: ErrorGroupRowDto['trend'] = isNew
    ? 'new'
    : late > early
      ? 'up'
      : late < early
        ? 'down'
        : 'flat';
  return {
    trend,
    changePercent,
    isNew,
    // Nửa sau gấp `spikeFactor` lần nửa đầu và đủ `spikeMinPerMin` lỗi/phút.
    spiking:
      early > 0 && late >= rules.spikeFactor * early && late / halfMin >= rules.spikeMinPerMin,
  };
}

/** Đếm số lỗi theo từng ô thời gian để vẽ biểu đồ nhỏ */
function sparkline(list: LogEntry[], window: GroupWindow): number[] {
  const spark = new Array<number>(SPARK_POINTS).fill(0);
  for (const e of list) {
    const i = Math.min(
      SPARK_POINTS - 1,
      Math.floor(((entryTime(e) - window.from) / window.span) * SPARK_POINTS),
    );
    if (i >= 0) spark[i]! += 1;
  }
  return spark;
}
