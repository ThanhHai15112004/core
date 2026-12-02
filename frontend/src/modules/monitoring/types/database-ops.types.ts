import type { Availability } from '@core/ui/blocks';

export type DbRange = '15m' | '1h' | '6h' | '24h';
export type DbHealthStatus =
  | 'healthy'
  | 'degraded'
  | 'unavailable'
  | 'reconnecting'
  | 'unknown'
  | 'disabled';
export type DbSeverity = 'warning' | 'critical';
export type DbMetric = 'queries' | 'latency' | 'connections' | 'errors';

export type MonitoringCapability =
  | 'serverInfo'
  | 'sessions'
  | 'digestStats'
  | 'explain'
  | 'transactions'
  | 'locks'
  | 'tables'
  | 'indexUsage'
  | 'tableIo'
  | 'storage'
  | 'replication'
  | 'cancel'
  | 'terminate';

export type ConnectionState = 'connected' | 'connecting' | 'reconnecting' | 'disconnected' | 'disabled';

export type SessionState = 'active' | 'idle' | 'idle_in_transaction' | 'blocked' | 'other';

export type DbErrorKind =
  | 'timeout'
  | 'connection'
  | 'deadlock'
  | 'lock_timeout'
  | 'cancelled'
  | 'unique_violation'
  | 'foreign_key_violation'
  | 'query';

export type SectionDto<T> = Availability<T>;

export interface DbServerInfo {
  product: string;
  version: string;
  uptimeSec: number | null;
  maxConnections: number | null;
}

export interface DbSession {
  id: string;
  user: string | null;
  client: string | null;
  program: string | null;
  runtime: string | null;
  database: string | null;
  state: SessionState;
  command: string | null;
  connectedSec: number | null;
  queryMs: number | null;
  query: string | null;
  transactionSec: number | null;
  blockedBy: string[];
  isSelf: boolean;
}

export interface DbDigestStat {
  id: string;
  sql: string;
  calls: number;
  totalMs: number | null;
  avgMs: number | null;
  maxMs: number | null;
  timingReliable: boolean;
  rowsExamined: number | null;
  rowsReturned: number | null;
  errors: number;
  noIndexUsed: number | null;
  firstSeen: string | null;
  lastSeen: string | null;
  explainable: boolean;
}

export interface DbQueryStatDto extends DbDigestStat {
  slow: boolean;
}

export interface DbTransaction {
  id: string;
  sessionId: string | null;
  runtime: string | null;
  state: string;
  ageSec: number;
  isolation: string | null;
  locksHeld: number | null;
  query: string | null;
}

export interface DbLockWait {
  waitingSession: string;
  waitingQuery: string | null;
  waitingRuntime: string | null;
  blockingSession: string;
  blockingQuery: string | null;
  blockingRuntime: string | null;
  object: string | null;
  lockMode: string | null;
  waitMs: number | null;
}

export interface DbTable {
  name: string;
  rows: number | null;
  dataBytes: number | null;
  indexBytes: number | null;
  totalBytes: number | null;
  engine: string | null;
  reads: number | null;
  writes: number | null;
}

export interface DbIndex {
  name: string;
  columns: string[];
  unique: boolean;
  primary: boolean;
  scans: number | null;
  sizeBytes: number | null;
}

export interface DbTableRowDto extends DbTable {
  growthPercent: number | null;
  readsPerSec: number | null;
  writesPerSec: number | null;
}

export interface DbTableDetailDto extends DbTableRowDto {
  columns: Array<{ name: string; type: string; nullable: boolean }>;
  indexes: DbIndex[];
}

export type ExplainFlag = 'full_scan' | 'high_rows' | 'filesort' | 'temporary' | 'no_index';

export interface ExplainStep {
  depth: number;
  operation: string;
  table: string | null;
  accessType: string | null;
  key: string | null;
  possibleKeys: string[];
  rows: number | null;
  filteredPercent: number | null;
  cost: number | null;
  condition: string | null;
  flags: ExplainFlag[];
}

export interface ExplainResult {
  steps: ExplainStep[];
  totalCost: number | null;
}

export interface DbReasonDto {
  code: string;
  message: string;
}

export interface DbAlertDto {
  id: string;
  rule: string;
  severity: DbSeverity;
  title: string;
  message: string;
  since: string | null;
  tab: string;
}

