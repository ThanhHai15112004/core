import type { CoreConfigService } from '@packages/config/index.js';
import type { ConsumerRegistration } from '@packages/messaging/index.js';
import { round } from '@packages/metrics/index.js';
import type { RuntimeHeartbeat } from '@packages/runtime/index.js';
import type { LiveState } from './queue-rows.js';
import type { WorkerInstanceStatus, WorkerRowDto } from '../responses/worker-ops.response.js';

type Thresholds = CoreConfigService['runtime']['thresholds'];

/** Một dòng cho mỗi worker instance đang chạy (mỗi instance tự báo, TTL ngắn = còn sống). */
export function workerRows(
  liveState: LiveState,
  th: Thresholds,
  busyPercent: number,
  now: number,
): WorkerRowDto[] {
  const groups = new Map<string, ConsumerRegistration[]>();
  for (const c of liveState.consumers)
    groups.set(c.instance, [...(groups.get(c.instance) ?? []), c]);
  const perRuntime = connectionsPerRuntime(groups);
  // BullMQ chỉ cho biết số job active theo queue — gán cho instance khi nó là instance duy nhất của queue.
  const queueActive = new Map(
    liveState.queues.available ? liveState.queues.data.map((q) => [q.name, q.counts.active]) : [],
  );
  const instancesOf = instancesPerQueue(groups);
  return [...groups.entries()]
    .map(([instance, regs]) => {
      const rt = regs[0]!.runtime;
      const hb =
        liveState.hb && rt && liveState.hb.id === rt && perRuntime.get(rt) === 1
          ? liveState.hb
          : null;
      const own = [...new Set(regs.map((r) => r.queue))];
      const active = own.every((q) => instancesOf.get(q) === 1 && queueActive.has(q))
        ? own.reduce((s, q) => s + queueActive.get(q)!, 0)
        : null;
      return workerRow(instance, regs, hb, active, th, busyPercent, now);
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Đếm mỗi runtime đang có mấy kết nối */
function connectionsPerRuntime(groups: Map<string, ConsumerRegistration[]>) {
  // `instance` của BullMQ là địa chỉ kết nối (ip:port) — chỉ ghép heartbeat khi runtime có đúng 1 kết nối.
  const perRuntime = new Map<string, number>();
  for (const regs of groups.values()) {
    const rt = regs[0]!.runtime;
    if (rt) perRuntime.set(rt, (perRuntime.get(rt) ?? 0) + 1);
  }
  return perRuntime;
}

/** Đếm mỗi queue đang có mấy worker instance nghe */
function instancesPerQueue(groups: Map<string, ConsumerRegistration[]>) {
  const instancesOf = new Map<string, number>();
  for (const regs of groups.values())
    for (const q of new Set(regs.map((r) => r.queue)))
      instancesOf.set(q, (instancesOf.get(q) ?? 0) + 1);
  return instancesOf;
}

/** Ghép đăng ký consumer và heartbeat thành một dòng worker */
function workerRow(
  instance: string,
  regs: ConsumerRegistration[],
  hb: RuntimeHeartbeat | null,
  active: number | null,
  th: Thresholds,
  busyPercent: number,
  now: number,
): WorkerRowDto {
  const rt = regs[0]!.runtime;
  const cpu = hb?.resources.cpuPercent ?? null;
  const mem = hb?.resources.rssMb ?? null;
  const limit = hb?.resources.memoryLimitMb ?? null;
  const memPct = hb?.resources.memoryPercent ?? null;
  const concurrency = regs.reduce((s, r) => s + r.concurrency, 0);
  const utilization =
    active !== null && concurrency > 0 ? round((active / concurrency) * 100, 1) : null;
  const paused = regs.every((r) => r.paused);
  const startedAt = Math.min(...regs.map((r) => r.startedAt));
  const status: WorkerInstanceStatus = paused
    ? 'paused'
    : (memPct ?? 0) >= th.memoryPercent
      ? 'high_memory'
      : (cpu ?? 0) >= th.cpuPercent
        ? 'high_cpu'
        : (utilization ?? 0) >= busyPercent
          ? 'busy'
          : 'healthy';
  return {
    id: instance,
    runtime: rt,
    host: hb?.process.hostname ?? instance,
    pid: hb?.process.pid ?? null,
    status,
    active,
    concurrency,
    utilizationPercent: utilization,
    cpuPercent: cpu === null ? null : round(cpu, 1),
    memoryMb: mem === null ? null : round(mem, 1),
    memoryLimitMb: limit === null ? null : round(limit, 0),
    uptimeSec: hb?.uptimeSec ?? Math.max(0, Math.round((now - startedAt) / 1000)),
    queues: [...new Set(regs.map((r) => r.queue))].sort(),
    processors: [...new Set(regs.map((r) => r.consumer))].sort(),
  };
}
