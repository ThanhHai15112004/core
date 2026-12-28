import type { JobSummary, QueueOperationRecord } from '@packages/queue/index.js';
import { iso } from '../services/worker-utils.js';
import type { JobRowDto, WorkerOperationDto } from '../responses/worker-ops.response.js';

/** Chuyển đổi thông tin job thành dòng hiển thị bảng */
export function jobRow(j: JobSummary, now: number): JobRowDto {
  return {
    id: j.id,
    queue: j.queue,
    name: j.name,
    state: j.state,
    attempts: j.attempts,
    maxAttempts: j.maxAttempts,
    createdAt: new Date(j.createdAt).toISOString(),
    processedAt: iso(j.processedAt),
    finishedAt: iso(j.finishedAt),
    runAt: iso(j.runAt),
    durationMs: j.durationMs,
    runningMs:
      j.state === 'active' && j.processedAt !== null ? Math.max(0, now - j.processedAt) : null,
    error: j.error,
    worker: j.processedBy,
    delayReason: j.delayReason,
  };
}

/** Chuyển đổi thông tin thao tác sang đối tượng Operation DTO */
export function operationDto(o: QueueOperationRecord): WorkerOperationDto {
  return { ...o, at: new Date(o.at).toISOString() };
}
