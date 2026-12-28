import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { LogsStoreService } from './logs-store.service.js';
import type { ExportFormat, OperationContext } from '../helpers/log-options.js';
import { matchesLog, type LogFilter } from '../helpers/log-query.helper.js';
import { assertLogsAvailable } from '../helpers/log-stats.helper.js';
import { exportBody, exportContentType } from '../helpers/log-export.helper.js';
import { LogsActionRejectedException } from '../exceptions/logs-ops.exceptions.js';

/** Xuất log ra tệp. */
@Injectable()
export class LogsExportService {
  constructor(
    private readonly config: CoreConfigService,
    private readonly store: LogsStoreService,
  ) {}

  /** Thực hiện xuất danh sách log ra định dạng tệp yêu cầu */
  public async exportLogs(
    filter: LogFilter,
    format: ExportFormat,
    requested: number,
    filterSummary: string,
    ctx: OperationContext,
  ): Promise<{ body: string; count: number; contentType: string; fileName: string }> {
    if (!this.config.logs.export) throw new LogsActionRejectedException('EXPORT_DISABLED', {}, 403);
    assertLogsAvailable(this.store);

    // Bước 1: lọc log cần xuất và viết nội dung tệp
    const started = Date.now();
    const max = Math.min(requested, this.config.logs.exportMax);
    const snap = await this.store.logs(true);
    const rows = snap.entries.filter((e) => matchesLog(e, filter)).slice(0, max);
    const body = exportBody(rows, format, this.config.logs.details);
    const stamp = new Date(started).toISOString().replace(/[:.]/g, '-');

    // Bước 2: ghi lại thao tác xuất
    await this.store.recordOperation({
      at: started,
      action: 'export',
      target: format,
      result: 'success',
      detail: `rows=${rows.length}${filterSummary ? ` · ${filterSummary}` : ''}`,
      durationMs: Date.now() - started,
      actor: ctx.actor,
      ip: ctx.ip,
      error: null,
    });
    return {
      body,
      count: rows.length,
      contentType: exportContentType(format),
      fileName: `logs-${stamp}.${format}`,
    };
  }
}
