import type { Tone } from '@core/theme';
import type { LogLevel } from '@core/ui/blocks';
import type { MonitoringPageId } from '../../constants/navigation';
import type {
  AuditDomain,
  AuditListParams,
  ErrorGroupRowDto,
  LogDependencyKind,
  LogEntryLevel,
  LogRowDto,
  LogSearchParams,
  LogWindowKey,
  LogsOverviewDto,
  RecordedSpanStatus,
  SpanCategory,
  TraceDto,
  TraceSpanDto,
} from '../../types/logs-ops.types';

export interface LogsStreamFilters {
  q: string;
  levels: LogEntryLevel[];
  runtime: string;
  module: string;
  window: LogWindowKey | '';
  status: string;
  endpoint: string;
  errorType: string;
  instance: string;
  action: string;
  fingerprint: string;
  correlationId: string;
  requestId: string;
  traceId: string;
  jobId: string;
  executionId: string;
  userId: string;
  slowOnly: boolean;
}

export const EMPTY_LOGS_FILTERS: LogsStreamFilters = {
  q: '',
  levels: [],
  runtime: '',
  module: '',
  window: '',
  status: '',
  endpoint: '',
  errorType: '',
  instance: '',
  action: '',
  fingerprint: '',
  correlationId: '',
  requestId: '',
  traceId: '',
  jobId: '',
  executionId: '',
  userId: '',
  slowOnly: false,
};

const VALID_LEVELS: readonly LogEntryLevel[] = [
  'verbose',
  'debug',
  'info',
  'warn',
  'error',
  'fatal',
];
const VALID_WINDOWS: readonly LogWindowKey[] = ['5m', '15m', '1h', '6h', '24h', '7d'];
const VALID_DOMAINS: readonly AuditDomain[] = [
  'cache',
  'storage',
  'queue',
  'messaging',
  'scheduler',
  'jobs',
  'database',
  'runtime',
  'logs',
];

export function logsOverviewStatusTone(status: LogsOverviewDto['status']): Tone {
  switch (status) {
    case 'streaming':
      return 'ok';
    case 'idle':
      return 'info';
    case 'degraded':
      return 'warn';
    case 'unavailable':
      return 'crit';
  }
}

export function toUiLogLevel(level: string): LogLevel {
  const norm = level.trim().toLowerCase();
  switch (norm) {
    case 'fatal':
      return 'fatal';
    case 'error':
    case 'err':
      return 'error';
    case 'warn':
    case 'warning':
      return 'warn';
    case 'debug':
      return 'debug';
    case 'verbose':
    case 'trace':
      return 'verbose';
    default:
      return 'info';
  }
}

export function errorTrendTone(trend: ErrorGroupRowDto['trend'], spiking: boolean): Tone {
  if (spiking) return 'crit';
  switch (trend) {
    case 'new':
      return 'info';
    case 'up':
      return 'warn';
    case 'down':
      return 'ok';
    case 'flat':
      return 'unknown';
  }
}

export function traceStatusTone(status: TraceDto['status']): Tone {
  switch (status) {
    case 'ok':
      return 'ok';
    case 'failed':
      return 'crit';
    case 'running':
      return 'info';
    case 'unknown':
      return 'unknown';
  }
}

export function spanCategoryTone(cat: SpanCategory): Tone {
  switch (cat) {
    case 'api':
      return 'info';
    case 'db':
      return 'warn';
    case 'http':
      return 'ok';
    case 'job':
      return 'info';
    case 'usecase':
    case 'internal':
      return 'unknown';
  }
}

export function spanStatusTone(status: RecordedSpanStatus): Tone {
  switch (status) {
    case 'error':
      return 'crit';
    case 'ok':
      return 'ok';
    case 'unset':
      return 'info';
  }
}

export function auditDomainTone(domain: AuditDomain): Tone {
  switch (domain) {
    case 'database':
    case 'cache':
    case 'storage':
      return 'warn';
    case 'queue':
    case 'messaging':
    case 'scheduler':
    case 'jobs':
      return 'info';
    case 'runtime':
    case 'logs':
      return 'ok';
  }
}

export function dependencyToPageId(dep: LogDependencyKind | null): MonitoringPageId | null {
  switch (dep) {
    case 'database':
      return 'database';
    case 'cache':
      return 'cache';
    case 'storage':
      return 'storage';
    case 'messaging':
      return 'messaging';
    case 'http':
      return 'resilience';
    default:
      return null;
  }
}

