import { Module } from '@nestjs/common';

import { DatabaseDeployModule } from './database-deploy.module.js';
import { DatabaseOpsController } from './controllers/database-ops.controller.js';
import { DatabaseOpsService } from './services/database-ops.service.js';
import { DatabaseMetricsService } from './services/database-metrics.service.js';
import { DatabaseStoreService } from './services/database-store.service.js';
import { DatabaseMonitorService } from './services/database-monitor.service.js';
import { DatabaseBackupStatusService } from './services/database-backup-status.service.js';
import { DatabaseEventsService } from './services/database-events.service.js';
import { DatabaseOverviewService } from './services/database-overview.service.js';
import { DatabaseQueriesService } from './services/database-queries.service.js';
import { DatabaseReplicationService } from './services/database-replication.service.js';
import { DatabaseSessionsService } from './services/database-sessions.service.js';
import { DatabaseTablesService } from './services/database-tables.service.js';

/** API Database Monitor cho System Console (`/ops/database/*`) + monitor nền (snapshot & cảnh báo). */
@Module({
  imports: [DatabaseDeployModule],
  controllers: [DatabaseOpsController],
  providers: [
    DatabaseOpsService,
    DatabaseBackupStatusService,
    DatabaseEventsService,
    DatabaseOverviewService,
    DatabaseQueriesService,
    DatabaseReplicationService,
    DatabaseSessionsService,
    DatabaseTablesService,
    DatabaseMetricsService,
    DatabaseStoreService,
    DatabaseMonitorService,
  ],
  exports: [DatabaseOpsService, DatabaseDeployModule],
})
export class DatabaseOpsModule {}
