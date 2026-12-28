import { Injectable } from '@nestjs/common';
import {
  MessagingMonitoringService,
  type ConsumerRegistration,
  type MessageFilter,
} from '@packages/messaging/index.js';
import { MessagingLiveService } from './messaging-live.service.js';
import { sectionError } from '../helpers/messaging-action-errors.js';
import { MessagingNotFoundException } from '../exceptions/messaging-ops.exceptions.js';
import type {
  LifecycleEntryDto,
  MessageDetailDto,
  MessagingMessagesDto,
} from '../responses/messaging-ops.response.js';

/** Màn hình Messages: tìm message và xem vòng đời. */
@Injectable()
export class MessagingMessagesService {
  constructor(
    private readonly monitoring: MessagingMonitoringService,
    private readonly liveService: MessagingLiveService,
  ) {}

  /** Danh sách message theo bộ lọc */
  public async getMessages(filter: MessageFilter, perState: number): Promise<MessagingMessagesDto> {
    const page = await this.monitoring.section('browse', () =>
      this.monitoring.listMessages(filter, perState),
    );
    return {
      messages: page.available
        ? { available: true, data: page.data.messages.map((m) => this.liveService.messageRow(m)) }
        : page,
      examined: page.available ? page.data.examined : 0,
      truncated: page.available ? page.data.truncated : false,
    };
  }

  /** Lấy thông tin chi tiết một tin nhắn trong hàng đợi */
  public async getMessageDetail(id: string, queue: string | null): Promise<MessageDetailDto> {
    const [res, consumers] = await Promise.all([
      this.monitoring.section('browse', () => this.monitoring.message(id, queue)),
      this.monitoring.consumers().catch(() => [] as ConsumerRegistration[]),
    ]);
    if (!res.available) throw sectionError(res);
    if (!res.data) throw new MessagingNotFoundException('messaging.error.messageNotFound', { id });
    const d = res.data;
    const regs = consumers.filter((c) => c.queue === d.queue);
    const lifecycle: LifecycleEntryDto[] = [
      {
        at: new Date(d.publishedAt).toISOString(),
        type: 'published',
        runtime: d.producer,
        consumer: null,
        attempt: null,
        ms: null,
        error: null,
        delayMs: null,
      },
      ...d.lifecycle.map((e) => ({ ...e, at: new Date(e.at).toISOString() })),
    ];
    const { payload: _payload, lifecycle: _l, ...summary } = d;
    return {
      ...this.liveService.messageRow(summary),
      lifecycle,
      stacktrace: d.stacktrace,
      backoff: d.backoff,
      malformed: d.malformed,
      consumers: [...new Set(regs.map((c) => c.consumer))],
      idempotent: regs.length
        ? regs.some((c) => c.idempotent === false)
          ? false
          : regs.every((c) => c.idempotent === true)
            ? true
            : null
        : null,
      settings: this.liveService.settings(),
    };
  }
}
