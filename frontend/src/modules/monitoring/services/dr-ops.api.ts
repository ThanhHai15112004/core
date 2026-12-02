import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi, monitoringFetchApiWithMeta } from './monitoring-http';
import type {
  AbortDrSwitchInput,
  CompleteDrSwitchInput,
  DrDrillView,
  DrOverviewView,
  DrProfileView,
  DrReconciliationReportView,
  DrRunbookView,
  DrSwitchExecutionView,
  DrSyncRunView,
  InitiateDrSwitchInput,
  ListDrDrillsParams,
  ListDrReconciliationsParams,
  ListDrSwitchesParams,
  ListDrSyncRunsParams,
  RunDrDrillInput,
  RunDrReconciliationInput,
  RunDrSyncInput,
  UpdateDrChecklistStepInput,
  UpdateDrProfileInput,
} from '../types/dr-ops.types';

const LONG_DR_OP_TIMEOUT_MS = 120_000;

export const DR_OPS_KEYS = {
  all: ['monitoring', 'dr'] as const,
  overview: ['monitoring', 'dr', 'overview'] as const,
  profile: ['monitoring', 'dr', 'profile'] as const,
  syncRuns: (params: ListDrSyncRunsParams) => ['monitoring', 'dr', 'syncRuns', params] as const,
  switches: (params: ListDrSwitchesParams) => ['monitoring', 'dr', 'switches', params] as const,
  switchDetail: (id: number) => ['monitoring', 'dr', 'switch', id] as const,
  reconciliations: (params: ListDrReconciliationsParams) =>
    ['monitoring', 'dr', 'reconciliations', params] as const,
  drills: (params: ListDrDrillsParams) => ['monitoring', 'dr', 'drills', params] as const,
  runbook: ['monitoring', 'dr', 'runbook'] as const,
};

export const drOpsApi = {
  getOverview: () => monitoringFetchApi<DrOverviewView>(MONITORING_API_PATHS.OPS.DR.OVERVIEW),

  getProfile: () => monitoringFetchApi<DrProfileView>(MONITORING_API_PATHS.OPS.DR.PROFILE),

  updateProfile: (input: UpdateDrProfileInput) =>
    monitoringFetchApi<DrProfileView>(MONITORING_API_PATHS.OPS.DR.PROFILE, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  listSyncRuns: (params: ListDrSyncRunsParams = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.scope) qs.set('scope', params.scope);
    if (params.status) qs.set('status', params.status);
    return monitoringFetchApiWithMeta<DrSyncRunView[]>(
      MONITORING_API_PATHS.OPS.DR.SYNC_RUNS(qs.toString()),
    );
  },

  runSync: (input: RunDrSyncInput = { scope: 'FULL' }) =>
    monitoringFetchApi<DrSyncRunView>(MONITORING_API_PATHS.OPS.DR.SYNC_RUN, {
      method: 'POST',
      body: JSON.stringify(input),
      timeoutMs: LONG_DR_OP_TIMEOUT_MS,
    }),

  listSwitches: (params: ListDrSwitchesParams = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.direction) qs.set('direction', params.direction);
    if (params.status) qs.set('status', params.status);
    return monitoringFetchApiWithMeta<DrSwitchExecutionView[]>(
      MONITORING_API_PATHS.OPS.DR.SWITCHES(qs.toString()),
    );
  },

  getSwitch: (id: number) =>
    monitoringFetchApi<DrSwitchExecutionView>(MONITORING_API_PATHS.OPS.DR.SWITCH_BY_ID(id)),

  initiateFailover: (input: InitiateDrSwitchInput) =>
    monitoringFetchApi<DrSwitchExecutionView>(MONITORING_API_PATHS.OPS.DR.SWITCH_FAILOVER, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  initiateFailback: (input: InitiateDrSwitchInput) =>
    monitoringFetchApi<DrSwitchExecutionView>(MONITORING_API_PATHS.OPS.DR.SWITCH_FAILBACK, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateChecklistStep: (id: number, stepKey: string, input: UpdateDrChecklistStepInput) =>
    monitoringFetchApi<DrSwitchExecutionView>(
      MONITORING_API_PATHS.OPS.DR.SWITCH_CHECKLIST_STEP(id, stepKey),
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    ),

  completeSwitch: (id: number, input: CompleteDrSwitchInput = {}) =>
    monitoringFetchApi<DrSwitchExecutionView>(MONITORING_API_PATHS.OPS.DR.SWITCH_COMPLETE(id), {
      method: 'POST',
      body: JSON.stringify(input),
      timeoutMs: LONG_DR_OP_TIMEOUT_MS,
    }),

  abortSwitch: (id: number, input: AbortDrSwitchInput) =>
    monitoringFetchApi<DrSwitchExecutionView>(MONITORING_API_PATHS.OPS.DR.SWITCH_ABORT(id), {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  listReconciliations: (params: ListDrReconciliationsParams = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.scope) qs.set('scope', params.scope);
    if (params.status) qs.set('status', params.status);
    return monitoringFetchApiWithMeta<DrReconciliationReportView[]>(
      MONITORING_API_PATHS.OPS.DR.RECONCILIATIONS(qs.toString()),
    );
  },

  runReconciliation: (input: RunDrReconciliationInput = { scope: 'FULL' }) =>
    monitoringFetchApi<DrReconciliationReportView>(
      MONITORING_API_PATHS.OPS.DR.RECONCILIATION_RUN,
      {
        method: 'POST',
        body: JSON.stringify(input),
        timeoutMs: LONG_DR_OP_TIMEOUT_MS,
      },
    ),

  listDrills: (params: ListDrDrillsParams = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.drillType) qs.set('drillType', params.drillType);
    if (params.status) qs.set('status', params.status);
    return monitoringFetchApiWithMeta<DrDrillView[]>(
      MONITORING_API_PATHS.OPS.DR.DRILLS(qs.toString()),
    );
  },

  runDrill: (input: RunDrDrillInput = {}) =>
    monitoringFetchApi<DrDrillView>(MONITORING_API_PATHS.OPS.DR.DRILL_RUN, {
      method: 'POST',
      body: JSON.stringify(input),
      timeoutMs: LONG_DR_OP_TIMEOUT_MS,
    }),

  getRunbook: () => monitoringFetchApi<DrRunbookView>(MONITORING_API_PATHS.OPS.DR.RUNBOOK),
};
