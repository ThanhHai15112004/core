import type { SystemInfoDto } from './monitoring.types';

// --- Packages & Actions ---
export interface PackageActionDescriptorDto {
  id: string;
  label: string;
  description?: string;
  isDanger?: boolean;
  confirmText?: string;
}

export interface PackageSummaryDto {
  packageId: string;
  displayName: string;
  category: string;
  icon: string;
  statusReport: {
    status: 'healthy' | 'warning' | 'error' | 'idle';
    summary: string;
    metrics: Record<string, unknown>;
  };
  actions: PackageActionDescriptorDto[];
}

export interface PackageActionResultDto {
  success: boolean;
  message: string;
  data?: unknown;
}

// --- Modules & Ownership ---
export interface ModuleOwnershipDto {
  team: string;
  teamName: string;
  primaryOwner: string;
  reviewers: string[];
  escalationChannel: string;
  reviewSla: string;
  tier: 'critical' | 'core' | 'standard' | 'experimental';
  source: string;
}

export interface InstalledModuleDto {
  name: string;
  displayName: string;
  version: string;
  type: 'core' | 'project';
  category?: string;
  description?: string;
  status: 'enabled' | 'disabled';
  dependencies: string[];
  hasMigrations: boolean;
  tablesCount: number;
  ownership?: ModuleOwnershipDto | null;
}

export interface InstalledModulesResponseDto {
  total?: number;
  enabled?: number;
  disabled?: number;
  items?: InstalledModuleDto[];
  modules?: InstalledModuleDto[];
}

export type InfraCapabilityKeyDto =
  | 'redis'
  | 'queue'
  | 'metrics'
  | 'tracing'
  | 'cache'
  | 'storage'
  | 'runtime-agent'
  | 'log-stream';

export interface InfraCapabilityViewDto {
  key: InfraCapabilityKeyDto;
  bootEnabled: boolean;
  runtimeEnabled: boolean;
  effectiveEnabled: boolean;
  requiresRestart: boolean;
  disabledReason: string | null;
  dependents: string[];
  updatedAt: string | null;
}

export interface ModuleStateViewDto {
  name: string;
  displayName: string;
  version: string;
  type: 'core' | 'project';
  category: string;
  description: string | null;
  bootEnabled: boolean;
  runtimeEnabled: boolean;
  effectiveEnabled: boolean;
  isLocked: boolean;
  requiresRestart: boolean;
  disabledReason: string | null;
  dependencies: string[];
  dependents: string[];
  missingInfra: InfraCapabilityKeyDto[];
  updatedAt: string | null;
}

export interface ModuleStatesListResponseDto {
  summary: {
    total: number;
    effectiveEnabled: number;
    disabled: number;
    locked: number;
  };
  capabilities: InfraCapabilityViewDto[];
  modules: ModuleStateViewDto[];
}

export interface ToggleModuleResponseDto {
  module: ModuleStateViewDto;
  affectedModules: string[];
  requiresRestart: boolean;
}

export interface ToggleInfraResponseDto {
  capability: InfraCapabilityViewDto;
  requiresRestart: boolean;
}

export interface OwnershipTeamDto {
  handle: string;
  name: string;
  domain: string;
  primaryOwner: string;
  reviewers: string[];
  escalationChannel: string;
  reviewSla: string;
}

export interface OwnershipAuditReportDto {
  passed: boolean;
  checkedAt: string;
  registryPath: string;
  codeownersPath: string;
  codeownersInSync: boolean;
  totalApps: number;
  totalPackages: number;
  totalModules: number;
  assignedCount: number;
  unassignedItems: string[];
  unknownTeamRefs: string[];
  staleEntries: string[];
  missingDocs: string[];
  teams: OwnershipTeamDto[];
}

// --- Secrets & Env Configuration ---
export interface SecretItemMetaDto {
  key: string;
  driver: string;
  present: boolean;
  length?: number | null;
  source?: string;
  description?: string;
}

export interface ConfigItemDto {
  domain: string;
  key: string;
  value: unknown;
  source: 'env' | 'default' | 'file' | string;
  sensitive: boolean;
}

