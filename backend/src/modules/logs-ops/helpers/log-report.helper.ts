import type { LogEntry } from '@packages/logging/index.js';
import type { LogSnapshot } from '../services/logs-store.service.js';
import type { LogsReportTotalsDto } from '../responses/logs-ops.response.js';
import { buildErrorGroups, type ErrorGroupRules } from './log-error-groups.helper.js';
import { entryTime } from './log-query.helper.js';
import { countBy, entriesBetween, isError } from './log-stats.helper.js';

/** Tổng hợp số log, số lỗi, đỉnh mỗi phút, lỗi hay gặp nhất của một khoảng thời gian */
export function reportTotals(
  snap: LogSnapshot | null,
  from: number,
  to: number,
  rules: ErrorGroupRules,
): LogsReportTotalsDto {
  const list = snap ? entriesBetween(snap, from, to) : [];
  const groups = buildErrorGroups(list, from, to, rules);
  const errorsBy = countBy(list.filter(isError).map((e) => e.runtime));
  const top = groups[0];
  return {
    logs: snap ? list.length : null,
    errors: snap ? list.filter(isError).length : null,
    warnings: snap ? list.filter((e) => e.level === 'warn').length : null,
    fatal: snap ? list.filter((e) => e.level === 'fatal').length : null,
    uniqueErrors: groups.length,
    peakPerMin: snap ? peakPerMinute(list) : null,
    topError: top ? { fingerprint: top.fingerprint, label: top.template, count: top.count } : null,
    topErrorSource: errorsBy[0] ? { runtime: errorsBy[0].name, count: errorsBy[0].count } : null,
  };
}

/** Số log nhiều nhất trong một phút */
function peakPerMinute(list: LogEntry[]): number {
  const perMinute = new Map<number, number>();
  for (const e of list) {
    const m = Math.floor(entryTime(e) / 60_000);
    perMinute.set(m, (perMinute.get(m) ?? 0) + 1);
  }
  return Math.max(0, ...perMinute.values());
}
