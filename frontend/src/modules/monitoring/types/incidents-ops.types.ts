export type IncidentSeverity = 'P1' | 'P2' | 'P3' | 'P4';

export type IncidentStatus =
  | 'OPEN'
  | 'ACKNOWLEDGED'
  | 'MITIGATED'
  | 'RESOLVED'
  | 'CLOSED';

export type IncidentSource = 'SIEM' | 'METRICS' | 'MANUAL';

export type SiemDriver = 'internal_log' | 'webhook' | 'splunk_hec' | 'elastic';

export type SiemDispatchStatus = 'SENT' | 'FAILED' | 'SKIPPED';

export type PostmortemStatus = 'DRAFT' | 'PUBLISHED';

export type PreventiveActionStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE';

export const INCIDENTS_SETTING_KEYS = {
  DEFAULT_OWNER_USER_ID: 'incidents.default_owner_user_id',
  DEDUP_WINDOW_MINUTES: 'incidents.dedup_window_minutes',
  SIEM_ENABLED: 'siem.enabled',
  SIEM_DRIVER: 'siem.driver',
  SIEM_ENDPOINT: 'siem.endpoint',
  SIEM_AUTH_TOKEN: 'siem.auth_token',
} as const;

export const ALL_INCIDENT_SEVERITIES: readonly IncidentSeverity[] = ['P1', 'P2', 'P3', 'P4'];
export const ALL_INCIDENT_STATUSES: readonly IncidentStatus[] = [
  'OPEN',
  'ACKNOWLEDGED',
  'MITIGATED',
  'RESOLVED',
  'CLOSED',
];
export const ALL_INCIDENT_SOURCES: readonly IncidentSource[] = ['SIEM', 'METRICS', 'MANUAL'];
export const ALL_SIEM_DRIVERS: readonly SiemDriver[] = [
  'internal_log',
  'webhook',
  'splunk_hec',
  'elastic',
];

export interface IncidentTimelineEntry {
  readonly at: string;
  readonly action: string;
  readonly actorUserId: number | null;
  readonly note?: string | null;
  readonly metadata?: Record<string, unknown> | null;
}

export interface PreventiveActionItem {
  readonly id: string;
  readonly title: string;
  readonly ownerUserId?: number | null;
  readonly dueDate?: string | null;
  readonly status: PreventiveActionStatus;
}

export interface IncidentSeverityPolicyView {
  readonly id: number;
  readonly severity: IncidentSeverity;
  readonly name: string;
  readonly description: string | null;
  readonly responseSlaMinutes: number;
  readonly resolutionSlaMinutes: number;
  readonly autoEscalate: boolean;
  readonly isSystem: boolean;
  readonly updatedAt: string;
}

