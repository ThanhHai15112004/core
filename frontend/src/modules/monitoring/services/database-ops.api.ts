import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  BackfillJobDto,
  BackfillOverviewDto,
  DbConfigDto,
  DbConnectionDetailDto,
  DbConnectionsDto,
  DbErrorsDto,
  DbEventDto,
  DbExplainDto,
  DbLiveQueriesDto,
  DbMetric,
  DbMetricsDto,
  DbMigrationsDto,
  DbOverviewDto,
  DbPingResultDto,
  DbQueryDetailDto,
  DbQueryStatsDto,
  DbReplicationOverviewDto,
  DbSlowQueriesDto,
  DbStorageDto,
  DbTableDetailDto,
  DbTablesDto,
  DbTransactionsDto,
  MigrationPreflightSummaryDto,
  MigrationRolloutHistoryDto,
  PostMigrationVerificationReport,
  RunBackfillInput,
  SafeMigrationDeployInput,
  SafeMigrationDeployResult,
} from '../types/database-ops.types';

export const DATABASE_OPS_KEYS = {
  all: ['monitoring', 'database-ops'] as const,
  overview: (range: string) => ['monitoring', 'database-ops', 'overview', range] as const,
  metrics: (range: string, metric: DbMetric) =>
    ['monitoring', 'database-ops', 'metrics', range, metric] as const,
  liveQueries: ['monitoring', 'database-ops', 'live-queries'] as const,
  slowQueries: (range: string, limit: number) =>
    ['monitoring', 'database-ops', 'slow-queries', range, limit] as const,
  queryStats: (range: string, minMs = 0) =>
    ['monitoring', 'database-ops', 'query-stats', range, minMs] as const,
  queryDetail: (digest: string) => ['monitoring', 'database-ops', 'query-detail', digest] as const,
  queryExplain: (digest: string) =>
    ['monitoring', 'database-ops', 'query-explain', digest] as const,
  connections: ['monitoring', 'database-ops', 'connections'] as const,
  connectionDetail: (sessionId: string) =>
    ['monitoring', 'database-ops', 'connection-detail', sessionId] as const,
  transactions: ['monitoring', 'database-ops', 'transactions'] as const,
  tables: ['monitoring', 'database-ops', 'tables'] as const,
  tableDetail: (name: string) => ['monitoring', 'database-ops', 'table-detail', name] as const,
  storage: ['monitoring', 'database-ops', 'storage'] as const,
  replication: ['monitoring', 'database-ops', 'replication'] as const,
  migrations: ['monitoring', 'database-ops', 'migrations'] as const,
  preflight: (offline = false) =>
    ['monitoring', 'database-ops', 'preflight', offline] as const,
  migrationHistory: (limit = 25) =>
    ['monitoring', 'database-ops', 'migration-history', limit] as const,
  backfills: (limit = 30) => ['monitoring', 'database-ops', 'backfills', limit] as const,
  events: (range: string) => ['monitoring', 'database-ops', 'events', range] as const,
  errors: (range: string) => ['monitoring', 'database-ops', 'errors', range] as const,
  config: ['monitoring', 'database-ops', 'config'] as const,
};

