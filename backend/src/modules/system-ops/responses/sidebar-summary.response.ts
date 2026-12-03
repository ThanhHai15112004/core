export interface SidebarSecretsSummaryDto {
  total: number;
  missing: number;
}

export interface SidebarUpdatesSummaryDto {
  upgradableCount: number;
  securityUpdateCount: number;
}

export interface SidebarPackagesSummaryDto {
  errorCount: number;
  warnCount: number;
}

export interface SidebarTrafficSummaryDto {
  errorRatePercent: number | null;
  errorRateWarnPercent: number;
  errorRateCritPercent: number;
  problemsCount: number;
  hasCriticalProblem: boolean;
}

export interface SidebarAlertsSummaryDto {
  total: number;
  critical: number;
  warning: number;
  info: number;
}

export interface SidebarIncidentsSummaryDto {
  openTotal: number;
  openP1P2: number;
  slaBreachedCount: number;
}

export interface SidebarBackupsSummaryDto {
  healthStatus: 'healthy' | 'warning' | 'critical' | 'unknown';
  failedRecords24h: number;
  latestDatabaseFailed: boolean;
  latestStorageFailed: boolean;
  stalePoliciesCount: number;
}

export interface SidebarDrSummaryDto {
  effectiveEnabled: boolean;
  activeSwitchMode: string | null;
  activeSite: string;
  healthStatus: string;
  rpoBreached: boolean;
  rtoBreached: boolean;
  drillOverdue: boolean;
}

export interface SidebarMessagingSummaryDto {
  healthStatus: string;
  deadLetter: number;
  balanceState: string;
  requiredFailures: number;
}

export interface SidebarResilienceSummaryDto {
  status: string;
  serviceCount: number;
  openCircuits: number;
  halfOpenCircuits: number;
  activeRetryStorms: number;
  hasCriticalStorm: boolean;
  errorRatePercent: number;
}

export interface SidebarWorkersSummaryDto {
  healthStatus: string;
  noConsumerCount: number;
  stalled: number;
  failed: number;
  ratesState: string | null;
}

export interface SidebarSchedulerSummaryDto {
  healthStatus: string;
  missedCount: number;
  failedToday: number;
  concentrationCount: number;
}

export interface SidebarJobsSummaryDto {
  status: string;
  stalled: number;
  failedNow: number;
  problemsCount: number;
}

export interface SidebarLogsSummaryDto {
  status: string;
  fatal: number;
  errors: number;
  hasDebugOverride: boolean;
}

export interface SidebarSummaryResponseDto {
  generatedAt: string;
  secrets: SidebarSecretsSummaryDto | null;
  updates: SidebarUpdatesSummaryDto | null;
  packages: SidebarPackagesSummaryDto | null;
  traffic: SidebarTrafficSummaryDto | null;
  alerts: SidebarAlertsSummaryDto | null;
  incidents: SidebarIncidentsSummaryDto | null;
  backups: SidebarBackupsSummaryDto | null;
  dr: SidebarDrSummaryDto | null;
  messaging: SidebarMessagingSummaryDto | null;
  resilience: SidebarResilienceSummaryDto | null;
  workers: SidebarWorkersSummaryDto | null;
  scheduler: SidebarSchedulerSummaryDto | null;
  jobs: SidebarJobsSummaryDto | null;
  logs: SidebarLogsSummaryDto | null;
}
