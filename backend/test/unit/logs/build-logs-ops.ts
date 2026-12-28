import {
  LogsOpsService,
  type LogAuditService,
  type LogsStoreService,
} from '@modules/logs-ops/index.js';
import { LogsConfigService } from '@modules/logs-ops/services/logs-config.service.js';
import { LogsErrorsService } from '@modules/logs-ops/services/logs-errors.service.js';
import { LogsExplorerService } from '@modules/logs-ops/services/logs-explorer.service.js';
import { LogsExportService } from '@modules/logs-ops/services/logs-export.service.js';
import { LogsOverviewService } from '@modules/logs-ops/services/logs-overview.service.js';
import { LogsReportService } from '@modules/logs-ops/services/logs-report.service.js';
import { LogsSeriesService } from '@modules/logs-ops/services/logs-series.service.js';
import { LogsTracesService } from '@modules/logs-ops/services/logs-traces.service.js';
import type { CoreConfigService } from '@packages/config/index.js';
import type { TracingService } from '@packages/tracing/index.js';

/** Ráp LogsOpsService với các phần con giống NestJS làm, dùng cho test */
export function buildLogsOps(
  config: CoreConfigService,
  store: LogsStoreService,
  audit: LogAuditService,
  tracing?: TracingService,
): LogsOpsService {
  const series = new LogsSeriesService(store);
  return new LogsOpsService(
    config,
    store,
    new LogsOverviewService(config, store, audit),
    series,
    new LogsExplorerService(config, store),
    new LogsErrorsService(config, store, series),
    new LogsTracesService(store, tracing),
    new LogsExportService(config, store),
    new LogsConfigService(config, store, tracing),
    new LogsReportService(config, store),
  );
}
