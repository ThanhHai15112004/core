import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  CircuitBreakerSnapshotDto,
  HttpClientAllCircuitsResetResultDto,
  HttpClientCircuitResetResultDto,
  HttpClientOpsConfigDto,
  HttpClientOpsOverviewDto,
  HttpClientRecentErrorDto,
  HttpClientServiceOverviewDto,
  ResilienceLayersSummaryDto,
} from '../types/http-client-ops.types';

export const HTTP_CLIENT_OPS_KEYS = {
  all: ['monitoring', 'http-client'] as const,
  overview: ['monitoring', 'http-client', 'overview'] as const,
  services: ['monitoring', 'http-client', 'services'] as const,
  circuits: ['monitoring', 'http-client', 'circuits'] as const,
  errors: (limit: number) => ['monitoring', 'http-client', 'errors', limit] as const,
  config: ['monitoring', 'http-client', 'config'] as const,
  resilience: ['monitoring', 'http-client', 'resilience'] as const,
};

export const httpClientOpsApi = {
  getOverview: () =>
    monitoringFetchApi<HttpClientOpsOverviewDto>(MONITORING_API_PATHS.OPS.HTTP_CLIENT.OVERVIEW),

  getServices: () =>
    monitoringFetchApi<HttpClientServiceOverviewDto[]>(MONITORING_API_PATHS.OPS.HTTP_CLIENT.SERVICES),

  getCircuits: () =>
    monitoringFetchApi<CircuitBreakerSnapshotDto[]>(MONITORING_API_PATHS.OPS.HTTP_CLIENT.CIRCUITS),

  getErrors: (limit = 20) => {
    const qs = new URLSearchParams({ limit: String(limit) }).toString();
    return monitoringFetchApi<HttpClientRecentErrorDto[]>(
      MONITORING_API_PATHS.OPS.HTTP_CLIENT.ERRORS(qs),
    );
  },

  getConfig: () =>
    monitoringFetchApi<HttpClientOpsConfigDto>(MONITORING_API_PATHS.OPS.HTTP_CLIENT.CONFIG),

  getResilience: () =>
    monitoringFetchApi<ResilienceLayersSummaryDto>(MONITORING_API_PATHS.OPS.HTTP_CLIENT.RESILIENCE),

  resetCircuit: (service: string) =>
    monitoringFetchApi<HttpClientCircuitResetResultDto>(
      MONITORING_API_PATHS.OPS.HTTP_CLIENT.CIRCUIT_RESET(service),
      { method: 'POST' },
    ),

  resetAllCircuits: () =>
    monitoringFetchApi<HttpClientAllCircuitsResetResultDto>(
      MONITORING_API_PATHS.OPS.HTTP_CLIENT.CIRCUITS_RESET_ALL,
      { method: 'POST' },
    ),
};
