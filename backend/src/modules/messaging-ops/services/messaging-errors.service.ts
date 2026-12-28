import { Injectable } from '@nestjs/common';
import { MessagingMonitoringService, type MessagingErrorKind } from '@packages/messaging/index.js';
import { ERROR_LIST_LIMIT, MessagingLiveService } from './messaging-live.service.js';
import { MessagingMetricsService } from './messaging-metrics.service.js';
import { errorDto } from '../helpers/message-rows.js';
import { MESSAGING_RANGES } from '../helpers/messaging-ranges.js';
import { MINUTE } from '../helpers/messaging-time.js';
import type { MessagingErrorsDto, MessagingRange } from '../responses/messaging-ops.response.js';

const ERROR_KINDS: MessagingErrorKind[] = [
  'processing',
  'timeout',
  'deserialize',
  'connection',
  'stalled',
];

/** Màn hình Errors: đếm lỗi theo loại và theo giai đoạn. */
@Injectable()
export class MessagingErrorsService {
  constructor(
    private readonly monitoring: MessagingMonitoringService,
    private readonly metrics: MessagingMetricsService,
    private readonly liveService: MessagingLiveService,
  ) {}

  /** Lỗi trong khoảng thời gian đang chọn */
  public async getErrors(range: MessagingRange): Promise<MessagingErrorsDto> {
    const now = Date.now();
    const from = now - MESSAGING_RANGES[range] * MINUTE;
    const [items, win] = await Promise.all([
      this.monitoring.section('deadLetter', () => this.monitoring.failures(ERROR_LIST_LIMIT)),
      this.liveService.rangeWindow(range, now),
    ]);
    const recent = items.available ? items.data.filter((e) => e.at >= from) : null;
    const d = this.metrics.delivery(win);
    return {
      counts: recent
        ? (Object.fromEntries(
            ERROR_KINDS.map((k) => [k, recent.filter((e) => e.kind === k).length]),
          ) as Record<MessagingErrorKind, number>)
        : null,
      byStage: { publish: d?.publishFailures ?? null, consume: d?.failed ?? null },
      items: recent
        ? { available: true, data: recent.slice(0, ERROR_LIST_LIMIT).map((e) => errorDto(e)) }
        : (items as Extract<typeof items, { available: false }>),
    };
  }
}
