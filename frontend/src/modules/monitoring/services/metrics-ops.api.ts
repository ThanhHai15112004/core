import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi, monitoringFetchApiWithMeta } from './monitoring-http';
import type {
  AlertEvaluationSummaryView,
  AlertEventActionInput,
  AlertEventView,
  AlertRuleTestResultView,
  AlertRuleView,
  CreateAlertRuleInput,
  ListAlertEventsParams,
  ListAlertRulesParams,
  MetricsDependenciesView,
  MetricsOverviewView,
  ModuleErrorMetricItem,
  PaginatedList,
  UpdateAlertRuleInput,
} from '../types/metrics-ops.types';

function buildRulesQuery(params: ListAlertRulesParams): string {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.metricKey) qs.set('metricKey', params.metricKey);
  if (params.severity) qs.set('severity', params.severity);
  if (params.isEnabled !== undefined) qs.set('isEnabled', String(params.isEnabled));
  if (params.search?.trim()) qs.set('search', params.search.trim());
  return qs.toString();
}

function buildEventsQuery(params: ListAlertEventsParams): string {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.status) qs.set('status', params.status);
  if (params.severity) qs.set('severity', params.severity);
  if (params.metricKey) qs.set('metricKey', params.metricKey);
  if (params.ruleCode?.trim()) qs.set('ruleCode', params.ruleCode.trim());
  if (params.search?.trim()) qs.set('search', params.search.trim());
  return qs.toString();
}

export const METRICS_OPS_KEYS = {
  all: ['monitoring', 'metrics-ops'] as const,
  overview: (range: string) => ['monitoring', 'metrics-ops', 'overview', range] as const,
  errorsByModule: (range: string) =>
    ['monitoring', 'metrics-ops', 'errors-by-module', range] as const,
  dependencies: (range: string) => ['monitoring', 'metrics-ops', 'dependencies', range] as const,
  rules: (params: ListAlertRulesParams) =>
    [
      'monitoring',
      'metrics-ops',
      'rules',
      params.page ?? 1,
      params.limit ?? 20,
      params.metricKey ?? 'all',
      params.severity ?? 'all',
      params.isEnabled === undefined ? 'all' : String(params.isEnabled),
      params.search ?? '',
    ] as const,
  events: (params: ListAlertEventsParams) =>
    [
      'monitoring',
      'metrics-ops',
      'events',
      params.page ?? 1,
      params.limit ?? 20,
      params.status ?? 'all',
      params.severity ?? 'all',
      params.metricKey ?? 'all',
      params.ruleCode ?? '',
      params.search ?? '',
    ] as const,
};

export const metricsOpsApi = {
  getOverview: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<MetricsOverviewView>(MONITORING_API_PATHS.OPS.METRICS.OVERVIEW(qs));
  },

  getErrorsByModule: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<ModuleErrorMetricItem[]>(
      MONITORING_API_PATHS.OPS.METRICS.ERRORS_BY_MODULE(qs),
    );
  },

  getDependencies: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<MetricsDependenciesView>(
      MONITORING_API_PATHS.OPS.METRICS.DEPENDENCIES(qs),
    );
  },

  listRules: (params: ListAlertRulesParams = {}): Promise<PaginatedList<AlertRuleView>> =>
    monitoringFetchApiWithMeta<AlertRuleView[]>(
      MONITORING_API_PATHS.OPS.METRICS.ALERT_RULES(buildRulesQuery(params)),
    ),

  createRule: (payload: CreateAlertRuleInput) =>
    monitoringFetchApi<AlertRuleView>(MONITORING_API_PATHS.OPS.METRICS.ALERT_RULES(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRule: (id: number, payload: UpdateAlertRuleInput) =>
    monitoringFetchApi<AlertRuleView>(MONITORING_API_PATHS.OPS.METRICS.ALERT_RULE_BY_ID(id), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteRule: (id: number) =>
    monitoringFetchApi<{ deleted: boolean }>(
      MONITORING_API_PATHS.OPS.METRICS.ALERT_RULE_BY_ID(id),
      { method: 'DELETE' },
    ),

  testRule: (id: number, dispatch = false) =>
    monitoringFetchApi<AlertRuleTestResultView>(
      MONITORING_API_PATHS.OPS.METRICS.ALERT_RULE_TEST(id),
      {
        method: 'POST',
        body: JSON.stringify({ dispatch }),
      },
    ),

  evaluateNow: () =>
    monitoringFetchApi<AlertEvaluationSummaryView>(
      MONITORING_API_PATHS.OPS.METRICS.ALERTS_EVALUATE,
      { method: 'POST', body: JSON.stringify({}) },
    ),

  listEvents: (params: ListAlertEventsParams = {}): Promise<PaginatedList<AlertEventView>> =>
    monitoringFetchApiWithMeta<AlertEventView[]>(
      MONITORING_API_PATHS.OPS.METRICS.ALERT_EVENTS(buildEventsQuery(params)),
    ),

  acknowledgeEvent: (id: number, payload: AlertEventActionInput = {}) =>
    monitoringFetchApi<AlertEventView>(MONITORING_API_PATHS.OPS.METRICS.ALERT_EVENT_ACK(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resolveEvent: (id: number, payload: AlertEventActionInput = {}) =>
    monitoringFetchApi<AlertEventView>(MONITORING_API_PATHS.OPS.METRICS.ALERT_EVENT_RESOLVE(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
