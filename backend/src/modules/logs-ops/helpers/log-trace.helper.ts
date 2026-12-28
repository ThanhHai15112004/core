import type { LogEntry } from '@packages/logging/index.js';
import type {
  ResolvedIdKind,
  TraceDto,
  TraceEventDto,
  TraceNodeDto,
  TraceSpanDto,
} from '../responses/logs-ops.response.js';
import { LOG_ID_FIELDS, entryTime } from './log-query.helper.js';
import { isError } from './log-stats.helper.js';

const TRACE_MAX_EVENTS = 500;

/** Lấy mọi log thuộc cùng chuỗi xử lý với ID, cũ nhất trước */
export function relatedEntries(
  id: string,
  entries: LogEntry[],
  corr: string | null,
  trace: string | null,
): LogEntry[] {
  return entries
    .filter(
      (e) =>
        e.id === id ||
        LOG_ID_FIELDS.some((k) => e[k] === id) ||
        (corr !== null && e.correlationId === corr) ||
        (trace !== null && e.traceId === trace),
    )
    .reverse();
}

/** Log → một sự kiện trên dòng thời gian của trace */
function traceEvent(e: LogEntry): TraceEventDto {
  return {
    at: e.t,
    component: e.runtime ?? 'unknown',
    level: isError(e) ? 'error' : e.level === 'warn' ? 'warn' : 'info',
    label: e.message,
    detail: e.route ?? e.jobType ?? null,
    module: e.context ?? null,
    logId: e.id ?? null,
    link: e.requestId
      ? { kind: 'request', id: e.requestId }
      : e.jobId
        ? {
            kind: 'job',
            id: e.jobId,
            queue: typeof e.metadata?.queue === 'string' ? e.metadata.queue : null,
          }
        : e.executionId
          ? { kind: 'execution', id: e.executionId }
          : null,
  };
}

/** Gom sự kiện theo dịch vụ để vẽ đường đi */
function traceFlow(events: TraceEventDto[]): TraceNodeDto[] {
  const flow = new Map<string, TraceNodeDto>();
  for (const ev of events) {
    const n = flow.get(ev.component);
    if (n) {
      n.events++;
      if (ev.level === 'error') n.status = 'error';
    } else
      flow.set(ev.component, {
        component: ev.component,
        label: ev.component,
        status: ev.level === 'error' ? 'error' : 'ok',
        events: 1,
        firstAt: ev.at,
        link: ev.link,
      });
  }
  return [...flow.values()];
}

/** Đếm số log, lỗi, job, request của chuỗi xử lý */
function traceCounts(related: LogEntry[]): TraceDto['counts'] {
  return {
    logs: related.length,
    errors: related.filter(isError).length,
    jobs: new Set(related.map((e) => e.jobId).filter(Boolean)).size,
    requests: new Set(related.map((e) => e.requestId).filter(Boolean)).size,
  };
}

/** Tổng thời gian: lấy số lớn hơn giữa khoảng cách log và khoảng cách span */
function traceDuration(related: LogEntry[], spans: TraceSpanDto[]): number {
  const first = related[0]!;
  const last = related[related.length - 1]!;
  const spanMinStart = spans[0]?.startTimeMs;
  const spanMaxEnd = spans.reduce((acc, s) => Math.max(acc, s.endTimeMs), 0);
  const spanDuration =
    spanMinStart !== undefined && spanMaxEnd >= spanMinStart ? spanMaxEnd - spanMinStart : null;
  const logDuration = entryTime(last) - entryTime(first);
  return Math.max(logDuration, spanDuration ?? 0);
}

/** Dựng trace từ log (kèm span nếu có) */
export function traceFromLogs(input: {
  id: string;
  related: LogEntry[];
  spans: TraceSpanDto[];
  kinds: ResolvedIdKind[] | undefined;
  correlationId: string | null;
  traceId: string | null;
}): TraceDto {
  const { id, related, spans, kinds, correlationId, traceId } = input;
  const events = related.slice(0, TRACE_MAX_EVENTS).map(traceEvent);
  const flow = traceFlow(events);
  // `events` cùng thứ tự với `related` → chỉ số của sự kiện lỗi đầu tiên cũng là chỉ số log gốc.
  const failureAt = events.findIndex((ev) => ev.level === 'error');
  const failure = events[failureAt] ?? null;

  return {
    id,
    resolvedFrom: kinds ?? ['trace'],
    correlationId,
    traceId: traceId ?? spans[0]?.traceId ?? null,
    durationMs: traceDuration(related, spans),
    status: failure || spans.some((s) => s.status === 'error') ? 'failed' : 'ok',
    services: [...new Set([...flow.map((n) => n.component), ...spans.map((s) => s.runtime)])],
    counts: traceCounts(related),
    root: events[0] ? { label: events[0].label, at: events[0].at } : null,
    failurePoint: failure
      ? {
          component: failure.component,
          label: failure.label,
          errorType: related[failureAt]!.errorType ?? null,
          logId: failure.logId,
        }
      : null,
    flow,
    events,
    spans,
    truncated: related.length > TRACE_MAX_EVENTS,
  };
}

/** Dựng trace chỉ từ span khi không còn log nào */
export function traceFromSpans(id: string, spans: TraceSpanDto[]): TraceDto {
  const rootSpan = spans.find((s) => !s.parentSpanId) ?? spans[0]!;
  const minStart = spans[0]!.startTimeMs;
  const maxEnd = spans.reduce((acc, s) => Math.max(acc, s.endTimeMs), rootSpan.endTimeMs);
  const failedSpan = spans.find((s) => s.status === 'error') ?? null;

  return {
    id,
    resolvedFrom: ['trace'],
    correlationId: null,
    traceId: rootSpan.traceId,
    durationMs: Math.max(rootSpan.durationMs, maxEnd - minStart),
    status: failedSpan ? 'failed' : 'ok',
    services: [...new Set(spans.map((s) => s.runtime))],
    counts: {
      logs: 0,
      errors: spans.filter((s) => s.status === 'error').length,
      jobs: spans.filter((s) => s.category === 'job').length,
      requests: spans.filter((s) => s.category === 'api').length,
    },
    root: { label: rootSpan.name, at: new Date(rootSpan.startTimeMs).toISOString() },
    failurePoint: failedSpan
      ? {
          component: failedSpan.runtime,
          label: failedSpan.name,
          errorType: failedSpan.statusMessage ?? null,
          logId: null,
        }
      : null,
    flow: [],
    events: [],
    spans,
    truncated: false,
  };
}
