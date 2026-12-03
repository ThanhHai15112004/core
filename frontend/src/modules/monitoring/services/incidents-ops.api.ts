import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi, monitoringFetchApiWithMeta } from './monitoring-http';
import type {
  AlertOwnerMappingView,
  AssignIncidentOwnerInput,
  CreateOwnerMappingInput,
  CreateRunbookInput,
  IncidentDetailView,
  IncidentPostmortemView,
  IncidentRunbookView,
  IncidentSeverity,
  IncidentSeverityPolicyView,
  IncidentView,
  IncidentsOverviewView,
  ListIncidentsParams,
  ListOwnersParams,
  ListPostmortemsParams,
  ListRunbooksParams,
  ListSiemLogsParams,
  MitigateIncidentInput,
  ResolveIncidentInput,
  SiemDispatchLogView,
  TestSiemConnectionInput,
  UpdateOwnerMappingInput,
  UpdateRunbookInput,
  UpdateSeverityPolicyInput,
  UpsertPostmortemInput,
} from '../types/incidents-ops.types';

export const INCIDENTS_OPS_KEYS = {
  all: ['monitoring', 'incidents'] as const,
  overview: ['monitoring', 'incidents', 'overview'] as const,
  incidents: (params: ListIncidentsParams) => ['monitoring', 'incidents', 'list', params] as const,
  detail: (id: number) => ['monitoring', 'incidents', 'detail', id] as const,
  repeatedAlerts: ['monitoring', 'incidents', 'repeated-alerts'] as const,
  postmortems: (params: ListPostmortemsParams) =>
    ['monitoring', 'incidents', 'postmortems', params] as const,
  postmortem: (incidentId: number) =>
    ['monitoring', 'incidents', 'postmortem', incidentId] as const,
  policies: ['monitoring', 'incidents', 'policies'] as const,
  runbooks: (params: ListRunbooksParams) =>
    ['monitoring', 'incidents', 'runbooks', params] as const,
  owners: (params: ListOwnersParams) => ['monitoring', 'incidents', 'owners', params] as const,
  siemLogs: (params: ListSiemLogsParams) =>
    ['monitoring', 'incidents', 'siem-logs', params] as const,
};

function buildQs(params: Record<string, string | number | boolean | null | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== '') {
      qs.set(k, String(v));
    }
  }
  return qs.toString();
}

