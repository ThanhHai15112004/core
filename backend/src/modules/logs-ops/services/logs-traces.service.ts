import { Injectable, Optional } from '@nestjs/common';
import { TracingService } from '@packages/tracing/index.js';
import { LogsStoreService } from './logs-store.service.js';
import { resolveLogId } from '../helpers/log-resolve.helper.js';
import { relatedEntries, traceFromLogs, traceFromSpans } from '../helpers/log-trace.helper.js';
import {
  LogNotFoundException,
  LogsUnavailableException,
} from '../exceptions/logs-ops.exceptions.js';
import type { RecentTraceSummaryDto, TraceDto } from '../responses/logs-ops.response.js';

/** Màn trace: đường đi của một yêu cầu theo ID. */
@Injectable()
export class LogsTracesService {
  constructor(
    private readonly store: LogsStoreService,
    @Optional() private readonly tracing?: TracingService,
  ) {}

  /** Danh sách trace gần đây */
  public async getRecentTraces(limit: number): Promise<RecentTraceSummaryDto[]> {
    if (!this.tracing) return [];
    return this.tracing.getRecentTraces(limit);
  }

  /** Dựng lại đường đi của một yêu cầu qua các dịch vụ từ log và trace theo id; không thấy thì báo lỗi */
  public async getTrace(id: string): Promise<TraceDto> {
    // Bước 1: tìm các log cùng chuỗi xử lý
    const storeAvailable = this.store.isAvailable();
    const snap = storeAvailable ? await this.store.logs() : null;
    const resolved = snap ? resolveLogId(id, snap.entries) : null;
    const corr = resolved?.correlationId ?? null;
    const trace = resolved?.traceId ?? null;
    const related = snap ? relatedEntries(id, snap.entries, corr, trace) : [];

    // Bước 2: lấy thêm span từ tracing, không có gì thì báo lỗi
    const spans = (await this.tracing?.getSpansByTraceId(trace ?? id)) ?? [];
    if (!related.length && !spans.length) {
      if (!storeAvailable && !this.tracing) throw new LogsUnavailableException();
      throw new LogNotFoundException('TRACE_NOT_FOUND', { id });
    }

    // Bước 3: dựng trace từ log, hết log thì dựng từ span
    if (related.length > 0) {
      return traceFromLogs({
        id,
        related,
        spans,
        kinds: resolved?.kinds,
        correlationId: corr,
        traceId: trace,
      });
    }
    return traceFromSpans(id, spans);
  }
}