export const databaseOpsApi = {
  getOverview: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<DbOverviewDto>(MONITORING_API_PATHS.OPS.DATABASE.OVERVIEW(qs));
  },

  getMetrics: (range: string, metric: DbMetric) => {
    const qs = new URLSearchParams({ range, metric }).toString();
    return monitoringFetchApi<DbMetricsDto>(MONITORING_API_PATHS.OPS.DATABASE.METRICS(qs));
  },

  getLiveQueries: () =>
    monitoringFetchApi<DbLiveQueriesDto>(MONITORING_API_PATHS.OPS.DATABASE.QUERIES),

  getSlowQueries: (range: string, limit = 100) => {
    const qs = new URLSearchParams({ range, limit: String(limit) }).toString();
    return monitoringFetchApi<DbSlowQueriesDto>(
      MONITORING_API_PATHS.OPS.DATABASE.SLOW_QUERIES(qs),
    );
  },

  getQueryStats: (range: string, minMs = 0) => {
    const qs = new URLSearchParams({ range, minMs: String(minMs) }).toString();
    return monitoringFetchApi<DbQueryStatsDto>(MONITORING_API_PATHS.OPS.DATABASE.QUERY_STATS(qs));
  },

  getQueryDetail: (digest: string) =>
    monitoringFetchApi<DbQueryDetailDto>(MONITORING_API_PATHS.OPS.DATABASE.QUERY_DETAIL(digest)),

  getQueryExplain: (digest: string) =>
    monitoringFetchApi<DbExplainDto>(MONITORING_API_PATHS.OPS.DATABASE.QUERY_EXPLAIN(digest)),

  cancelQuery: (sessionId: string) =>
    monitoringFetchApi<{ ok: true }>(MONITORING_API_PATHS.OPS.DATABASE.QUERY_CANCEL(sessionId), {
      method: 'POST',
      body: JSON.stringify({ confirm: 'CANCEL' }),
    }),

  getConnections: () =>
    monitoringFetchApi<DbConnectionsDto>(MONITORING_API_PATHS.OPS.DATABASE.CONNECTIONS),

  getConnectionDetail: (sessionId: string) =>
    monitoringFetchApi<DbConnectionDetailDto>(
      MONITORING_API_PATHS.OPS.DATABASE.CONNECTION_DETAIL(sessionId),
    ),

  terminateConnection: (sessionId: string) =>
    monitoringFetchApi<{ ok: true }>(
      MONITORING_API_PATHS.OPS.DATABASE.CONNECTION_TERMINATE(sessionId),
      {
        method: 'POST',
        body: JSON.stringify({ confirm: 'TERMINATE' }),
      },
    ),

  getTransactions: () =>
    monitoringFetchApi<DbTransactionsDto>(MONITORING_API_PATHS.OPS.DATABASE.TRANSACTIONS),

  getTables: () => monitoringFetchApi<DbTablesDto>(MONITORING_API_PATHS.OPS.DATABASE.TABLES),

  getTableDetail: (name: string) =>
    monitoringFetchApi<DbTableDetailDto>(MONITORING_API_PATHS.OPS.DATABASE.TABLE_DETAIL(name)),

  getStorage: () => monitoringFetchApi<DbStorageDto>(MONITORING_API_PATHS.OPS.DATABASE.STORAGE),

  getReplication: () =>
    monitoringFetchApi<DbReplicationOverviewDto>(MONITORING_API_PATHS.OPS.DATABASE.REPLICATION),

  getMigrations: () =>
    monitoringFetchApi<DbMigrationsDto>(MONITORING_API_PATHS.OPS.DATABASE.MIGRATIONS),

  runPreflight: (offline = false) => {
    const qs = offline ? new URLSearchParams({ offline: 'true' }).toString() : '';
    return monitoringFetchApi<MigrationPreflightSummaryDto>(
      MONITORING_API_PATHS.OPS.DATABASE.MIGRATIONS_PREFLIGHT(qs),
    );
  },

  deployMigrations: (payload: SafeMigrationDeployInput) =>
    monitoringFetchApi<SafeMigrationDeployResult>(
      MONITORING_API_PATHS.OPS.DATABASE.MIGRATIONS_DEPLOY,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  verifyMigrations: (healthUrl?: string) =>
    monitoringFetchApi<PostMigrationVerificationReport>(
      MONITORING_API_PATHS.OPS.DATABASE.MIGRATIONS_VERIFY,
      {
        method: 'POST',
        body: JSON.stringify(healthUrl ? { healthUrl } : {}),
      },
    ),

  getMigrationHistory: (limit = 25) => {
    const qs = new URLSearchParams({ limit: String(limit) }).toString();
    return monitoringFetchApi<MigrationRolloutHistoryDto[]>(
      MONITORING_API_PATHS.OPS.DATABASE.MIGRATIONS_HISTORY(qs),
    );
  },

  getBackfills: (limit = 30) => {
    const qs = new URLSearchParams({ limit: String(limit) }).toString();
    return monitoringFetchApi<BackfillOverviewDto>(
      MONITORING_API_PATHS.OPS.DATABASE.BACKFILLS(qs),
    );
  },

  runBackfill: (payload: RunBackfillInput) =>
    monitoringFetchApi<{ job: BackfillJobDto; executionMode: 'queue' | 'inline' }>(
      MONITORING_API_PATHS.OPS.DATABASE.BACKFILLS_RUN,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  cancelBackfill: (id: number) =>
    monitoringFetchApi<BackfillJobDto>(MONITORING_API_PATHS.OPS.DATABASE.BACKFILL_CANCEL(id), {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  getEvents: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<DbEventDto[]>(MONITORING_API_PATHS.OPS.DATABASE.EVENTS(qs));
  },

  getErrors: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<DbErrorsDto>(MONITORING_API_PATHS.OPS.DATABASE.ERRORS(qs));
  },

  getConfig: () => monitoringFetchApi<DbConfigDto>(MONITORING_API_PATHS.OPS.DATABASE.CONFIG),

  ping: () =>
    monitoringFetchApi<DbPingResultDto>(MONITORING_API_PATHS.OPS.DATABASE.PING, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
};