export function formatLogClockMs(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const frac = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${frac}`;
}

export function remainingMinutesUntil(
  untilIso: string | null,
  nowMs = Date.now(),
): number | null {
  if (!untilIso) return null;
  const untilMs = Date.parse(untilIso);
  if (!Number.isFinite(untilMs)) return null;
  const diff = untilMs - nowMs;
  if (diff <= 0) return 0;
  return Math.max(1, Math.ceil(diff / 60_000));
}

export function parseLogsUrlFilters(search: URLSearchParams): Partial<LogsStreamFilters> {
  const out: Partial<LogsStreamFilters> = {};

  const q = search.get('q')?.trim() || search.get('search')?.trim();
  if (q) out.q = q;

  const levelRaw = search.get('level')?.trim();
  if (levelRaw) {
    const valid = levelRaw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s): s is LogEntryLevel => (VALID_LEVELS as readonly string[]).includes(s));
    if (valid.length > 0) out.levels = valid;
  }

  const runtime = search.get('runtime')?.trim();
  if (runtime) out.runtime = runtime;

  const moduleName = search.get('module')?.trim();
  if (moduleName) out.module = moduleName;

  const win = search.get('window')?.trim();
  if (win && (VALID_WINDOWS as readonly string[]).includes(win)) {
    out.window = win as LogWindowKey;
  }

  const status = search.get('status')?.trim();
  if (status) out.status = status;

  const endpoint = search.get('endpoint')?.trim();
  if (endpoint) out.endpoint = endpoint;

  const errorType = search.get('errorType')?.trim();
  if (errorType) out.errorType = errorType;

  const instance = search.get('instance')?.trim();
  if (instance) out.instance = instance;

  const action = search.get('action')?.trim();
  if (action) out.action = action;

  const fingerprint = search.get('fingerprint')?.trim();
  if (fingerprint) out.fingerprint = fingerprint;

  const correlationId = search.get('correlationId')?.trim();
  if (correlationId) out.correlationId = correlationId;

  const requestId = search.get('requestId')?.trim();
  if (requestId) out.requestId = requestId;

  const traceId = search.get('traceId')?.trim();
  if (traceId) out.traceId = traceId;

  const jobId = search.get('jobId')?.trim();
  if (jobId) out.jobId = jobId;

  const executionId = search.get('executionId')?.trim();
  if (executionId) out.executionId = executionId;

  const userId = search.get('userId')?.trim();
  if (userId) out.userId = userId;

  const slowRaw = search.get('slowOnly')?.trim().toLowerCase();
  if (slowRaw === 'true' || slowRaw === '1') out.slowOnly = true;

  return out;
}

export function countAdvancedLogFilters(f: LogsStreamFilters): number {
  let count = 0;
  if (f.status.trim()) count++;
  if (f.endpoint.trim()) count++;
  if (f.errorType.trim()) count++;
  if (f.instance.trim()) count++;
  if (f.action.trim()) count++;
  if (f.fingerprint.trim()) count++;
  if (f.correlationId.trim()) count++;
  if (f.requestId.trim()) count++;
  if (f.traceId.trim()) count++;
  if (f.jobId.trim()) count++;
  if (f.executionId.trim()) count++;
  if (f.userId.trim()) count++;
  if (f.slowOnly) count++;
  return count;
}

export function hasAnyLogFilter(f: LogsStreamFilters): boolean {
  return Boolean(
    f.q.trim() ||
      f.levels.length > 0 ||
      f.runtime ||
      f.module ||
      f.window ||
      countAdvancedLogFilters(f) > 0,
  );
}

export function toLogSearchParams(f: LogsStreamFilters, limit = 100): LogSearchParams {
  return {
    q: f.q.trim() || null,
    level: f.levels.length > 0 ? f.levels.join(',') : null,
    runtime: f.runtime || null,
    module: f.module || null,
    window: f.window || null,
    status: f.status.trim() || null,
    endpoint: f.endpoint.trim() || null,
    errorType: f.errorType.trim() || null,
    instance: f.instance.trim() || null,
    action: f.action.trim() || null,
    fingerprint: f.fingerprint.trim() || null,
    correlationId: f.correlationId.trim() || null,
    requestId: f.requestId.trim() || null,
    traceId: f.traceId.trim() || null,
    jobId: f.jobId.trim() || null,
    executionId: f.executionId.trim() || null,
    userId: f.userId.trim() || null,
    slowOnly: f.slowOnly || undefined,
    limit,
  };
}

export function parseTraceUrlId(search: URLSearchParams): string {
  const candidates = ['id', 'traceId', 'correlationId', 'requestId', 'jobId', 'q'];
  for (const key of candidates) {
    const val = search.get(key)?.trim();
    if (val) return val;
  }
  return '';
}

export function parseAuditUrlFilters(search: URLSearchParams): {
  domain: AuditDomain | '';
  result: 'success' | 'failed' | '';
  window: LogWindowKey | '';
  q: string;
} {
  const domRaw = search.get('domain')?.trim() ?? '';
  const domain = (VALID_DOMAINS as readonly string[]).includes(domRaw)
    ? (domRaw as AuditDomain)
    : '';
  const resRaw = search.get('result')?.trim() ?? '';
  const result = resRaw === 'success' || resRaw === 'failed' ? resRaw : '';
  const winRaw = search.get('window')?.trim() ?? '';
  const window = (VALID_WINDOWS as readonly string[]).includes(winRaw)
    ? (winRaw as LogWindowKey)
    : '';
  const q = search.get('q')?.trim() ?? '';
  return { domain, result, window, q };
}

export function toAuditApiParams(f: {
  domain: AuditDomain | '';
  result: 'success' | 'failed' | '';
  window: LogWindowKey | '';
  q: string;
}): AuditListParams {
  return {
    domain: f.domain || null,
    result: f.result || null,
    window: f.window || null,
    q: f.q.trim() || null,
    limit: 50,
  };
}

/** Gộp log live tail mới (mới nhất trước), loại trùng theo id và giới hạn kích thước buffer UI. */
export function mergeLiveTailRows(
  incoming: readonly LogRowDto[],
  existing: readonly LogRowDto[],
  maxRows = 500,
): LogRowDto[] {
  if (incoming.length === 0) return [...existing];
  const seen = new Set<string>();
  const merged: LogRowDto[] = [];
  for (const item of incoming) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  for (const item of existing) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged.slice(0, maxRows);
}

export interface SpanWaterfallRow {
  span: TraceSpanDto;
  depth: number;
  offsetPct: number;
  widthPct: number;
}

/** Dựng cây Span Waterfall theo quan hệ cha-con và tính tỷ lệ offset / width trên trục thời gian tổng. */
export function buildSpanWaterfall(spans: readonly TraceSpanDto[]): {
  totalMs: number;
  minStartMs: number;
  rows: SpanWaterfallRow[];
} {
  if (spans.length === 0) {
    return { totalMs: 0, minStartMs: 0, rows: [] };
  }

  let minStartMs = spans[0]!.startTimeMs;
  let maxEndMs = spans[0]!.endTimeMs;
  for (const s of spans) {
    if (s.startTimeMs < minStartMs) minStartMs = s.startTimeMs;
    if (s.endTimeMs > maxEndMs) maxEndMs = s.endTimeMs;
  }
  const totalMs = Math.max(1, maxEndMs - minStartMs);

  const byId = new Set(spans.map((s) => s.spanId));
  const children = new Map<string | null, TraceSpanDto[]>();

  for (const s of spans) {
    const parentKey = s.parentSpanId && byId.has(s.parentSpanId) ? s.parentSpanId : null;
    const list = children.get(parentKey) ?? [];
    list.push(s);
    children.set(parentKey, list);
  }

  for (const list of children.values()) {
    list.sort((a, b) => a.startTimeMs - b.startTimeMs || a.endTimeMs - b.endTimeMs);
  }

  const rows: SpanWaterfallRow[] = [];
  const visited = new Set<string>();

  const walk = (parentKey: string | null, depth: number) => {
    const list = children.get(parentKey) ?? [];
    for (const span of list) {
      if (visited.has(span.spanId)) continue;
      visited.add(span.spanId);
      const offsetPct = Math.max(
        0,
        Math.min(100, ((span.startTimeMs - minStartMs) / totalMs) * 100),
      );
      const rawWidth = (Math.max(0, span.endTimeMs - span.startTimeMs) / totalMs) * 100;
      const widthPct = Math.max(1.5, Math.min(100 - offsetPct, rawWidth));
      rows.push({ span, depth, offsetPct, widthPct });
      walk(span.spanId, depth + 1);
    }
  };

  walk(null, 0);

  // An toàn cho vòng lặp bất thường (orphan cycles)
  for (const span of spans) {
    if (!visited.has(span.spanId)) {
      const offsetPct = Math.max(
        0,
        Math.min(100, ((span.startTimeMs - minStartMs) / totalMs) * 100),
      );
      const rawWidth = (Math.max(0, span.endTimeMs - span.startTimeMs) / totalMs) * 100;
      const widthPct = Math.max(1.5, Math.min(100 - offsetPct, rawWidth));
      rows.push({ span, depth: 0, offsetPct, widthPct });
    }
  }

  return { totalMs, minStartMs, rows };
}
