import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  CacheClientsDto,
  CacheConfigDto,
  CacheErrorsDto,
  CacheKeysDto,
  CacheMemoryDto,
  CacheMetric,
  CacheMetricsDto,
  CacheNamespacesDto,
  CacheOverviewDto,
  FlushImpactDto,
  KeyDetailDto,
  NamespaceDetailDto,
  PingResultDto,
  ScanKeysParams,
} from '../types/cache-ops.types';

export const CACHE_OPS_KEYS = {
  all: ['monitoring', 'cache-ops'] as const,
  overview: (range: string) => ['monitoring', 'cache-ops', 'overview', range] as const,
  metrics: (range: string, metric: CacheMetric) =>
    ['monitoring', 'cache-ops', 'metrics', range, metric] as const,
  namespaces: ['monitoring', 'cache-ops', 'namespaces'] as const,
  namespaceDetail: (name: string) => ['monitoring', 'cache-ops', 'namespace-detail', name] as const,
  memory: ['monitoring', 'cache-ops', 'memory'] as const,
  keyDetail: (key: string) => ['monitoring', 'cache-ops', 'key-detail', key] as const,
  clients: ['monitoring', 'cache-ops', 'clients'] as const,
  errors: (range: string) => ['monitoring', 'cache-ops', 'errors', range] as const,
  config: ['monitoring', 'cache-ops', 'config'] as const,
  flushImpact: ['monitoring', 'cache-ops', 'flush-impact'] as const,
};

export const cacheOpsApi = {
  getOverview: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<CacheOverviewDto>(MONITORING_API_PATHS.OPS.CACHE.OVERVIEW(qs));
  },

  getMetrics: (range: string, metric: CacheMetric) => {
    const qs = new URLSearchParams({ range, metric }).toString();
    return monitoringFetchApi<CacheMetricsDto>(MONITORING_API_PATHS.OPS.CACHE.METRICS(qs));
  },

  getNamespaces: () =>
    monitoringFetchApi<CacheNamespacesDto>(MONITORING_API_PATHS.OPS.CACHE.NAMESPACES),

  getNamespaceDetail: (name: string) =>
    monitoringFetchApi<NamespaceDetailDto>(MONITORING_API_PATHS.OPS.CACHE.NAMESPACE_DETAIL(name)),

  clearNamespace: (name: string) =>
    monitoringFetchApi<{ deleted: number }>(
      MONITORING_API_PATHS.OPS.CACHE.NAMESPACE_CLEAR(name),
      {
        method: 'POST',
        body: JSON.stringify({ confirm: name }),
      },
    ),

  scanKeys: (params: ScanKeysParams = {}) => {
    const qs = new URLSearchParams();
    if (params.match) qs.set('match', params.match);
    if (params.type) qs.set('type', params.type);
    if (params.ttl) qs.set('ttl', params.ttl);
    if (params.namespace) qs.set('namespace', params.namespace);
    qs.set('cursor', params.cursor ?? '0');
    qs.set('count', String(params.count ?? 100));
    return monitoringFetchApi<CacheKeysDto>(MONITORING_API_PATHS.OPS.CACHE.KEYS(qs.toString()));
  },

  getKeyDetail: (key: string) => {
    const qs = new URLSearchParams({ key }).toString();
    return monitoringFetchApi<KeyDetailDto>(MONITORING_API_PATHS.OPS.CACHE.KEY_DETAIL(qs));
  },

  deleteKey: (key: string) => {
    const qs = new URLSearchParams({ key }).toString();
    return monitoringFetchApi<{ deleted: boolean }>(MONITORING_API_PATHS.OPS.CACHE.KEYS(qs), {
      method: 'DELETE',
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
  },

  getMemory: () => monitoringFetchApi<CacheMemoryDto>(MONITORING_API_PATHS.OPS.CACHE.MEMORY),

  getClients: () => monitoringFetchApi<CacheClientsDto>(MONITORING_API_PATHS.OPS.CACHE.CLIENTS),

  getErrors: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<CacheErrorsDto>(MONITORING_API_PATHS.OPS.CACHE.ERRORS(qs));
  },

  getConfig: () => monitoringFetchApi<CacheConfigDto>(MONITORING_API_PATHS.OPS.CACHE.CONFIG),

  getFlushImpact: () =>
    monitoringFetchApi<FlushImpactDto>(MONITORING_API_PATHS.OPS.CACHE.FLUSH_IMPACT),

  flush: () =>
    monitoringFetchApi<{ deleted: number }>(MONITORING_API_PATHS.OPS.CACHE.FLUSH, {
      method: 'POST',
      body: JSON.stringify({ confirm: 'FLUSH CACHE' }),
    }),

  ping: () =>
    monitoringFetchApi<PingResultDto>(MONITORING_API_PATHS.OPS.CACHE.PING, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
};
