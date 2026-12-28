import { Module } from '@nestjs/common';
import { LogsOpsController } from './controllers/logs-ops.controller.js';
import { LogsOpsService } from './services/logs-ops.service.js';
import { LogsStoreService } from './services/logs-store.service.js';
import { LogAuditService } from './services/log-audit.service.js';
import { LogsOverviewService } from './services/logs-overview.service.js';
import { LogsSeriesService } from './services/logs-series.service.js';
import { LogsExplorerService } from './services/logs-explorer.service.js';
import { LogsErrorsService } from './services/logs-errors.service.js';
import { LogsTracesService } from './services/logs-traces.service.js';
import { LogsExportService } from './services/logs-export.service.js';
import { LogsConfigService } from './services/logs-config.service.js';
import { LogsReportService } from './services/logs-report.service.js';

/** API Logs cho System Console (`/ops/logs/*`) — đọc Redis Stream `logs:<env>`. */
@Module({
  controllers: [LogsOpsController],
  providers: [
    LogsOpsService,
    LogsStoreService,
    LogAuditService,
    LogsOverviewService,
    LogsSeriesService,
    LogsExplorerService,
    LogsErrorsService,
    LogsTracesService,
    LogsExportService,
    LogsConfigService,
    LogsReportService,
  ],
  exports: [LogsOpsService],
})
export class LogsOpsModule {}
