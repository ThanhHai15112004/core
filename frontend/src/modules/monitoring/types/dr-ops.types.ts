export type DrTopologyMode =
  | 'BACKUP_RESTORE'
  | 'PILOT_LIGHT'
  | 'WARM_STANDBY'
  | 'HOT_STANDBY';

export type DrSiteRole = 'PRIMARY' | 'DR';

export type DrOperationalState =
  | 'NORMAL'
  | 'FAILING_OVER'
  | 'RUNNING_ON_DR'
  | 'FAILING_BACK'
  | 'DEGRADED';

export type DrSyncScope = 'DATABASE' | 'STORAGE' | 'FULL';

export type DrSyncTrigger = 'MANUAL' | 'SCHEDULED' | 'PRE_SWITCH' | 'CLI';

export type DrSyncStatus = 'RUNNING' | 'SUCCESS' | 'DEGRADED' | 'FAILED';

export type DrSwitchDirection = 'FAILOVER' | 'FAILBACK';

export type DrSwitchMode = 'SIMULATED' | 'LIVE';

export type DrSwitchStatus = 'IN_PROGRESS' | 'COMPLETED' | 'ABORTED' | 'FAILED';

export type DrChecklistCategory =
  | 'PREPARATION'
  | 'DATABASE'
  | 'STORAGE'
  | 'TRAFFIC'
  | 'VERIFICATION';

export type DrChecklistStepStatus = 'PENDING' | 'COMPLETED' | 'SKIPPED' | 'FAILED';

export type DrReconcileStatus = 'PASSED' | 'DISCREPANCIES_FOUND' | 'FAILED';

export type DrDiscrepancyKind =
  | 'MISSING_ON_TARGET'
  | 'EXTRA_ON_TARGET'
  | 'DUPLICATE_KEY'
  | 'ROW_COUNT_MISMATCH'
  | 'SIZE_MISMATCH'
  | 'CHECK_FAILED';

export type DrDrillType =
  | 'SCHEDULED_SIMULATION'
  | 'MANUAL_SIMULATION'
  | 'LIVE_GAME_DAY'
  | 'TABLETOP';

export type DrDrillStatus = 'RUNNING' | 'PASSED' | 'FAILED';

export type DrHealthStatus = 'disabled' | 'healthy' | 'warning' | 'critical' | 'unknown';

export type DrComplianceStatus = 'MET' | 'BREACHED' | 'UNKNOWN';

export interface DrSiteInfoView {
  code: string;
  name: string;
  region: string;
  endpoint: string | null;
}

