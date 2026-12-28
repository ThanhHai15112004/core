import type { LogEntry } from '@packages/logging/index.js';
import { logRow } from '../services/log-rows.js';
import type { LogDetailDto, LogLinksDto, SlowRequestsDto } from '../responses/logs-ops.response.js';
import { dependencyOf } from './log-error-groups.helper.js';
import { isError } from './log-stats.helper.js';

/** Log của request chậm → một dòng trong danh sách request chậm */
export function slowRequestRow(e: LogEntry): SlowRequestsDto['items'][number] {
  const meta = e.metadata;
  return {
    id: e.id ?? '',
    at: e.t,
    method: typeof meta?.method === 'string' ? meta.method : null,
    route: e.route ?? (typeof meta?.path === 'string' ? meta.path : null),
    status: typeof meta?.status === 'number' ? meta.status : null,
    durationMs: typeof e.durationMs === 'number' ? e.durationMs : null,
    requestId: e.requestId ?? null,
    traceId: e.traceId ?? null,
    correlationId: e.correlationId ?? null,
    runtime: e.runtime ?? null,
  };
}

/** 10 log ngay sau và ngay trước log đang xem, trong cùng instance */
export function neighbourLogs(
  sameInstance: LogEntry[],
  id: string,
): Pick<LogDetailDto, 'after' | 'before'> {
  const idx = sameInstance.findIndex((e) => e.id === id);
  return {
    // Danh sách mới nhất trước: sau (mới hơn) nằm phía trước chỉ số.
    after: idx > 0 ? sameInstance.slice(Math.max(0, idx - 10), idx).map(logRow) : [],
    before: idx >= 0 ? sameInstance.slice(idx + 1, idx + 11).map(logRow) : [],
  };
}

/** Nhóm lỗi mà log này thuộc về: số lần và lần đầu thấy */
export function errorGroupOf(entry: LogEntry, entries: LogEntry[]): LogDetailDto['group'] {
  const group = entry.fingerprint ? entries.filter((e) => e.fingerprint === entry.fingerprint) : [];
  return entry.fingerprint && group.length
    ? {
        fingerprint: entry.fingerprint,
        count: group.length,
        firstSeen: group[group.length - 1]!.t,
      }
    : null;
}

/** Tạo các liên kết điều hướng liên quan tới log */
export function logLinks(e: LogEntry): LogLinksDto {
  const meta = e.metadata ?? {};
  const status = typeof meta.status === 'number' ? meta.status : null;
  const [method, route] = (e.route ?? '').split(' ');
  return {
    request: e.requestId
      ? { id: e.requestId, method: method || null, route: route || null, status }
      : null,
    job: e.jobId
      ? {
          id: e.jobId,
          queue: typeof meta.queue === 'string' ? meta.queue : null,
          type: e.jobType ?? null,
        }
      : null,
    execution: e.executionId
      ? { id: e.executionId, taskId: typeof meta.taskId === 'string' ? meta.taskId : null }
      : null,
    message: e.messageId ? { id: e.messageId } : null,
    correlationId: e.correlationId ?? null,
    traceId: e.traceId ?? null,
    dependency: isError(e) ? dependencyOf(e) : null,
  };
}