// --- Versioning, Matrix, Updates, Preview, Rollback, Fleet, Readiness, Pilot ---
export type UpgradeTargetType = 'CORE' | 'MODULE';

export interface MatrixModuleEntryDto {
  name: string;
  displayName: string;
  type: 'core' | 'project';
  installedVersion: string;
  enabled: boolean;
  compatibleCoreRange: string;
  coreCompatible: boolean;
  peerCompatible: boolean;
  compatibilityStatus: 'COMPATIBLE' | 'INCOMPATIBLE' | 'WARNING';
  compatibilityReasons: string[];
  latestAvailableVersion: string | null;
  updateAvailable: boolean;
  bumpType: 'none' | 'patch' | 'minor' | 'major';
}

export interface CompatibilityMatrixDto {
  coreVersion: string;
  latestCoreVersion: string;
  releaseChannel: string;
  catalogVersion: string;
  compatibleCount: number;
  incompatibleCount: number;
  updatableCount: number;
  modules: MatrixModuleEntryDto[];
}

export interface AvailableUpdateDto {
  targetType: UpgradeTargetType;
  targetName: string;
  displayName: string;
  currentVersion: string;
  latestVersion: string;
  compatibleTargetVersion: string;
  bumpType: 'patch' | 'minor' | 'major' | 'none';
  hasBreakingChanges: boolean;
  hasMigrations: boolean;
  securityAdvisories: string[];
  changelog: string;
}

export interface UpdatesReportDto {
  checkedAt: string;
  coreVersion: string;
  latestCoreVersion: string;
  coreUpdate: AvailableUpdateDto | null;
  moduleUpdates: AvailableUpdateDto[];
  upgradableCount: number;
  securityUpdateCount: number;
}

export interface DeprecationItemDto {
  code: string;
  kind: string;
  target: string;
  since: string;
  sunsetAt: string;
  replacement: string;
  message: string;
  module?: string;
  source?: string;
  daysRemaining?: number;
  status?: string;
  hitCount?: number;
  lastCalledAt?: string | null;
}

export interface RollbackStepDto {
  order: number;
  title: string;
  detail: string;
  command?: string;
}

export interface RollbackGuideDto {
  targetType: UpgradeTargetType;
  targetName: string;
  fromVersion: string;
  toVersion: string;
  strategy: string;
  packageDowngradeSufficient: boolean;
  schemaImpactWarning?: string | null;
  steps: RollbackStepDto[];
  verificationCommands: string[];
}

export interface UpgradePreviewDto {
  targetType: UpgradeTargetType;
  targetName: string;
  currentVersion: string;
  targetVersion: string;
  bumpType: string;
  coreVersion: string;
  compatible: boolean;
  compatibilityReasons: string[];
  peerIssues: string[];
  canUpgrade: boolean;
  blockers: string[];
  warnings: string[];
  hasBreakingChanges: boolean;
  breakingChanges: string[];
  configChanges: Array<{
    key: string;
    action: string;
    required: boolean;
    defaultValue?: string;
    description?: string;
  }>;
  migrations: string[];
  migrationPreflightPassed: boolean;
  migrationPreflightSummary: string;
  packageUpdates: Record<string, string>;
  deprecations: DeprecationItemDto[];
  securityFixes: string[];
  rollbackGuide: RollbackGuideDto;
}

export interface UpgradeHistoryItemDto {
  id: number | string;
  upgradeCode: string;
  targetType: UpgradeTargetType;
  targetName: string;
  fromVersion: string;
  toVersion: string;
  mode: 'PREVIEW' | 'APPLIED' | 'FAILED';
  compatibilityStatus: string;
  hasBreakingChanges: boolean;
  hasMigrations: boolean;
  errorMessage?: string | null;
  executedBy: string;
  executedAt: string;
}

export type ProjectPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface ProjectFleetItemDto {
  projectCode: string;
  projectName: string;
  environment: string;
  repositoryUrl: string | null;
  ownerTeam: string | null;
  coreVersion: string;
  latestCoreVersion: string;
  moduleVersions: Record<string, string>;
  outdatedLevel: string;
  vulnerableCount: number;
  upgradePriority: ProjectPriority;
  advisories: string[];
  notes: string | null;
  lastReportedAt: string;
  isSelf?: boolean;
}

