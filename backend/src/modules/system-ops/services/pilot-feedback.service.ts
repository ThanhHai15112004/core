import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  NotFoundAppException,
  type PilotFeedbackCategory,
  type PilotFeedbackSeverity,
  type PilotFeedbackStatus,
} from '@packages/kernel/index.js';
import type { CorePilotFeedbackEntity } from '../entities/core-pilot-feedback.entity.js';
import { CorePilotFeedbackRepository } from '../repositories/core-pilot-feedback.repository.js';

export interface SubmitPilotFeedbackInput {
  readonly projectCode: string;
  readonly moduleName?: string | null | undefined;
  readonly severity?: PilotFeedbackSeverity | undefined;
  readonly category?: PilotFeedbackCategory | undefined;
  readonly reporter: string;
  readonly title: string;
  readonly description?: string | null | undefined;
}

export interface UpdatePilotFeedbackInput {
  readonly status: PilotFeedbackStatus;
  readonly resolutionNote?: string | null | undefined;
  readonly resolvedBy?: string | null | undefined;
}

export interface PilotFeedbackItemDto {
  readonly id: number;
  readonly feedbackCode: string;
  readonly projectCode: string;
  readonly moduleName: string | null;
  readonly severity: PilotFeedbackSeverity;
  readonly category: PilotFeedbackCategory;
  readonly status: PilotFeedbackStatus;
  readonly reporter: string;
  readonly title: string;
  readonly description: string | null;
  readonly resolutionNote: string | null;
  readonly resolvedBy: string | null;
  readonly resolvedAt: string | null;
  readonly createdAt: string;
}

export interface PilotFeedbackSummaryDto {
  readonly total: number;
  readonly openCount: number;
  readonly inProgressCount: number;
  readonly resolvedCount: number;
  readonly wontFixCount: number;
  readonly openBlockerCount: number;
  readonly openMajorCount: number;
  readonly items: readonly PilotFeedbackItemDto[];
}

const SEVERITY_RANK: Record<PilotFeedbackSeverity, number> = {
  blocker: 4,
  major: 3,
  minor: 2,
  enhancement: 1,
};

@Injectable()
export class PilotFeedbackService {
  private readonly fallbackMemoryStore: PilotFeedbackItemDto[] = [];
  private memorySeq = 0;
  private mutationVersion = 0;

  constructor(private readonly repository: CorePilotFeedbackRepository) {}

  /** Trả về số lần góp ý đã thay đổi, để nơi khác biết cache của mình đã cũ */
  public getVersion(): number {
    return this.mutationVersion;
  }

  /** Nhận góp ý dùng thử mới ở trạng thái OPEN; không lưu được database thì giữ tạm trong RAM */
  public async submitFeedback(input: SubmitPilotFeedbackInput): Promise<PilotFeedbackItemDto> {
    const feedbackCode = `PFB-${randomUUID().slice(0, 8).toUpperCase()}`;
    const severity: PilotFeedbackSeverity = input.severity ?? 'minor';
    const category: PilotFeedbackCategory = input.category ?? 'ux';
    const now = new Date();

    const saved = await this.repository.saveSafe({
      feedbackCode,
      projectCode: input.projectCode.trim(),
      moduleName: input.moduleName?.trim() || null,
      severity,
      category,
      status: 'OPEN',
      reporter: input.reporter.trim(),
      title: input.title.trim(),
      description: input.description?.trim() || null,
      resolutionNote: null,
      resolvedBy: null,
      resolvedAt: null,
    });

    if (saved) {
      this.mutationVersion += 1;
      return this.toDto(saved);
    }

    const dto: PilotFeedbackItemDto = {
      id: ++this.memorySeq,
      feedbackCode,
      projectCode: input.projectCode.trim(),
      moduleName: input.moduleName?.trim() || null,
      severity,
      category,
      status: 'OPEN',
      reporter: input.reporter.trim(),
      title: input.title.trim(),
      description: input.description?.trim() || null,
      resolutionNote: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: now.toISOString(),
    };
    this.fallbackMemoryStore.unshift(dto);
    this.mutationVersion += 1;
    return dto;
  }

