import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi, monitoringFetchApiWithMeta } from './monitoring-http';
import type {
  BackupDrillResult,
  BackupOverviewView,
  BackupPolicyView,
  BackupPruneResult,
  BackupRecordView,
  BackupRestoreHistoryView,
  BackupRunbookView,
  CreateBackupPolicyInput,
  ExecuteOrRecordRestoreInput,
  ListBackupRecordsParams,
  ListRestoreHistoriesParams,
  RunBackupInput,
  StorageVersioningStatusView,
  UpdateBackupPolicyInput,
  VerifyBackupInput,
} from '../types/backup-ops.types';

const LONG_BACKUP_OP_TIMEOUT_MS = 120_000;

export const BACKUP_OPS_KEYS = {
  all: ['monitoring', 'backups'] as const,
  overview: ['monitoring', 'backups', 'overview'] as const,
  policies: ['monitoring', 'backups', 'policies'] as const,
  records: (params: ListBackupRecordsParams) => ['monitoring', 'backups', 'records', params] as const,
  recordDetail: (id: number) => ['monitoring', 'backups', 'record', id] as const,
  versioning: ['monitoring', 'backups', 'versioning'] as const,
  restores: (params: ListRestoreHistoriesParams) =>
    ['monitoring', 'backups', 'restores', params] as const,
  runbook: ['monitoring', 'backups', 'runbook'] as const,
};

export const backupOpsApi = {
  getOverview: () =>
    monitoringFetchApi<BackupOverviewView>(MONITORING_API_PATHS.OPS.BACKUPS.OVERVIEW),

  listPolicies: () =>
    monitoringFetchApi<BackupPolicyView[]>(MONITORING_API_PATHS.OPS.BACKUPS.POLICIES),

  createPolicy: (input: CreateBackupPolicyInput) =>
    monitoringFetchApi<BackupPolicyView>(MONITORING_API_PATHS.OPS.BACKUPS.POLICIES, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updatePolicy: (id: number, input: UpdateBackupPolicyInput) =>
    monitoringFetchApi<BackupPolicyView>(MONITORING_API_PATHS.OPS.BACKUPS.POLICY_BY_ID(id), {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  listRecords: (params: ListBackupRecordsParams = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.targetType) qs.set('targetType', params.targetType);
    if (params.status) qs.set('status', params.status);
    if (params.verifyStatus) qs.set('verifyStatus', params.verifyStatus);
    if (params.policyCode) qs.set('policyCode', params.policyCode);
    if (params.search) qs.set('search', params.search);
    return monitoringFetchApiWithMeta<BackupRecordView[]>(
      MONITORING_API_PATHS.OPS.BACKUPS.RECORDS(qs.toString()),
    );
  },

  getRecord: (id: number) =>
    monitoringFetchApi<BackupRecordView>(MONITORING_API_PATHS.OPS.BACKUPS.RECORD_BY_ID(id)),

  runBackup: (input: RunBackupInput) =>
    monitoringFetchApi<BackupRecordView>(MONITORING_API_PATHS.OPS.BACKUPS.RUN, {
      method: 'POST',
      body: JSON.stringify(input),
      timeoutMs: LONG_BACKUP_OP_TIMEOUT_MS,
    }),

  pruneExpired: () =>
    monitoringFetchApi<BackupPruneResult>(MONITORING_API_PATHS.OPS.BACKUPS.PRUNE, {
      method: 'POST',
      body: JSON.stringify({}),
      timeoutMs: LONG_BACKUP_OP_TIMEOUT_MS,
    }),

  verifyRecord: (id: number, input: VerifyBackupInput = {}) =>
    monitoringFetchApi<BackupDrillResult>(MONITORING_API_PATHS.OPS.BACKUPS.RECORD_VERIFY(id), {
      method: 'POST',
      body: JSON.stringify(input),
      timeoutMs: LONG_BACKUP_OP_TIMEOUT_MS,
    }),

  getStorageVersioning: () =>
    monitoringFetchApi<StorageVersioningStatusView>(
      MONITORING_API_PATHS.OPS.BACKUPS.STORAGE_VERSIONING,
    ),

  enableStorageVersioning: () =>
    monitoringFetchApi<StorageVersioningStatusView>(
      MONITORING_API_PATHS.OPS.BACKUPS.STORAGE_VERSIONING_ENABLE,
      {
        method: 'POST',
        body: JSON.stringify({ confirm: 'ENABLE_VERSIONING' }),
      },
    ),

  listRestores: (params: ListRestoreHistoriesParams = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.operationType) qs.set('operationType', params.operationType);
    if (params.scope) qs.set('scope', params.scope);
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    return monitoringFetchApiWithMeta<BackupRestoreHistoryView[]>(
      MONITORING_API_PATHS.OPS.BACKUPS.RESTORES(qs.toString()),
    );
  },

  executeOrRecordRestore: (input: ExecuteOrRecordRestoreInput) =>
    monitoringFetchApi<BackupRestoreHistoryView>(MONITORING_API_PATHS.OPS.BACKUPS.RESTORES(), {
      method: 'POST',
      body: JSON.stringify(input),
      timeoutMs: LONG_BACKUP_OP_TIMEOUT_MS,
    }),

  getRunbook: () =>
    monitoringFetchApi<BackupRunbookView>(MONITORING_API_PATHS.OPS.BACKUPS.RUNBOOK),
};
