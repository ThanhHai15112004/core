import type { LogEntry } from '@packages/logging/index.js';
import type { ResolvedIdKind } from '../responses/logs-ops.response.js';
import { LOG_ID_FIELDS } from './log-query.helper.js';

/** Loại ID, queue (job), correlation/trace ID của chuỗi xử lý chứa ID đó (trace mở rộng theo correlation/traceId). */
export function resolveLogId(
  id: string,
  entries: LogEntry[],
): {
  kinds: ResolvedIdKind[];
  queue: string | null;
  correlationId: string | null;
  traceId: string | null;
} {
  const kinds = new Set<ResolvedIdKind>();
  let queue: string | null = null;
  let correlationId: string | null = null;
  let traceId: string | null = null;
  for (const e of entries) {
    if (e.id === id) kinds.add('log');
    if (e.requestId === id) kinds.add('request');
    if (e.executionId === id) kinds.add('execution');
    if (e.correlationId === id) kinds.add('correlation');
    if (e.traceId === id) kinds.add('trace');
    if (e.jobId === id) {
      kinds.add('job');
      if (!queue && typeof e.metadata?.queue === 'string') queue = e.metadata.queue;
    }
    if (!correlationId && LOG_ID_FIELDS.some((k) => e[k] === id))
      correlationId = e.correlationId ?? null;
    if (!traceId && LOG_ID_FIELDS.some((k) => e[k] === id)) traceId = e.traceId ?? null;
  }
  return { kinds: [...kinds], queue, correlationId, traceId };
}
