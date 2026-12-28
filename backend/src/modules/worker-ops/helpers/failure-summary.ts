import type { JobCounts } from '../services/worker-metrics.service.js';
import { MINUTE, reasonOf } from '../services/worker-utils.js';
import type { FailureReasonDto, FailuresDto, JobRowDto } from '../responses/worker-ops.response.js';

/** Gộp các job lỗi theo nguyên nhân, nhiều nhất đứng đầu */
export function failureReasons(sample: JobRowDto[]): FailureReasonDto[] {
  const reasons = new Map<string, FailureReasonDto>();
  for (const j of sample) {
    const reason = reasonOf(j.error);
    const at = j.finishedAt ?? j.processedAt ?? j.createdAt;
    const cur = reasons.get(reason);
    if (!cur) {
      reasons.set(reason, { reason, count: 1, queues: [j.queue], lastAt: at, sampleJobId: j.id });
      continue;
    }
    cur.count++;
    if (!cur.queues.includes(j.queue)) cur.queues.push(j.queue);
    if (!cur.lastAt || Date.parse(at) > Date.parse(cur.lastAt)) {
      cur.lastAt = at;
      cur.sampleJobId = j.id;
    }
  }
  return [...reasons.values()].sort((a, b) => b.count - a.count);
}

/** Tỷ lệ lỗi gần đây tăng vọt so với trước đó thì trả thông tin, không thì null */
export function failureSpike(
  recent: JobCounts,
  baseline: JobCounts,
  r: { minOps: number; failureRatePercent: number },
  windowMs: number,
): FailuresDto['spike'] {
  const recentOps = recent.completed + recent.failed;
  return recentOps >= r.minOps &&
    (recent.failureRatePercent ?? 0) >= r.failureRatePercent &&
    (baseline.failureRatePercent === null ||
      recent.failureRatePercent! >= baseline.failureRatePercent * 2)
    ? {
        recentRatePercent: recent.failureRatePercent!,
        baselineRatePercent: baseline.failureRatePercent,
        sinceMin: windowMs / MINUTE,
      }
    : null;
}