export interface DbRuntimeConnectionDto {
  instance: string;
  runtime: string;
  state: ConnectionState;
  lastPingMs: number | null;
  lastSuccessAt: string | null;
  lastError: { code: string | null; message: string } | null;
}

export interface DbPoolDto {
  used: number | null;
  idle: number | null;
  waiting: number | null;
  limit: number;
  percent: number | null;
  peakToday: number | null;
}

export interface DbReportDto {
  queries: number | null;
  avgMs: number | null;
  failedQueries: number | null;
  peakConnections: number | null;
  deadlocks: number;
  growthBytes: number | null;
}

export interface DbReplicationEndpointDto {
  host: string;
  port: number;
  database: string;
}

export interface DbReplicationOverviewDto {
  configured: boolean;
  status: 'disabled' | 'healthy' | 'lagging' | 'fallback_active' | 'unavailable';
  primary: DbReplicationEndpointDto;
  replicas: DbReplicationEndpointDto[];
  lagMs: number | null;
  pingMs: number | null;
  ioRunning: boolean | null;
  sqlRunning: boolean | null;
  replicaAvailable: boolean;
  circuitState: 'closed' | 'open';
  circuitOpenUntil: string | null;
  lastError: string | null;
  lastCheckedAt: string | null;
  thresholds: {
    readAfterWriteWindowMs: number;
    replicaFallbackCooldownMs: number;
    lagWarnMs: number;
    lagCritMs: number;
    fallbackOnCriticalLag: boolean;
  };
  routing: {
    totalReads: number;
    replicaReads: number;
    primaryReads: number;
    reportReplicaReads: number;
    readAfterWritePrimaryReads: number;
    fallbackCount: number;
    lastFallbackAt: string | null;
  };
}

export interface DbEventDto {
  id: string;
  at: string;
  type: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  message: string;
  runtime: string | null;
  tab: string | null;
}

export interface DbErrorRecordDto {
  at: string;
  kind: DbErrorKind;
  code: string | null;
  message: string;
  sql: string;
  runtime: string | null;
  correlationId: string | null;
}

export interface DbOverviewDto {
  range: DbRange;
  driver: string;
  environment: string;
  database: string;
  capabilities: MonitoringCapability[];
  health: {
    status: DbHealthStatus;
    reasons: DbReasonDto[];
    lastSuccessAt: string | null;
    pingMs: number | null;
  };
  server: SectionDto<DbServerInfo>;
  runtimes: DbRuntimeConnectionDto[];
  kpis: {
    connections: { used: number | null; limit: number };
    sessions: number | null;
    avgMs: number | null;
    queriesPerSec: number | null;
    errorRatePercent: number | null;
    failedQueries: number | null;
    activeTransactions: number | null;
    lockWaits: number | null;
    deadlocks24h: number;
    sizeBytes: number | null;
  };
  pool: DbPoolDto;
  alerts: DbAlertDto[];
  liveQueries: SectionDto<DbSession[]>;
  transactions: {
    active: number | null;
    longestSec: number | null;
  };
  largestTables: SectionDto<Array<DbTable & { growthPercent: number | null }>>;
  report: { today: DbReportDto; yesterday: DbReportDto };
  replication: DbReplicationOverviewDto;
  events: DbEventDto[];
  settings: {
    slowQueryMs: number;
    longTransactionSec: number;
    actionsEnabled: boolean;
  };
}

export interface DbMetricsDto {
  metric: DbMetric;
  unit: string;
  series: Array<{
    id: string;
    label: string;
    unit: string;
    points: Array<{ t: number; value: number }>;
  }>;
}

export interface DbLiveQueriesDto {
  sessions: SectionDto<DbSession[]>;
  slowQueryMs: number;
  actionsEnabled: boolean;
}

export interface DbSlowQueryDto {
  at: string;
  durationMs: number;
  thresholdMs: number;
  sql: string;
  runtime: string | null;
  requestId: string | null;
  traceId: string | null;
  correlationId: string | null;
}

export interface DbSlowQueriesDto {
  available: boolean;
  thresholdMs: number;
  items: DbSlowQueryDto[];
}

export interface DbQueryStatsDto {
  stats: SectionDto<DbQueryStatDto[]>;
}

export interface DbQueryDetailDto {
  stat: DbQueryStatDto;
}