export interface IncidentRunbookView {
  readonly id: number;
  readonly code: string;
  readonly title: string;
  readonly description: string | null;
  readonly alertCode: string | null;
  readonly defaultSeverity: IncidentSeverity;
  readonly triageSteps: string[];
  readonly mitigationSteps: string[];
  readonly verificationSteps: string[];
  readonly isActive: boolean;
  readonly isSystem: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AlertOwnerMappingView {
  readonly id: number;
  readonly alertCode: string;
  readonly alertName: string;
  readonly source: IncidentSource;
  readonly defaultSeverity: IncidentSeverity;
  readonly ownerUserId: number;
  readonly backupOwnerUserId: number | null;
  readonly runbookId: number | null;
  readonly notifyChannels: string[];
  readonly isEnabled: boolean;
  readonly isSystem: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface IncidentView {
  readonly id: number;
  readonly incidentCode: string;
  readonly title: string;
  readonly description: string | null;
  readonly source: IncidentSource;
  readonly alertCode: string;
  readonly fingerprint: string;
  readonly severity: IncidentSeverity;
  readonly status: IncidentStatus;
  readonly ownerUserId: number;
  readonly runbookId: number | null;
  readonly occurrenceCount: number;
  readonly suppressedCount: number;
  readonly isRepeated: boolean;
  readonly firstSeenAt: string;
  readonly lastSeenAt: string;
  readonly slaDueAt: string | null;
  readonly slaBreached: boolean;
  readonly acknowledgedAt: string | null;
  readonly acknowledgedBy: number | null;
  readonly mitigatedAt: string | null;
  readonly mitigatedBy: number | null;
  readonly resolvedAt: string | null;
  readonly resolvedBy: number | null;
  readonly recoverySeconds: number | null;
  readonly rootCause: string | null;
  readonly mitigationSummary: string | null;
  readonly resolutionNote: string | null;
  readonly metadata: Record<string, unknown> | null;
  readonly timeline: IncidentTimelineEntry[];
  readonly siemDeliveryStatus: Record<string, unknown> | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface IncidentPostmortemView {
  readonly id: number;
  readonly incidentId: number;
  readonly incidentCode: string;
  readonly title: string;
  readonly summary: string;
  readonly impactSummary: string | null;
  readonly rootCauseAnalysis: string;
  readonly lessonsLearned: string;
  readonly preventiveActions: PreventiveActionItem[];
  readonly status: PostmortemStatus;
  readonly authorId: number | null;
  readonly publishedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface IncidentDetailView extends IncidentView {
  readonly runbook: IncidentRunbookView | null;
  readonly postmortem: IncidentPostmortemView | null;
}

export interface SiemDispatchLogView {
  readonly id: number;
  readonly eventType: string;
  readonly alertCode: string | null;
  readonly severity: string;
  readonly driver: SiemDriver | string;
  readonly destination: string;
  readonly status: SiemDispatchStatus;
  readonly httpStatus: number | null;
  readonly attemptCount: number;
  readonly errorMessage: string | null;
  readonly payload: Record<string, unknown> | null;
  readonly incidentId: number | null;
  readonly actorUserId: number | null;
  readonly ipAddress: string | null;
  readonly dispatchedAt: string;
}

export interface IncidentsOverviewView {
  readonly openTotal: number;
  readonly openBySeverity: Readonly<Record<IncidentSeverity, number>>;
  readonly slaBreachedCount: number;
  readonly repeatedIncidentsCount: number;
  readonly totalSuppressedAlerts: number;
  readonly avgRecoverySeconds: number | null;
  readonly siem: {
    readonly enabled: boolean;
    readonly driver: SiemDriver;
    readonly endpointMasked: string | null;
    readonly sentLast24h: number;
    readonly failedLast24h: number;
  };
}

export interface ListIncidentsParams {
  page?: number;
  limit?: number;
  severity?: IncidentSeverity | null;
  status?: IncidentStatus | null;
  source?: IncidentSource | null;
  ownerUserId?: number | null;
  isRepeated?: boolean | null;
  slaBreached?: boolean | null;
  search?: string | null;
}

export interface ListPostmortemsParams {
  page?: number;
  limit?: number;
  status?: PostmortemStatus | null;
  search?: string | null;
}

export interface ListRunbooksParams {
  page?: number;
  limit?: number;
  alertCode?: string | null;
  severity?: IncidentSeverity | null;
  isActive?: boolean | null;
  search?: string | null;
}

export interface ListOwnersParams {
  page?: number;
  limit?: number;
  source?: IncidentSource | null;
  severity?: IncidentSeverity | null;
  ownerUserId?: number | null;
  isEnabled?: boolean | null;
  search?: string | null;
}

export interface ListSiemLogsParams {
  page?: number;
  limit?: number;
  status?: SiemDispatchStatus | null;
  eventType?: string | null;
  search?: string | null;
}

export interface UpdateSeverityPolicyInput {
  name?: string;
  description?: string | null;
  responseSlaMinutes?: number;
  resolutionSlaMinutes?: number;
  autoEscalate?: boolean;
}

export interface CreateRunbookInput {
  code: string;
  title: string;
  description?: string | null;
  alertCode?: string | null;
  defaultSeverity: IncidentSeverity;
  triageSteps: string[];
  mitigationSteps: string[];
  verificationSteps?: string[];
  isActive?: boolean;
}

export interface UpdateRunbookInput {
  title?: string;
  description?: string | null;
  alertCode?: string | null;
  defaultSeverity?: IncidentSeverity;
  triageSteps?: string[];
  mitigationSteps?: string[];
  verificationSteps?: string[];
  isActive?: boolean;
}

export interface CreateOwnerMappingInput {
  alertCode: string;
  alertName: string;
  source: IncidentSource;
  defaultSeverity: IncidentSeverity;
  ownerUserId: number;
  backupOwnerUserId?: number | null;
  runbookId?: number | null;
  notifyChannels?: string[];
  isEnabled?: boolean;
}

export interface UpdateOwnerMappingInput {
  alertName?: string;
  source?: IncidentSource;
  defaultSeverity?: IncidentSeverity;
  ownerUserId?: number;
  backupOwnerUserId?: number | null;
  runbookId?: number | null;
  notifyChannels?: string[];
  isEnabled?: boolean;
}

export interface UpsertPostmortemInput {
  title: string;
  summary: string;
  impactSummary?: string | null;
  rootCauseAnalysis: string;
  lessonsLearned: string;
  preventiveActions: Array<{
    id?: string;
    title: string;
    ownerUserId?: number | null;
    dueDate?: string | null;
    status: PreventiveActionStatus;
  }>;
}

export interface TestSiemConnectionInput {
  driver?: SiemDriver;
  endpoint?: string;
  authToken?: string;
}

export interface MitigateIncidentInput {
  mitigationSummary: string;
}

export interface ResolveIncidentInput {
  rootCause: string;
  mitigationSummary: string;
  resolutionNote?: string;
}

export interface AssignIncidentOwnerInput {
  ownerUserId: number;
  note?: string;
}