export interface DrProfileView {
  id: number;
  code: string;
  name: string;
  isEnabled: boolean;
  topologyMode: DrTopologyMode;
  rpoTargetSeconds: number;
  rtoTargetSeconds: number;
  primarySite: DrSiteInfoView;
  drSite: DrSiteInfoView;
  activeSite: DrSiteRole;
  operationalState: DrOperationalState;
  syncCron: string;
  drillIntervalDays: number;
  lastSyncAt: string | null;
  lastRpoSeconds: number | null;
  lastDrillAt: string | null;
  lastRtoSeconds: number | null;
  nextDrillDueAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DrSyncRunView {
  id: number;
  syncCode: string;
  profileCode: string;
  scope: DrSyncScope;
  triggerSource: DrSyncTrigger;
  status: DrSyncStatus;
  dbLagSeconds: number | null;
  dbCheckpoint: string | null;
  storageSyncedCount: number;
  storageSkippedCount: number;
  storageFailedCount: number;
  storageSyncedBytes: number;
  actualRpoSeconds: number | null;
  rpoTargetSeconds: number;
  rpoMet: boolean;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  actorName: string | null;
  summary: Record<string, unknown> | null;
  errorMessage: string | null;
}

export interface DrChecklistItem {
  stepKey: string;
  order: number;
  title: string;
  description: string;
  category: DrChecklistCategory;
  required: boolean;
  status: DrChecklistStepStatus;
  completedBy: string | null;
  completedAt: string | null;
  note: string | null;
}

export interface DrSwitchExecutionView {
  id: number;
  switchCode: string;
  profileCode: string;
  direction: DrSwitchDirection;
  mode: DrSwitchMode;
  fromSite: DrSiteRole;
  toSite: DrSiteRole;
  status: DrSwitchStatus;
  reason: string;
  checklist: DrChecklistItem[];
  rtoTargetSeconds: number;
  actualRtoSeconds: number | null;
  rtoMet: boolean | null;
  reconciliationReportId: number | null;
  initiatedByName: string;
  completedByName: string | null;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  errorMessage: string | null;
}

export interface DrDiscrepancyItem {
  area: 'DATABASE' | 'STORAGE';
  target: string;
  key: string;
  kind: DrDiscrepancyKind;
  primaryValue: string | number | null;
  drValue: string | number | null;
  detail: string;
}

export interface DrReconciliationReportView {
  id: number;
  reportCode: string;
  profileCode: string;
  switchExecutionId: number | null;
  scope: DrSyncScope;
  status: DrReconcileStatus;
  dbTablesChecked: number;
  dbMissingCount: number;
  dbDuplicateCount: number;
  dbMismatchCount: number;
  storageObjectsChecked: number;
  storageMissingCount: number;
  storageDuplicateCount: number;
  storageMismatchCount: number;
  totalDiscrepancies: number;
  findings: DrDiscrepancyItem[];
  actorName: string;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  errorMessage: string | null;
}

export interface DrDrillStepView {
  name: string;
  status: string;
  durationMs: number;
  detail?: string;
}

export interface DrDrillView {
  id: number;
  drillCode: string;
  profileCode: string;
  drillType: DrDrillType;
  scenario: string;
  status: DrDrillStatus;
  rpoTargetSeconds: number;
  rtoTargetSeconds: number;
  measuredRpoSeconds: number | null;
  measuredRtoSeconds: number | null;
  rpoMet: boolean;
  rtoMet: boolean;
  switchExecutionId: number | null;
  reconciliationReportId: number | null;
  steps: DrDrillStepView[];
  lessonsLearned: string | null;
  actorName: string;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  errorMessage: string | null;
}

export interface DrOverviewView {
  configEnabled: boolean;
  effectiveEnabled: boolean;
  liveSwitchEnabled: boolean;
  healthStatus: DrHealthStatus;
  rpoStatus: DrComplianceStatus;
  rtoStatus: DrComplianceStatus;
  drillOverdue: boolean;
  profile: DrProfileView;
  latestSync: DrSyncRunView | null;
  latestReconciliation: DrReconciliationReportView | null;
  latestDrill: DrDrillView | null;
  activeSwitch: DrSwitchExecutionView | null;
  storageDrConfigured: boolean;
  dbDrConfigured: boolean;
}

export interface DrRunbookTopologyMode {
  mode: DrTopologyMode;
  summary: string;
  typicalRpo: string;
  typicalRto: string;
}

export interface DrRunbookSection {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  commands?: string[];
}

export interface DrRunbookView {
  version: string;
  updatedAt: string;
  topologyModes: DrRunbookTopologyMode[];
  sections: DrRunbookSection[];
  antiSplitBrainRules: string[];
}

export interface UpdateDrProfileInput {
  name?: string;
  isEnabled?: boolean;
  topologyMode?: DrTopologyMode;
  rpoTargetSeconds?: number;
  rtoTargetSeconds?: number;
  primarySiteCode?: string;
  primarySiteName?: string;
  primaryRegion?: string;
  primaryEndpoint?: string | null;
  drSiteCode?: string;
  drSiteName?: string;
  drRegion?: string;
  drEndpoint?: string | null;
  syncCron?: string;
  drillIntervalDays?: number;
}

export interface ListDrSyncRunsParams {
  page?: number;
  limit?: number;
  scope?: DrSyncScope;
  status?: DrSyncStatus;
}

export interface RunDrSyncInput {
  scope?: DrSyncScope;
}

export interface ListDrSwitchesParams {
  page?: number;
  limit?: number;
  direction?: DrSwitchDirection;
  status?: DrSwitchStatus;
}

export interface InitiateDrSwitchInput {
  mode: DrSwitchMode;
  reason: string;
  confirm?: string;
}

export interface UpdateDrChecklistStepInput {
  status: DrChecklistStepStatus;
  note?: string | null;
}

export interface CompleteDrSwitchInput {
  confirm?: string;
  reconciliationReportId?: number | null;
}

export interface AbortDrSwitchInput {
  reason: string;
}

export interface ListDrReconciliationsParams {
  page?: number;
  limit?: number;
  scope?: DrSyncScope;
  status?: DrReconcileStatus;
}

export interface DrSnapshotRecordInput {
  key: string;
  checksumOrSize: string | number;
}

export interface RunDrReconciliationInput {
  scope?: DrSyncScope;
  switchExecutionId?: number | null;
  primaryDbSnapshots?: DrSnapshotRecordInput[];
  drDbSnapshots?: DrSnapshotRecordInput[];
  primaryStorageSnapshots?: DrSnapshotRecordInput[];
  drStorageSnapshots?: DrSnapshotRecordInput[];
}

export interface ListDrDrillsParams {
  page?: number;
  limit?: number;
  drillType?: DrDrillType;
  status?: DrDrillStatus;
}

export interface RunDrDrillInput {
  drillType?: Exclude<DrDrillType, 'SCHEDULED_SIMULATION'>;
  scenario?: string;
  measuredRpoSeconds?: number;
  measuredRtoSeconds?: number;
  lessonsLearned?: string;
}
