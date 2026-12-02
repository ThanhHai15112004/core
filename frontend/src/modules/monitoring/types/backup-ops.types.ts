export type BackupTargetType = 'DATABASE' | 'STORAGE';

export type BackupTriggerSource = 'SCHEDULED' | 'MANUAL' | 'CLI';

export type BackupRecordStatus = 'RUNNING' | 'SUCCESS' | 'FAILED' | 'EXPIRED' | 'PURGED';

export type BackupVerifyStatus = 'PENDING' | 'PASSED' | 'FAILED' | 'SKIPPED';

export type RestoreOperationType = 'DRILL_ISOLATED' | 'MANUAL_RESTORE' | 'LIVE_RESTORE';

export type RestoreScope = 'DATABASE' | 'STORAGE' | 'SECRETS_CONFIG' | 'FULL';

export type RestoreStatus = 'RUNNING' | 'SUCCESS' | 'FAILED';

export type BackupHealthStatus = 'healthy' | 'warning' | 'critical' | 'unknown';

export interface BackupPolicyView {
  id: number;
  code: string;
  name: string;
  targetType: BackupTargetType;
  scheduleCron: string;
  timezone: string;
  isEnabled: boolean;
  encryptionEnabled: boolean;
  compressionEnabled: boolean;
  retentionDays: number;
  maxKeepCount: number;
  autoVerifyDrill: boolean;
  alertOnFailure: boolean;
  staleThresholdHours: number;
  storagePrefix: string;
  lastRunAt: string | null;
  lastStatus: string | null;
  nextRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupRecordView {
  id: number;
  backupCode: string;
  policyId: number | null;
  policyCode: string | null;
  targetType: BackupTargetType;
  triggerSource: BackupTriggerSource;
  status: BackupRecordStatus;
  engine: string | null;
  storageDriver: string | null;
  storageKey: string | null;
  encrypted: boolean;
  encryptionAlgorithm: string | null;
  compressed: boolean;
  originalSizeBytes: number | null;
  storedSizeBytes: number | null;
  plaintextSha256: string | null;
  artifactSha256: string | null;
  retentionDays: number;
  expiresAt: string | null;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  verifyStatus: BackupVerifyStatus;
  lastVerifiedAt: string | null;
  verifySummary: Record<string, unknown> | null;
  triggeredByUserId: number | null;
  triggeredByName: string | null;
  errorMessage: string | null;
  metadata: Record<string, unknown> | null;
}

export interface BackupRestoreHistoryView {
  id: number;
  restoreCode: string;
  backupRecordId: number | null;
  backupCode: string | null;
  operationType: RestoreOperationType;
  scope: RestoreScope;
  targetEnvironment: string;
  targetDatabase: string | null;
  status: RestoreStatus;
  verificationMode: string | null;
  actorUserId: number | null;
  actorName: string;
  reason: string;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  verificationResult: Record<string, unknown> | null;
  errorMessage: string | null;
}

export interface StorageVersioningStatusView {
  driver: string;
  supported: boolean;
  status: 'enabled' | 'suspended' | 'disabled' | 'unsupported';
  bucket: string | null;
}

export interface BackupOverviewView {
  enabled: boolean;
  healthStatus: BackupHealthStatus;
  encryptionConfigured: boolean;
  encryptionEnabled: boolean;
  restoreExecutionEnabled: boolean;
  stalePoliciesCount: number;
  totalRecords: number;
  successfulRecords: number;
  failedRecords24h: number;
  totalStoredBytes: number;
  drillTotalCount: number;
  drillPassedCount: number;
  latestDatabaseBackup: BackupRecordView | null;
  latestStorageBackup: BackupRecordView | null;
  storageVersioning: StorageVersioningStatusView;
  policies: BackupPolicyView[];
}

export interface BackupPruneResult {
  scannedCount: number;
  purgedCount: number;
  purgedBackupCodes: string[];
  skippedLastGoodCount: number;
}

export interface BackupDrillResult {
  record: BackupRecordView;
  restoreHistory: BackupRestoreHistoryView;
  passed: boolean;
  verificationMode: string;
  summary: Record<string, unknown>;
}

export interface BackupRunbookSection {
  id: 'database' | 'storage' | 'secrets' | 'config';
  title: string;
  summary: string;
  steps: string[];
  commands: string[];
  warnings: string[];
}

export interface BackupRunbookView {
  version: string;
  updatedAt: string;
  docPath: string;
  sections: BackupRunbookSection[];
  postRestoreChecklist: string[];
}

export interface ListBackupRecordsParams {
  page?: number;
  limit?: number;
  targetType?: BackupTargetType;
  status?: BackupRecordStatus;
  verifyStatus?: BackupVerifyStatus;
  policyCode?: string;
  search?: string;
}

export interface ListRestoreHistoriesParams {
  page?: number;
  limit?: number;
  operationType?: RestoreOperationType;
  scope?: RestoreScope;
  status?: RestoreStatus;
  search?: string;
}

export interface CreateBackupPolicyInput {
  code: string;
  name: string;
  targetType: BackupTargetType;
  scheduleCron: string;
  timezone: string;
  isEnabled: boolean;
  encryptionEnabled: boolean;
  compressionEnabled: boolean;
  retentionDays: number;
  maxKeepCount: number;
  autoVerifyDrill: boolean;
  alertOnFailure: boolean;
  staleThresholdHours: number;
  storagePrefix: string;
}

export type UpdateBackupPolicyInput = Partial<Omit<CreateBackupPolicyInput, 'code' | 'targetType'>>;

export interface RunBackupInput {
  policyId?: number;
  policyCode?: string;
  targetType?: BackupTargetType;
  note?: string;
}

export interface VerifyBackupInput {
  reason?: string;
}

export interface ExecuteOrRecordRestoreInput {
  backupRecordId?: number | null;
  mode: 'RECORD_MANUAL' | 'EXECUTE_LIVE';
  scope: RestoreScope;
  targetEnvironment: string;
  targetDatabase?: string | null;
  actorName?: string;
  reason: string;
  confirm?: string;
}
