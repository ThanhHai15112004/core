import { Injectable } from '@nestjs/common';
import { TransactionManager } from '@packages/database/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import { ALERT_EVENT_STATUS } from '../enum/metrics-ops.enum.js';
import { AlertEventNotFoundException } from '../exceptions/metrics-ops.exceptions.js';
import {
  AlertEventRepository,
  type ListAlertEventsFilter,
} from '../repositories/alert-event.repository.js';
import { MetricsOpsResponseMapper } from '../responses/metrics-ops.response.js';
import type { AlertEventView } from '../types/metrics-ops.types.js';

@Injectable()
export class AlertEventsService {
  constructor(
    private readonly eventRepo: AlertEventRepository,
    private readonly txManager: TransactionManager,
  ) {}

  /** Lấy danh sách cảnh báo đã phát sinh theo bộ lọc, có phân trang */
  public async listPaginated(
    filter: ListAlertEventsFilter,
  ): Promise<PaginatedResult<AlertEventView>> {
    const page = await this.eventRepo.listPaginated(filter);
    return {
      ...page,
      data: page.data.map((item) => MetricsOpsResponseMapper.toEventView(item)),
    };
  }

  /** Lấy các cảnh báo chưa xử lý xong, mới nhất trước */
  public async listOpenViews(): Promise<AlertEventView[]> {
    const open = await this.eventRepo.listOpenEvents();
    return open.map((item) => MetricsOpsResponseMapper.toEventView(item));
  }

  /** Đếm số cảnh báo chưa xử lý xong, chia theo mức nghiêm trọng, cảnh báo và thông tin */
  public async countActiveBySeverity(): Promise<{
    total: number;
    critical: number;
    warning: number;
    info: number;
  }> {
    return this.eventRepo.countActiveBySeverity();
  }

  /** Ghi nhận đã có người tiếp nhận cảnh báo; cảnh báo đã xử lý xong thì giữ nguyên */
  public async acknowledge(
    id: number,
    input?: { note?: string | undefined; actorUserId?: number | undefined },
  ): Promise<AlertEventView> {
    const entity = await this.eventRepo.findByIdSafe(id);
    if (!entity) throw new AlertEventNotFoundException(id);
    if (entity.status === ALERT_EVENT_STATUS.RESOLVED) {
      return MetricsOpsResponseMapper.toEventView(entity);
    }

    entity.status = ALERT_EVENT_STATUS.ACKNOWLEDGED;
    entity.acknowledgedAt = new Date();
    entity.acknowledgedBy = input?.actorUserId ?? null;
    if (input?.note?.trim()) {
      entity.acknowledgeNote = input.note.trim();
    }

    const saved = await this.txManager.runInTransaction(() => this.eventRepo.saveEntity(entity));
    return MetricsOpsResponseMapper.toEventView(saved);
  }

  /** Đánh dấu cảnh báo đã xử lý xong; đã xong từ trước thì giữ nguyên, không tìm thấy thì báo lỗi */
  public async resolve(
    id: number,
    input?: { note?: string | undefined; actorUserId?: number | undefined },
  ): Promise<AlertEventView> {
    const entity = await this.eventRepo.findByIdSafe(id);
    if (!entity) throw new AlertEventNotFoundException(id);
    if (entity.status === ALERT_EVENT_STATUS.RESOLVED) {
      return MetricsOpsResponseMapper.toEventView(entity);
    }

    entity.status = ALERT_EVENT_STATUS.RESOLVED;
    entity.resolvedAt = new Date();
    entity.resolvedBy = input?.actorUserId ?? null;
    if (input?.note?.trim() && !entity.acknowledgeNote) {
      entity.acknowledgeNote = input.note.trim();
    }

    const saved = await this.txManager.runInTransaction(() => this.eventRepo.saveEntity(entity));
    return MetricsOpsResponseMapper.toEventView(saved);
  }
}
