import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { MONITORING_KEYS } from '../context/monitoring-context';
import { monitoringFetchApi } from './monitoring-http';
import type {
  AutoscalingHpaDto,
  AutoscalingHpaQuery,
  AutoscalingOverviewDto,
  AutoscalingSimulateInput,
  AutoscalingSimulateResultDto,
  RuntimeCommandDto,
  RuntimeDetailDto,
  RuntimeEventDto,
  RuntimeLogDto,
  RuntimeLogLevel,
  RuntimeSeriesDto,
  RuntimesOverviewDto,
} from '../types/runtimes.types';

export const RUNTIMES_KEYS = {
  all: ['monitoring', 'runtimes-module'] as const,
  overview: MONITORING_KEYS.runtimes,
  metricsAll: MONITORING_KEYS.runtimeMetrics,
  events: (runtime: string, limit: number) =>
    ['monitoring', 'runtimes-module', 'events', runtime || 'all', limit] as const,
  detail: (runtimeId: string) => ['monitoring', 'runtimes-module', 'detail', runtimeId] as const,
  metrics: (runtimeId: string, range: string) =>
    ['monitoring', 'runtimes-module', 'metrics', runtimeId, range] as const,
  logs: (runtimeId: string, level: string, limit: number) =>
    ['monitoring', 'runtimes-module', 'logs', runtimeId, level || 'all', limit] as const,
  command: (commandId: string) => ['monitoring', 'runtimes-module', 'command', commandId] as const,
  autoscaling: ['monitoring', 'runtimes-module', 'autoscaling'] as const,
  hpaAll: ['monitoring', 'runtimes-module', 'hpa'] as const,
  hpa: (target: string, namespace: string, deploymentName: string) =>
    ['monitoring', 'runtimes-module', 'hpa', target, namespace, deploymentName] as const,
};

export const runtimesApi = {
  getOverview: () =>
    monitoringFetchApi<RuntimesOverviewDto>(MONITORING_API_PATHS.OPS.RUNTIMES.LIST),

  getAllMetrics: (range: string) =>
    monitoringFetchApi<RuntimeSeriesDto>(MONITORING_API_PATHS.OPS.RUNTIMES.METRICS_ALL(range)),

  getEvents: (params?: { runtime?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.runtime) qs.set('runtime', params.runtime);
    if (params?.limit !== undefined) qs.set('limit', String(params.limit));
    return monitoringFetchApi<RuntimeEventDto[]>(MONITORING_API_PATHS.OPS.RUNTIMES.EVENTS(qs.toString()));
  },

  getDetail: (runtimeId: string) =>
    monitoringFetchApi<RuntimeDetailDto>(MONITORING_API_PATHS.OPS.RUNTIMES.DETAIL(runtimeId)),

  getMetrics: (runtimeId: string, range: string) =>
    monitoringFetchApi<RuntimeSeriesDto>(MONITORING_API_PATHS.OPS.RUNTIMES.METRICS(runtimeId, range)),

  getLogs: (runtimeId: string, params?: { limit?: number; level?: RuntimeLogLevel }) => {
    const qs = new URLSearchParams();
    if (params?.limit !== undefined) qs.set('limit', String(params.limit));
    if (params?.level) qs.set('level', params.level);
    return monitoringFetchApi<RuntimeLogDto[]>(MONITORING_API_PATHS.OPS.RUNTIMES.LOGS(runtimeId, qs.toString()));
  },

  getCommand: (commandId: string) =>
    monitoringFetchApi<RuntimeCommandDto>(MONITORING_API_PATHS.OPS.RUNTIMES.COMMAND(commandId)),

  startRuntime: (runtimeId: string) =>
    monitoringFetchApi<RuntimeCommandDto>(MONITORING_API_PATHS.OPS.RUNTIMES.START(runtimeId), {
      method: 'POST',
    }),

  stopRuntime: (runtimeId: string) =>
    monitoringFetchApi<RuntimeCommandDto>(MONITORING_API_PATHS.OPS.RUNTIMES.STOP(runtimeId), {
      method: 'POST',
      body: JSON.stringify({ confirm: 'STOP' }),
    }),

  getAutoscaling: () =>
    monitoringFetchApi<AutoscalingOverviewDto>(MONITORING_API_PATHS.OPS.RUNTIMES.AUTOSCALING),

  simulateAutoscaling: (payload: AutoscalingSimulateInput) =>
    monitoringFetchApi<AutoscalingSimulateResultDto>(MONITORING_API_PATHS.OPS.RUNTIMES.AUTOSCALING_SIMULATE, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAutoscalingHpa: (query: AutoscalingHpaQuery) => {
    const qs = new URLSearchParams({ target: query.target });
    if (query.namespace?.trim()) qs.set('namespace', query.namespace.trim());
    if (query.deploymentName?.trim()) qs.set('deploymentName', query.deploymentName.trim());
    return monitoringFetchApi<AutoscalingHpaDto>(MONITORING_API_PATHS.OPS.RUNTIMES.AUTOSCALING_HPA(qs.toString()));
  },
};
