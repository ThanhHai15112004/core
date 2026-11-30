export type PackageStatus = 'healthy' | 'warning' | 'error' | 'idle';

export type PackageCategory = 'cache' | 'queue' | 'logging' | 'database' | 'storage' | 'custom';

export interface PackageActionDescriptor {
  id: string;
  label: string;
  description?: string;
  isDanger?: boolean;
  paramsSchema?: Record<string, unknown>;
}

export interface PackageStatusReport {
  status: PackageStatus;
  summary: string;
  metrics: Record<string, string | number | boolean>;
}

export interface PackageSummary {
  packageId: string;
  displayName: string;
  category: PackageCategory;
  icon: string;
  statusReport: PackageStatusReport;
  actions: PackageActionDescriptor[];
}

export interface PackageActionResult {
  success: boolean;
  message: string;
  data?: unknown;
}

export interface InstalledModuleOwnership {
  team: string;
  teamName: string;
  primaryOwner: string;
  reviewers: string[];
  escalationChannel: string;
  reviewSla: string;
  tier: 'critical' | 'core' | 'standard' | 'experimental';
  source: 'manifest' | 'registry' | 'unassigned';
}

export interface InstalledModule {
  name: string;
  displayName: string;
  version: string;
  type: 'core' | 'project';
  category: string;
  description: string | null;
  status: 'enabled' | 'disabled';
  dependencies: string[];
  hasMigrations: boolean;
  tablesCount: number;
  ownership?: InstalledModuleOwnership;
}

export interface InstalledModulesResponse {
  summary: {
    total: number;
    enabled: number;
    disabled: number;
    core: number;
    project: number;
  };
  items: InstalledModule[];
}

export interface ModuleCompatibilityRow {
  name: string;
  displayName: string;
  type: 'core' | 'project';
  installedVersion: string;
  enabled: boolean;
  compatibleCoreRange: string;
  coreCompatible: boolean;
  peerCompatible: boolean;
  compatibilityStatus: 'COMPATIBLE' | 'INCOMPATIBLE' | 'PEER_CONFLICT';
  compatibilityReasons: string[];
  latestAvailableVersion: string | null;
  updateAvailable: boolean;
  bumpType: 'major' | 'minor' | 'patch' | 'prerelease' | 'none' | 'downgrade';
}

export interface CompatibilityMatrixReport {
  coreVersion: string;
  latestCoreVersion: string;
  releaseChannel: string;
  catalogVersion: string;
  compatibleCount: number;
  incompatibleCount: number;
  updatableCount: number;
  modules: ModuleCompatibilityRow[];
}

export interface UpgradeCheckItem {
  targetType: 'CORE' | 'MODULE';
  targetName: string;
  displayName: string;
  currentVersion: string;
  latestVersion: string;
  compatibleTargetVersion: string | null;
  bumpType: string;
  hasBreakingChanges: boolean;
  hasMigrations: boolean;
  changelog: string | null;
}

export interface UpdatesCheckReport {
  checkedAt: string;
  coreVersion: string;
  latestCoreVersion: string;
  coreUpdate: UpgradeCheckItem | null;
  moduleUpdates: UpgradeCheckItem[];
  upgradableCount: number;
  securityUpdateCount: number;
}

export interface UpgradeRollbackGuide {
  targetType: 'CORE' | 'MODULE';
  targetName: string;
  fromVersion: string;
  toVersion: string;
  strategy: 'CODE_ONLY' | 'EXPAND_COMPATIBLE' | 'BACKUP_RESTORE_REQUIRED';
  packageDowngradeSufficient: boolean;
  schemaImpactWarning: string;
  steps: { order: number; title: string; detail: string; command?: string }[];
  verificationCommands: string[];
}

export interface UpgradePreviewReport {
  targetType: 'CORE' | 'MODULE';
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
  configChanges: { key: string; action: string; defaultValue?: string | null; description: string }[];
  migrations: string[];
  migrationPreflightPassed: boolean | null;
  migrationPreflightSummary: string | null;
  packageUpdates: Record<string, string>;
  rollbackGuide: UpgradeRollbackGuide;
}

export interface DeprecationStatusItem {
  code: string;
  kind: 'api' | 'feature' | 'config';
  target: string;
  since: string;
  sunsetAt: string;
  replacement?: string | null;
  message: string;
  module?: string;
  source: 'runtime' | 'manifest' | 'catalog';
  daysRemaining: number;
  status: 'ACTIVE_WARNING' | 'SOON_SUNSET' | 'PAST_SUNSET';
  hitCount: number;
}

export interface ProjectFleetItem {
  projectCode: string;
  projectName: string;
  environment: string;
  ownerTeam: string | null;
  coreVersion: string;
  latestCoreVersion: string;
  outdatedLevel: 'UP_TO_DATE' | 'PATCH_BEHIND' | 'MINOR_BEHIND' | 'MAJOR_BEHIND' | 'EOL';
  vulnerableCount: number;
  upgradePriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  lastReportedAt: string;
  isSelf: boolean;
}

export interface ProjectFleetSummary {
  totalProjects: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  vulnerableProjects: number;
  projects: ProjectFleetItem[];
}