export const incidentsOpsApi = {
  getOverview: () =>
    monitoringFetchApi<IncidentsOverviewView>(MONITORING_API_PATHS.OPS.INCIDENTS.path('overview')),

  listIncidents: (params: ListIncidentsParams = {}) => {
    const qs = buildQs({
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      severity: params.severity,
      status: params.status,
      source: params.source,
      ownerUserId: params.ownerUserId,
      isRepeated: params.isRepeated,
      slaBreached: params.slaBreached,
      search: params.search,
    });
    return monitoringFetchApiWithMeta<IncidentView[]>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('', qs),
    );
  },

  getDetail: (id: number) =>
    monitoringFetchApi<IncidentDetailView>(MONITORING_API_PATHS.OPS.INCIDENTS.path(`${id}`)),

  listRepeatedAlerts: () =>
    monitoringFetchApi<IncidentView[]>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('repeated-alerts'),
    ),

  acknowledge: (id: number, note?: string | null) =>
    monitoringFetchApi<IncidentView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`${id}/acknowledge`),
      {
        method: 'POST',
        body: JSON.stringify(note ? { note } : {}),
      },
    ),

  mitigate: (id: number, input: MitigateIncidentInput) =>
    monitoringFetchApi<IncidentView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`${id}/mitigate`),
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    ),

  resolve: (id: number, input: ResolveIncidentInput) =>
    monitoringFetchApi<IncidentView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`${id}/resolve`),
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    ),

  close: (id: number, note?: string | null) =>
    monitoringFetchApi<IncidentView>(MONITORING_API_PATHS.OPS.INCIDENTS.path(`${id}/close`), {
      method: 'POST',
      body: JSON.stringify(note ? { note } : {}),
    }),

  assignOwner: (id: number, input: AssignIncidentOwnerInput) =>
    monitoringFetchApi<IncidentView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`${id}/assign-owner`),
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    ),

  listPostmortems: (params: ListPostmortemsParams = {}) => {
    const qs = buildQs({
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      status: params.status,
      search: params.search,
    });
    return monitoringFetchApiWithMeta<IncidentPostmortemView[]>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('postmortems', qs),
    );
  },

  getPostmortem: (incidentId: number) =>
    monitoringFetchApi<IncidentPostmortemView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`${incidentId}/postmortem`),
    ),

  upsertPostmortem: (incidentId: number, input: UpsertPostmortemInput) =>
    monitoringFetchApi<IncidentPostmortemView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`${incidentId}/postmortem`),
      {
        method: 'PUT',
        body: JSON.stringify(input),
      },
    ),

  publishPostmortem: (incidentId: number) =>
    monitoringFetchApi<IncidentPostmortemView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`${incidentId}/postmortem/publish`),
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
    ),

  listPolicies: () =>
    monitoringFetchApi<IncidentSeverityPolicyView[]>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('policies'),
    ),

  updatePolicy: (severity: IncidentSeverity, input: UpdateSeverityPolicyInput) =>
    monitoringFetchApi<IncidentSeverityPolicyView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`policies/${encodeURIComponent(severity)}`),
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    ),

  listRunbooks: (params: ListRunbooksParams = {}) => {
    const qs = buildQs({
      page: params.page ?? 1,
      limit: params.limit ?? 50,
      alertCode: params.alertCode,
      severity: params.severity,
      isActive: params.isActive,
      search: params.search,
    });
    return monitoringFetchApiWithMeta<IncidentRunbookView[]>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('runbooks', qs),
    );
  },

  createRunbook: (input: CreateRunbookInput) =>
    monitoringFetchApi<IncidentRunbookView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('runbooks'),
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    ),

  updateRunbook: (id: number, input: UpdateRunbookInput) =>
    monitoringFetchApi<IncidentRunbookView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`runbooks/${id}`),
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    ),

  deleteRunbook: (id: number) =>
    monitoringFetchApi<{ deleted: true; id: number }>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`runbooks/${id}`),
      {
        method: 'DELETE',
      },
    ),

  listOwners: (params: ListOwnersParams = {}) => {
    const qs = buildQs({
      page: params.page ?? 1,
      limit: params.limit ?? 50,
      source: params.source,
      severity: params.severity,
      ownerUserId: params.ownerUserId,
      isEnabled: params.isEnabled,
      search: params.search,
    });
    return monitoringFetchApiWithMeta<AlertOwnerMappingView[]>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('owners', qs),
    );
  },

  createOwner: (input: CreateOwnerMappingInput) =>
    monitoringFetchApi<AlertOwnerMappingView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('owners'),
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    ),

  updateOwner: (id: number, input: UpdateOwnerMappingInput) =>
    monitoringFetchApi<AlertOwnerMappingView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`owners/${id}`),
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    ),

  deleteOwner: (id: number) =>
    monitoringFetchApi<{ deleted: true; id: number }>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path(`owners/${id}`),
      {
        method: 'DELETE',
      },
    ),

  listSiemLogs: (params: ListSiemLogsParams = {}) => {
    const qs = buildQs({
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      status: params.status,
      eventType: params.eventType,
      search: params.search,
    });
    return monitoringFetchApiWithMeta<SiemDispatchLogView[]>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('siem/logs', qs),
    );
  },

  testSiemConnection: (input: TestSiemConnectionInput = {}) =>
    monitoringFetchApi<SiemDispatchLogView>(
      MONITORING_API_PATHS.OPS.INCIDENTS.path('siem/test'),
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    ),
};
