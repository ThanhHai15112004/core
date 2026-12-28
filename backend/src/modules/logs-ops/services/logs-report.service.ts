import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { LogsStoreService } from './logs-store.service.js';
import { reportTotals } from '../helpers/log-report.helper.js';
import type { LogsReportDto } from '../responses/logs-ops.response.js';

/** Báo cáo log hôm nay so với hôm qua. */
@Injectable()
export class LogsReportService {
  constructor(
    private readonly config: CoreConfigService,
    private readonly store: LogsStoreService,
  ) {}

  /** So số liệu từ 0 giờ đến giờ với cùng khoảng giờ hôm qua */
  public async getReport(now: number): Promise<LogsReportDto> {
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    const from = midnight.getTime();
    const span = Math.max(60_000, now - from);
    const available = this.store.isAvailable();
    const snap = available ? await this.store.logs() : null;
    const rules = this.config.logs.rules;
    return {
      current: reportTotals(snap, from, now, rules),
      previous: reportTotals(snap, from - 86_400_000, from - 86_400_000 + span, rules),
      available,
    };
  }
}
