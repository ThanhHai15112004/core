import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi, monitoringProbeApi } from './monitoring-http';
import type {
  DetailedHealthCheckResult,
  HealthCheckResult,
  LivenessCheckResult,
  PublicHealthCheckResult,
  ReadinessCheckResult,
} from '../types/health.types';

export const HEALTH_KEYS = {
  all: ['monitoring', 'health'] as const,
  check: ['monitoring', 'health', 'check'] as const,
  live: ['monitoring', 'health', 'live'] as const,
  ready: ['monitoring', 'health', 'ready'] as const,
  details: ['monitoring', 'health', 'details'] as const,
};

export const DEFAULT_PROBE_PATHS = [
  { path: MONITORING_API_PATHS.HEALTH_ENDPOINTS.CHECK, descKey: 'mon.health.probes.descCheck' },
  { path: MONITORING_API_PATHS.HEALTH_ENDPOINTS.LIVE, descKey: 'mon.health.probes.descLive' },
  { path: MONITORING_API_PATHS.HEALTH_ENDPOINTS.READY, descKey: 'mon.health.probes.descReady' },
] as const;

export const healthApi = {
  probeCheck: () =>
    monitoringProbeApi<HealthCheckResult | PublicHealthCheckResult>(
      MONITORING_API_PATHS.HEALTH_ENDPOINTS.CHECK,
    ),
  probeLive: () =>
    monitoringProbeApi<LivenessCheckResult>(MONITORING_API_PATHS.HEALTH_ENDPOINTS.LIVE, {
      public: true,
    }),
  probeReady: () =>
    monitoringProbeApi<ReadinessCheckResult>(MONITORING_API_PATHS.HEALTH_ENDPOINTS.READY),
  getDetails: () =>
    monitoringFetchApi<DetailedHealthCheckResult>(MONITORING_API_PATHS.HEALTH_ENDPOINTS.DETAILS),
};
