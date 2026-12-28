import type { CoreConfigService } from '@packages/config/index.js';
import type {
  DatabaseConnectionService,
  DatabaseMonitoringService,
  DatabaseOperationsService,
  DatabaseRoutingService,
} from '@packages/database/index.js';
import type { CoreI18nService } from '@packages/i18n/index.js';
import { DatabaseBackupStatusService } from '@modules/database-ops/services/database-backup-status.service.js';
import { DatabaseEventsService } from '@modules/database-ops/services/database-events.service.js';
import type { DatabaseMetricsService } from '@modules/database-ops/services/database-metrics.service.js';
import { DatabaseOpsService } from '@modules/database-ops/services/database-ops.service.js';
import { DatabaseOverviewService } from '@modules/database-ops/services/database-overview.service.js';
import { DatabaseQueriesService } from '@modules/database-ops/services/database-queries.service.js';
import { DatabaseReplicationService } from '@modules/database-ops/services/database-replication.service.js';
import { DatabaseSessionsService } from '@modules/database-ops/services/database-sessions.service.js';
import type { DatabaseStoreService } from '@modules/database-ops/services/database-store.service.js';
import { DatabaseTablesService } from '@modules/database-ops/services/database-tables.service.js';

export interface DatabaseOpsDeps {
  connection: DatabaseConnectionService;
  monitoring: DatabaseMonitoringService;
  operations: DatabaseOperationsService;
  metrics: DatabaseMetricsService;
  store: DatabaseStoreService;
  config: CoreConfigService;
  i18n: CoreI18nService;
  routing?: DatabaseRoutingService;
}

/** Dựng DatabaseOpsService cho test, không cần khởi động cả module */
export function createDatabaseOpsService(deps: DatabaseOpsDeps): DatabaseOpsService {
  const { connection, monitoring, operations, metrics, store, config, i18n, routing } = deps;
  const events = new DatabaseEventsService(store, config, i18n);
  const sessions = new DatabaseSessionsService(connection, monitoring, metrics, config, events);
  const replication = new DatabaseReplicationService(connection, store, config, routing);
  const overview = new DatabaseOverviewService(
    connection,
    monitoring,
    metrics,
    store,
    config,
    i18n,
    events,
    sessions,
    replication,
  );
  return new DatabaseOpsService(
    connection,
    operations,
    config,
    overview,
    new DatabaseQueriesService(connection, monitoring, store, config),
    sessions,
    new DatabaseTablesService(connection, monitoring, store, config),
    events,
    replication,
    new DatabaseBackupStatusService(store, config),
  );
}
