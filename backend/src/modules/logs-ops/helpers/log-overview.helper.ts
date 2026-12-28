import { LOG_ENTRY_LEVELS, type LogEntry, type LogIngestState } from '@packages/logging/index.js';
import type {
  ErrorGroupRowDto,
  LogIssueDto,
  LogsOverviewDto,
} from '../responses/logs-ops.response.js';
import { entryTime } from './log-query.helper.js';
import { emptyLevels, isError, pct } from './log-stats.helper.js';

/** Số liệu tổng quan trả về khi không đọc được kho log */
export function unavailableOverview(): LogsOverviewDto {
  return {
    status: 'unavailable',
    lastIngestAt: null,
    kpis: {
      logsPerMin: null,
      errors: null,
      warnings: null,
      fatal: null,
      errorRatePercent: null,
      uniqueErrors: 0,
      dropped: null,
    },
    levels: [],
    sources: [],
    modules: [],
    issues: [{ key: 'logs.issue.unavailable', severity: 'critical', params: {}, target: null }],
    topErrors: [],
    recentAudit: [],
    levelsActive: [],
  };
}

/** Đếm log theo mức, theo nguồn (runtime) và theo module */
export function tallyLogs(entries: LogEntry[]) {
  const counts = emptyLevels();
  const sources = new Map<
    string,
    { total: number; errors: number; warnings: number; instances: Set<string> }
  >();
  const modules = new Map<string, { total: number; errors: number }>();
  for (const e of entries) {
    counts[e.level]++;
    const s = sources.get(e.runtime ?? 'unknown') ?? {
      total: 0,
      errors: 0,
      warnings: 0,
      instances: new Set<string>(),
    };
    s.total++;
    if (isError(e)) s.errors++;
    if (e.level === 'warn') s.warnings++;
    if (e.instance) s.instances.add(e.instance);
    sources.set(e.runtime ?? 'unknown', s);
    if (e.context) {
      const m = modules.get(e.context) ?? { total: 0, errors: 0 };
      m.total++;
      if (isError(e)) m.errors++;
      modules.set(e.context, m);
    }
  }
  return { counts, sources, modules };
}

export type LogTally = ReturnType<typeof tallyLogs>;

/** Tạo hàm tính tần suất mỗi phút trên khung thời gian thực tế có dữ liệu */
export function perMinuteRate(entries: LogEntry[], from: number, now: number) {
  // Cửa sổ thực tế có dữ liệu (stream chỉ giữ N log gần nhất).
  const oldest = entries.length ? entryTime(entries[entries.length - 1]!) : now;
  const minutes = Math.max(1, (now - Math.max(from, oldest)) / 60_000);
  return (n: number) => Math.round((n / minutes) * 10) / 10;
}

/** Mốc ghi log thành công gần nhất của các instance đang sống */
export function lastIngestTime(live: LogIngestState[]): number | null {
  return live.reduce<number | null>((m, s) => Math.max(m ?? 0, s.lastSuccessAt ?? 0) || m, null);
}

/** Danh sách số log theo mức (luôn giữ info / warn / error) */
export function levelRows(counts: LogTally['counts'], total: number): LogsOverviewDto['levels'] {
  return LOG_ENTRY_LEVELS.filter(
    (l) => counts[l] > 0 || l === 'info' || l === 'warn' || l === 'error',
  ).map((l) => ({ level: l, count: counts[l], percent: pct(counts[l], total) }));
}

/** Danh sách nguồn log, nguồn nhiều log nhất đứng đầu */
export function sourceRows(
  sources: LogTally['sources'],
  perMin: (n: number) => number,
): LogsOverviewDto['sources'] {
  return [...sources]
    .sort(([, a], [, b]) => b.total - a.total)
    .map(([runtime, s]) => ({
      runtime,
      perMin: perMin(s.total),
      errors: s.errors,
      warnings: s.warnings,
      instances: s.instances.size,
    }));
}

/** 12 module nhiều lỗi nhất */
export function moduleRows(modules: LogTally['modules']): LogsOverviewDto['modules'] {
  return [...modules]
    .map(([module, m]) => ({ module, total: m.total, errors: m.errors }))
    .sort((a, b) => b.errors - a.errors || b.total - a.total)
    .slice(0, 12);
}

/** Liệt kê các vấn đề cần chú ý: ghi log lỗi, rơi log, tỷ lệ lỗi cao, lỗi mới */
export function overviewIssues(input: {
  failing: LogIngestState[];
  dropped: number;
  rate: number | null;
  errorRateWarnPercent: number;
  groupRows: ErrorGroupRowDto[];
}): LogIssueDto[] {
  const { failing, dropped, rate, errorRateWarnPercent, groupRows } = input;
  const issues: LogIssueDto[] = [];
  if (failing.length)
    issues.push({
      key: 'logs.issue.ingestFailing',
      severity: 'critical',
      params: { runtime: failing.map((s) => s.runtime).join(', ') },
      target: { kind: 'config' },
    });
  if (dropped > 0)
    issues.push({
      key: 'logs.issue.dropped',
      severity: 'warning',
      params: { count: dropped },
      target: { kind: 'config' },
    });
  if (rate !== null && rate >= errorRateWarnPercent)
    issues.push({
      key: 'logs.issue.errorRate',
      severity: 'warning',
      params: { percent: rate },
      target: { kind: 'explorer', query: { level: 'error,fatal' } },
    });
  for (const g of groupRows.filter((r) => r.isNew).slice(0, 3))
    issues.push({
      key: 'logs.issue.newError',
      severity: 'warning',
      params: { label: g.template, count: g.count },
      target: { kind: 'error', fingerprint: g.fingerprint },
    });
  return issues;
}