  /** Đổi trạng thái góp ý dùng thử, ghi người và giờ xử lý khi đóng; không tìm thấy thì báo lỗi */
  public async updateStatus(
    ref: string | number,
    input: UpdatePilotFeedbackInput,
  ): Promise<PilotFeedbackItemDto> {
    const isResolved = input.status === 'RESOLVED' || input.status === 'WONT_FIX';
    const now = new Date();
    const existing = await this.repository.findByCodeOrIdSafe(ref);

    if (existing) {
      existing.status = input.status;
      if (input.resolutionNote !== undefined) {
        existing.resolutionNote = input.resolutionNote?.trim() || null;
      }
      if (isResolved) {
        existing.resolvedBy = input.resolvedBy?.trim() || 'operator';
        existing.resolvedAt = now;
      }
      const saved = await this.repository.saveSafe(existing);
      this.mutationVersion += 1;
      return this.toDto(saved ?? existing);
    }

    const memIndex = this.fallbackMemoryStore.findIndex(
      (item) => String(item.id) === String(ref) || item.feedbackCode === String(ref).trim(),
    );
    if (memIndex >= 0) {
      const current = this.fallbackMemoryStore[memIndex]!;
      const updated: PilotFeedbackItemDto = {
        ...current,
        status: input.status,
        resolutionNote:
          input.resolutionNote !== undefined
            ? input.resolutionNote?.trim() || null
            : current.resolutionNote,
        resolvedBy: isResolved ? input.resolvedBy?.trim() || 'operator' : current.resolvedBy,
        resolvedAt: isResolved ? now.toISOString() : current.resolvedAt,
      };
      this.fallbackMemoryStore[memIndex] = updated;
      this.mutationVersion += 1;
      return updated;
    }

    throw new NotFoundAppException('ops.versioning.feedbackNotFound', { ref: String(ref) });
  }

  /** Lấy góp ý dùng thử theo bộ lọc, nặng nhất trước, kèm số lượng theo từng trạng thái */
  public async listFeedbacks(
    filters: {
      readonly projectCode?: string | undefined;
      readonly moduleName?: string | undefined;
      readonly severity?: PilotFeedbackSeverity | undefined;
      readonly status?: PilotFeedbackStatus | undefined;
    } = {},
  ): Promise<PilotFeedbackSummaryDto> {
    const dbRows = await this.repository.listAllSafe();
    const rawItems: PilotFeedbackItemDto[] =
      dbRows.length > 0 ? dbRows.map((row) => this.toDto(row)) : [...this.fallbackMemoryStore];

    const items = rawItems
      .filter((item) => (!filters.projectCode ? true : item.projectCode === filters.projectCode))
      .filter((item) => (!filters.moduleName ? true : item.moduleName === filters.moduleName))
      .filter((item) => (!filters.severity ? true : item.severity === filters.severity))
      .filter((item) => (!filters.status ? true : item.status === filters.status))
      .sort(
        (a, b) =>
          SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
          b.createdAt.localeCompare(a.createdAt),
      );

    const isOpen = (s: PilotFeedbackStatus) => s === 'OPEN' || s === 'IN_PROGRESS';

    return {
      total: items.length,
      openCount: items.filter((i) => i.status === 'OPEN').length,
      inProgressCount: items.filter((i) => i.status === 'IN_PROGRESS').length,
      resolvedCount: items.filter((i) => i.status === 'RESOLVED').length,
      wontFixCount: items.filter((i) => i.status === 'WONT_FIX').length,
      openBlockerCount: items.filter((i) => isOpen(i.status) && i.severity === 'blocker').length,
      openMajorCount: items.filter((i) => isOpen(i.status) && i.severity === 'major').length,
      items,
    };
  }

  /** Đổi dòng góp ý dùng thử trong database sang dạng trả về cho API */
  private toDto(row: CorePilotFeedbackEntity): PilotFeedbackItemDto {
    return {
      id: row.id,
      feedbackCode: row.feedbackCode,
      projectCode: row.projectCode,
      moduleName: row.moduleName ?? null,
      severity: row.severity,
      category: row.category,
      status: row.status,
      reporter: row.reporter,
      title: row.title,
      description: row.description ?? null,
      resolutionNote: row.resolutionNote ?? null,
      resolvedBy: row.resolvedBy ?? null,
      resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
      createdAt:
        row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    };
  }
}