export interface ProjectFleetReportDto {
  totalProjects: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  vulnerableProjects: number;
  projects: ProjectFleetItemDto[];
}

export interface ReportProjectInput {
  projectCode: string;
  projectName: string;
  environment?: string;
  ownerTeam?: string | null;
  coreVersion: string;
  notes?: string | null;
}

export interface ReleaseGateDto {
  id: string;
  name: string;
  blocking: boolean;
  passed: boolean;
  detail: string;
}

export interface ReleaseScopeModuleDto {
  name: string;
  displayName: string;
  type: 'core' | 'project';
  version: string;
  track: string;
  requiredForV1: boolean;
  eligibleForStable: boolean;
  ownerTeam: string;
  ownerTier: string;
  compatibleWithCoreV1: boolean;
  openBlockerCount: number;
  rationale: string | null;
  exclusionReasons: string[];
}

export interface ReleaseReadinessDto {
  generatedAt: string;
  targetCoreVersion: string;
  releaseChannel: string;
  freezeDate: string;
  readyForStable: boolean;
  blockingFailures: string[];
  summary: {
    totalCoreModules: number;
    stableIncludedCount: number;
    optionalEnterpriseCount: number;
    excludedCount: number;
    sampleProjectModulesCount: number;
    gatesPassed: number;
    gatesTotal: number;
    openPilotBlockers: number;
    trackedProjects: number;
  };
  gates: ReleaseGateDto[];
  stableModules: ReleaseScopeModuleDto[];
  optionalModules: ReleaseScopeModuleDto[];
  excludedModules: ReleaseScopeModuleDto[];
  projectModules: ReleaseScopeModuleDto[];
}

export type PilotFeedbackSeverity = 'blocker' | 'major' | 'minor' | 'enhancement';
export type PilotFeedbackCategory = 'bug' | 'rbac' | 'integration' | 'performance' | 'ux' | 'ops' | 'docs';
export type PilotFeedbackStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'WONT_FIX';

export interface PilotFeedbackItemDto {
  id: number | string;
  feedbackCode: string;
  projectCode: string;
  moduleName: string | null;
  severity: PilotFeedbackSeverity;
  category: PilotFeedbackCategory;
  status: PilotFeedbackStatus;
  reporter: string;
  title: string;
  description: string | null;
  resolutionNote: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt?: string;
}

export interface PilotFeedbackListDto {
  total: number;
  openCount: number;
  inProgressCount: number;
  resolvedCount: number;
  wontFixCount: number;
  openBlockerCount: number;
  openMajorCount: number;
  items: PilotFeedbackItemDto[];
}

export interface CreatePilotFeedbackInput {
  projectCode: string;
  moduleName?: string | null;
  severity: PilotFeedbackSeverity;
  category: PilotFeedbackCategory;
  reporter: string;
  title: string;
  description?: string | null;
}

export interface UpdatePilotFeedbackInput {
  status: PilotFeedbackStatus;
  resolutionNote?: string | null;
  resolvedBy?: string | null;
}

// --- Dynamic DB Settings (Editable Runtime Config) ---
export type DynamicSettingValueType = 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'JSON';

export interface DynamicSettingGroupDto {
  id: number;
  code: string;
  module: string;
  name: string;
  description: string | null;
  labels?: Record<string, string> | null;
  descriptions?: Record<string, string> | null;
  sortOrder: number;
  settingCount: number;
}

export interface DynamicSettingItemDto {
  id: number;
  key: string;
  groupCode: string;
  module: string;
  namespace: string;
  name: string;
  description: string | null;
  labels?: Record<string, string> | null;
  descriptions?: Record<string, string> | null;
  valueType: number;
  valueTypeName: DynamicSettingValueType;
  value: unknown;
  globalValue: unknown;
  defaultValue: unknown;
  validationRules: Record<string, unknown> | null;
  isSensitive: boolean;
  isEncrypted: boolean;
  hasValue: boolean;
  allowUnitOverride: boolean;
  isSystem: boolean;
  sortOrder: number;
  resolvedSource: string;
  resolvedEnvironment: string;
  updatedAt: string;
}

export type { SystemInfoDto };
