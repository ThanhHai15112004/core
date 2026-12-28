import type {
  ConsumerRegistration,
  MessageSummary,
  MessagingErrorRecord,
  QueueSnapshot,
} from '@packages/messaging/index.js';
import { waitingOf } from '../services/messaging-monitor.service.js';
import { iso, secondsSince } from './messaging-time.js';
import type {
  MessageRowDto,
  MessagingErrorDto,
  QueueRowDto,
  SectionDto,
} from '../responses/messaging-ops.response.js';

export interface LiveState {
  queues: SectionDto<QueueSnapshot[]>;
  consumers: ConsumerRegistration[];
}

/** Chuyển đổi danh sách hàng đợi thành các dòng hiển thị bảng */
export function queueRows(liveState: LiveState, now: number): SectionDto<QueueRowDto[]> {
  if (!liveState.queues.available) return liveState.queues;
  return {
    available: true,
    data: liveState.queues.data.map((q) => ({
      name: q.name,
      waiting: waitingOf(q),
      active: q.counts.active,
      delayed: q.counts.delayed,
      failed: q.counts.failed,
      paused: q.paused,
      workers: q.workers?.length ?? null,
      consumers: [
        ...new Set(liveState.consumers.filter((c) => c.queue === q.name).map((c) => c.consumer)),
      ],
      oldestWaitingSec: secondsSince(q.oldestWaitingAt, now),
    })),
  };
}

/** Chuyển đổi thông tin tin nhắn thành dòng hiển thị bảng */
export function messageRow(m: MessageSummary, largeBytes: number): MessageRowDto {
  return {
    ...m,
    publishedAt: new Date(m.publishedAt).toISOString(),
    processedAt: iso(m.processedAt),
    finishedAt: iso(m.finishedAt),
    nextAttemptAt: iso(m.nextAttemptAt),
    large: m.size >= largeBytes,
  };
}

/** Chuyển đổi thông tin lỗi sang đối tượng Error DTO */
export function errorDto(e: MessagingErrorRecord): MessagingErrorDto {
  return { ...e, at: new Date(e.at).toISOString() };
}