export interface DbExplainDto {
  available: boolean;
  reason: string | null;
  plan: ExplainResult | null;
}

export interface DbConnectionsDto {
  sessions: SectionDto<DbSession[]>;
  byRuntime: Array<{ runtime: string; count: number; active: number }>;
  pool: DbPoolDto;
  maxConnections: number | null;
  actionsEnabled: boolean;
}

export interface DbConnectionDetailDto {
  session: DbSession;
  transaction: DbTransaction | null;
  waits: DbLockWait[];
  actionsEnabled: boolean;
}

export interface BlockingNodeDto {
  session: string;
  runtime: string | null;
  query: string | null;
  waitMs: number | null;
  object: string | null;
  lockMode: string | null;
  children: BlockingNodeDto[];
}

export interface DbTransactionsDto {
  transactions: SectionDto<DbTransaction[]>;
  stats: {
    active: number | null;
    longestSec: number | null;
  };
  lockWaits: SectionDto<DbLockWait[]>;
  blockingChains: BlockingNodeDto[];
  deadlocks: { today: number; last24h: number; recent: DbErrorRecordDto[] };
  longTransactionSec: number;
}

export interface DbTablesDto {
  tables: SectionDto<DbTableRowDto[]>;
}

export interface DbStorageDto {
  storage: SectionDto<{
    totalBytes: number | null;
    dataBytes: number | null;
    indexBytes: number | null;
    tables: number;
  }>;
  limitBytes: number | null;
  percent: number | null;
  growthTodayBytes: number | null;
  growth30dBytes: number | null;
  history: Array<{ t: number; value: number }>;
}

export type MigrationIntegrityStatus = 'verified' | 'tampered' | 'no_checksum';

export interface MigrationExecutionMetric {
  name: string;
  checksum: string;
  durationMs: number;
  lockTimeoutMs: number;
  statementTimeoutMs: number;
  exceededLockWarn: boolean;
}

export interface MigrationInfo {
  name: string;
  timestamp: number | null;
  status: 'applied' | 'pending';
  appliedAt: string | null;
  checksum?: string | null;
  integrity?: MigrationIntegrityStatus;
}

export interface MigrationRun {
  at: string;
  status: 'completed' | 'failed';
  executed: string[];
  error: string | null;
  durationMs: number;
  metrics?: MigrationExecutionMetric[];
  maxMigrationDurationMs?: number;
  checksums?: Record<string, string>;
}

export interface DbMigrationsDto {
  items: MigrationInfo[];
  applied: number;
  pending: number;
  lastRun: MigrationRun | null;
  enabled: boolean;
  environment: string;
  database: string;
  tableName: string;
}

export type MigrationPhase = 'expand' | 'contract' | 'standard';
export type MigrationRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type PreflightSeverity = 'info' | 'warning' | 'error';
export type PreflightCategory =
  | 'syntax'
  | 'dependency'
  | 'checksum'
  | 'expand_contract'
  | 'lock_risk'
  | 'backfill';

export interface PreflightFinding {
  code: string;
  severity: PreflightSeverity;
  category: PreflightCategory;
  migrationName: string;
  message: string;
  recommendation?: string;
}

export interface MigrationPreflightItem {
  name: string;
  timestamp: number | null;
  status: 'applied' | 'pending';
  phase: MigrationPhase;
  riskLevel: MigrationRiskLevel;
  requiresBackup: boolean;
  checksum: string;
  dependsOn: string[];
  findings: PreflightFinding[];
}

export interface MigrationPreflightReport {
  checkedAt: string;
  mode: 'online' | 'offline';
  passed: boolean;
  strictPassed: boolean;
  overallRiskLevel: MigrationRiskLevel;
  requiresBackup: boolean;
  totalMigrations: number;
  appliedCount: number;
  pendingCount: number;
  errorCount: number;
  warningCount: number;
  items: MigrationPreflightItem[];
  findings: PreflightFinding[];
}

export interface MigrationBackupReadinessDto {
  required: boolean;
  satisfied: boolean;
  reason: string;
  latestBackupId: number | null;
  latestBackupCode: string | null;
  latestBackupAt: string | null;
  latestBackupVerified: boolean;
}

export interface MigrationPreflightSummaryDto {
  report: MigrationPreflightReport;
  backupReadiness: MigrationBackupReadinessDto;
  environment: string;
  approvalRequiredInProd: boolean;
}

