export type DeprecationKind = 'api' | 'feature' | 'config';

export interface ModuleDeprecationItem {
  readonly code: string;
  readonly kind: DeprecationKind;
  readonly target: string;
  readonly since: string;
  readonly sunsetAt: string;
  readonly replacement?: string | null | undefined;
  readonly message: string;
  readonly module?: string | undefined;
}

export interface ConfigChangeDiffItem {
  readonly key: string;
  readonly action: 'ADD' | 'MODIFY' | 'REMOVE' | 'DEPRECATE';
  readonly required?: boolean | undefined;
  readonly defaultValue?: string | null | undefined;
  readonly description: string;
}

export type UpgradeRollbackStrategy = 'CODE_ONLY' | 'EXPAND_COMPATIBLE' | 'BACKUP_RESTORE_REQUIRED';

export interface ModuleReleaseEntry {
  readonly version: string;
  readonly releasedAt: string;
  readonly compatibleCoreVersion: string;
  readonly peerModuleVersions?: Readonly<Record<string, string>> | undefined;
  readonly breakingChanges?: readonly string[] | undefined;
  readonly configChanges?: readonly ConfigChangeDiffItem[] | undefined;
  readonly migrations?: readonly string[] | undefined;
  readonly packageUpdates?: Readonly<Record<string, string>> | undefined;
  readonly deprecations?: readonly ModuleDeprecationItem[] | undefined;
  readonly rollbackStrategy?: UpgradeRollbackStrategy | undefined;
  readonly rollbackNotes?: readonly string[] | undefined;
  readonly changelog?: string | undefined;
}

export interface CoreReleaseEntry {
  readonly version: string;
  readonly releasedAt: string;
  readonly channel: 'stable' | 'rc' | 'lts';
  readonly eolAt?: string | null | undefined;
  readonly breakingChanges?: readonly string[] | undefined;
  readonly configChanges?: readonly ConfigChangeDiffItem[] | undefined;
  readonly migrations?: readonly string[] | undefined;
  readonly packageUpdates?: Readonly<Record<string, string>> | undefined;
  readonly deprecations?: readonly ModuleDeprecationItem[] | undefined;
  readonly rollbackStrategy?: UpgradeRollbackStrategy | undefined;
  readonly rollbackNotes?: readonly string[] | undefined;
  readonly changelog?: string | undefined;
}

export interface CompatibilityMatrixEntry {
  readonly coreVersionRange: string;
  readonly modules: Readonly<Record<string, string>>;
}

export interface SecurityAdvisoryEntry {
  readonly id: string;
  readonly targetType: 'CORE' | 'MODULE';
  readonly targetName: string;
  readonly affectedRange: string;
  readonly fixedVersion: string;
  readonly severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  readonly title: string;
  readonly description: string;
  readonly cve?: string | null | undefined;
}

export interface ModuleCatalogPackage {
  readonly latestVersion: string;
  readonly releases: readonly ModuleReleaseEntry[];
}

export type CoreV1ModuleTrack = 'stable' | 'optional-enterprise' | 'excluded';

export interface CoreV1ModuleReleasePolicy {
  readonly track: CoreV1ModuleTrack;
  readonly rationale?: string | undefined;
  readonly requiredForV1?: boolean | undefined;
}

export interface CoreV1ReleaseScopePolicy {
  readonly targetVersion: string;
  readonly releaseChannel: 'stable' | 'rc' | 'lts';
  readonly freezeDate?: string | undefined;
  readonly summary?: string | undefined;
  readonly modules: Readonly<Record<string, CoreV1ModuleReleasePolicy>>;
}

export type PilotFeedbackSeverity = 'blocker' | 'major' | 'minor' | 'enhancement';
export type PilotFeedbackStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'WONT_FIX';
export type PilotFeedbackCategory =
  | 'bug'
  | 'rbac'
  | 'integration'
  | 'performance'
  | 'ux'
  | 'ops'
  | 'docs';

export interface CoreReleaseCatalog {
  readonly schemaVersion: string;
  readonly generatedAt: string;
  readonly latestCoreVersion: string;
  readonly coreReleases: readonly CoreReleaseEntry[];
  readonly compatibilityMatrix: readonly CompatibilityMatrixEntry[];
  readonly modules: Readonly<Record<string, ModuleCatalogPackage>>;
  readonly securityAdvisories: readonly SecurityAdvisoryEntry[];
  readonly v1ReleaseScope?: CoreV1ReleaseScopePolicy | undefined;
}

export interface RollbackGuideStep {
  readonly order: number;
  readonly title: string;
  readonly detail: string;
  readonly command?: string | undefined;
}

export interface UpgradeRollbackGuide {
  readonly targetType: 'CORE' | 'MODULE';
  readonly targetName: string;
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly strategy: UpgradeRollbackStrategy;
  readonly packageDowngradeSufficient: boolean;
  readonly schemaImpactWarning: string;
  readonly steps: readonly RollbackGuideStep[];
  readonly verificationCommands: readonly string[];
}

export interface UpgradePreviewReport {
  readonly targetType: 'CORE' | 'MODULE';
  readonly targetName: string;
  readonly currentVersion: string;
  readonly targetVersion: string;
  readonly bumpType: string;
  readonly coreVersion: string;
  readonly compatible: boolean;
  readonly compatibilityReasons: readonly string[];
  readonly peerIssues: readonly string[];
  readonly canUpgrade: boolean;
  readonly blockers: readonly string[];
  readonly warnings: readonly string[];
  readonly hasBreakingChanges: boolean;
  readonly breakingChanges: readonly string[];
  readonly configChanges: readonly ConfigChangeDiffItem[];
  readonly migrations: readonly string[];
  readonly migrationPreflightPassed: boolean | null;
  readonly migrationPreflightSummary: string | null;
  readonly packageUpdates: Readonly<Record<string, string>>;
  readonly deprecations: readonly ModuleDeprecationItem[];
  readonly securityFixes: readonly SecurityAdvisoryEntry[];
  readonly rollbackGuide: UpgradeRollbackGuide;
}

export interface DeprecationStatusItem extends ModuleDeprecationItem {
  readonly source: 'runtime' | 'manifest' | 'catalog';
  readonly daysRemaining: number;
  readonly status: 'ACTIVE_WARNING' | 'SOON_SUNSET' | 'PAST_SUNSET';
  readonly hitCount: number;
  readonly lastCalledAt: string | null;
}

export type ProjectFleetOutdatedLevel =
  'UP_TO_DATE' | 'PATCH_BEHIND' | 'MINOR_BEHIND' | 'MAJOR_BEHIND' | 'EOL';

export type ProjectUpgradePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