export interface PostMigrationCheckItem {
  name: string;
  category: 'schema' | 'data' | 'health';
  passed: boolean;
  detail: string;
  durationMs: number;
}

export interface PostMigrationVerificationReport {
  checkedAt: string;
  passed: boolean;
  durationMs: number;
  schema: {
    passed: boolean;
    pendingCount: number;
    tamperedCount: number;
    invalidIndexes: string[];
    missingTables: string[];
  };
  data: {
    passed: boolean;
    totalChecks: number;
    failedChecks: number;
  };
  health: {
    passed: boolean;
    dbOk: boolean;
    dbLatencyMs: number | null;
    appHealthChecked: boolean;
    appHealthOk: boolean | null;
    appHealthUrl: string | null;
  };
  checks: PostMigrationCheckItem[];
}

export interface SafeMigrationDeployInput {
  confirm: 'MIGRATE';
  releaseVersion?: string;
  gitCommit?: string;
  approvedBy?: string;
  approvalTicket?: string;
  autoBackup?: boolean;
  allowBreaking?: boolean;
  lockTimeoutMs?: number;
  dryRun?: boolean;
}

export type MigrationRolloutStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'BLOCKED'
  | 'ROLLED_BACK';

export interface SafeMigrationDeployResult {
  rolloutCode: string;
  dryRun: boolean;
  status: MigrationRolloutStatus | 'DRY_RUN_READY';
  releaseVersion: string;
  gitCommit: string | null;
  environment: string;
  phase: MigrationPhase;
  riskLevel: MigrationRiskLevel;
  approvedBy: string | null;
  approvalTicket: string | null;
  executedBy: string;
  backupRecordId: number | null;
  backupCode: string | null;
  backupVerified: boolean;
  lockTimeoutMs: number;
  maxMigrationDurationMs: number;
  durationMs: number;
  executedMigrations: MigrationExecutionMetric[];
  preflight: MigrationPreflightReport;
  postCheck: PostMigrationVerificationReport | null;
  errorMessage: string | null;
}

export interface MigrationRolloutHistoryDto {
  id: number;
  rolloutCode: string;
  releaseVersion: string;
  gitCommit: string | null;
  environment: string;
  phase: MigrationPhase;
  riskLevel: MigrationRiskLevel;
  status: MigrationRolloutStatus;
  executedMigrations: MigrationExecutionMetric[];
  approvedBy: string | null;
  approvalTicket: string | null;
  executedBy: string;
  backupRecordId: number | null;
  backupCode: string | null;
  backupVerified: boolean;
  lockTimeoutMs: number | null;
  maxMigrationDurationMs: number | null;
  durationMs: number;
  preflightSummary: {
    passed: boolean;
    errorCount: number;
    warningCount: number;
    pendingCount: number;
  } | null;
  postCheckSummary: {
    passed: boolean;
    schemaPassed: boolean;
    dataPassed: boolean;
    healthPassed: boolean;
  } | null;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface BackfillDefinitionDto {
  name: string;
  description: string;
  migrationName: string | null;
  tableName: string | null;
  defaultBatchSize: number;
  defaultThrottleMs: number;
}

export type DbBackfillJobStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface BackfillJobDto {
  id: number;
  jobCode: string;
  jobName: string;
  migrationName: string | null;
  queueJobId: string | null;
  status: DbBackfillJobStatus;
  batchSize: number;
  throttleMs: number;
  processedRows: number;
  updatedRows: number;
  totalRows: number | null;
  percent: number;
  lastCursor: string | null;
  dryRun: boolean;
  cancelRequested: boolean;
  triggeredBy: string;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface BackfillOverviewDto {
  definitions: BackfillDefinitionDto[];
  jobs: BackfillJobDto[];
}

export interface RunBackfillInput {
  jobName: string;
  batchSize?: number;
  throttleMs?: number;
  dryRun?: boolean;
}

export interface DbErrorsDto {
  counts: Record<DbErrorKind, number>;
  items: DbErrorRecordDto[];
}

export interface DbConfigDto {
  items: Array<{
    key: string;
    value: string | number | boolean | null;
    sensitive?: boolean;
  }>;
}

export interface DbPingResultDto {
  ok: boolean;
  latencyMs: number | null;
  error: { code: string | null; message: string } | null;
  checkedAt: string;
  state: ConnectionState;
}
