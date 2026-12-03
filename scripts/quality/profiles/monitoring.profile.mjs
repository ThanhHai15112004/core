import { clampScore, round1, scoreHigherIsBetter, scoreLowerIsBetter } from '../lib/scoring.mjs';

const QUIET_NOISE_PATHS = ['/health', '/metrics', '/favicon.ico'];
const BOOTSTRAP_SPAM_MODULES = new Set(['RouterExplorer', 'InstanceLoader', 'RoutesResolver']);

/**
 * Quality Evaluation Profile for the Monitoring & DevOps Console (`frontend/src/modules/monitoring`).
 */
export default {
  id: 'monitoring',
  name: 'System Monitoring & DevOps Console',
  description: 'Full 23-route DevOps UI, /ops/* observability APIs, bundle budgets, RBAC, and log stream hygiene.',
  apiPrefix: '/api/v1',
  customSectionTitle: 'Log Stream & Data Hygiene',
  criteriaWeights: {
    apiPerformance: 25,
    pageLoad: 25,
    security: 20,
    bundleBudget: 10,
    codeHygiene: 10,
    custom: 10,
  },
  auth: {
    loginPath: '/auth/login',
    logoutPath: '/auth/logout',
    storageKeys: {
      accessToken: 'core_monitoring_access_token',
      refreshToken: 'core_monitoring_refresh_token',
    },
  },
  authGuardCheck: {
    protectedPath: '/monitoring',
    expectedRedirectPrefix: '/monitoring/login',
  },
  pages: [
    { id: 'login', path: '/monitoring/login', authRequired: false },
    { id: 'overview', path: '/monitoring', authRequired: true },
    { id: 'health', path: '/monitoring/health', authRequired: true },
    { id: 'alerts', path: '/monitoring/alerts', authRequired: true },
    { id: 'incidents', path: '/monitoring/incidents', authRequired: true },
    { id: 'logs', path: '/monitoring/logs', authRequired: true },
    { id: 'traces', path: '/monitoring/traces', authRequired: true },
    { id: 'audit', path: '/monitoring/audit', authRequired: true },
    { id: 'traffic', path: '/monitoring/traffic', authRequired: true },
    { id: 'performance', path: '/monitoring/performance', authRequired: true },
    { id: 'resilience', path: '/monitoring/resilience', authRequired: true },
    { id: 'runtimes', path: '/monitoring/runtimes', authRequired: true },
    { id: 'database', path: '/monitoring/database', authRequired: true },
    { id: 'cache', path: '/monitoring/cache', authRequired: true },
    { id: 'storage', path: '/monitoring/storage', authRequired: true },
    { id: 'workers', path: '/monitoring/workers', authRequired: true },
    { id: 'jobs', path: '/monitoring/jobs', authRequired: true },
    { id: 'scheduler', path: '/monitoring/scheduler', authRequired: true },
    { id: 'messaging', path: '/monitoring/messaging', authRequired: true },
    { id: 'backups', path: '/monitoring/backups', authRequired: true },
    { id: 'dr', path: '/monitoring/dr', authRequired: true },
    { id: 'releases', path: '/monitoring/releases', authRequired: true },
    { id: 'security', path: '/monitoring/security', authRequired: true },
  ],
  apiEndpoints: [
    { method: 'GET', path: '/health', authRequired: false, budgetColdMs: 120, budgetWarmMs: 50 },
    { method: 'GET', path: '/ops/overview', authRequired: true, budgetColdMs: 350, budgetWarmMs: 120 },
    { method: 'GET', path: '/ops/sidebar-summary', authRequired: true, budgetColdMs: 250, budgetWarmMs: 80 },
    { method: 'GET', path: '/ops/system-info', authRequired: true, budgetColdMs: 250, budgetWarmMs: 90 },
    { method: 'GET', path: '/ops/runtimes', authRequired: true, budgetColdMs: 300, budgetWarmMs: 120 },
    { method: 'GET', path: '/ops/traffic/summary?range=1h', authRequired: true, budgetColdMs: 350, budgetWarmMs: 120 },
    { method: 'GET', path: '/ops/performance/overview?range=1h', authRequired: true, budgetColdMs: 350, budgetWarmMs: 120 },
    { method: 'GET', path: '/ops/metrics/overview?range=1h', authRequired: true, budgetColdMs: 400, budgetWarmMs: 140 },
    { method: 'GET', path: '/ops/logs/overview?range=1h', authRequired: true, budgetColdMs: 350, budgetWarmMs: 120 },
    { method: 'GET', path: '/ops/logs?limit=50', authRequired: true, budgetColdMs: 300, budgetWarmMs: 100 },
    { method: 'GET', path: '/ops/database/overview?range=1h', authRequired: true, budgetColdMs: 400, budgetWarmMs: 150 },
    { method: 'GET', path: '/ops/cache/overview?range=1h', authRequired: true, budgetColdMs: 350, budgetWarmMs: 120 },
    { method: 'GET', path: '/ops/workers/overview?range=1h', authRequired: true, budgetColdMs: 350, budgetWarmMs: 120 },
    { method: 'GET', path: '/ops/jobs/overview?range=1h', authRequired: true, budgetColdMs: 350, budgetWarmMs: 120 },
    { method: 'GET', path: '/ops/scheduler/overview?range=1h', authRequired: true, budgetColdMs: 300, budgetWarmMs: 100 },
    { method: 'GET', path: '/ops/incidents', authRequired: true, budgetColdMs: 300, budgetWarmMs: 120 },
  ],
  burstEndpoint: { method: 'GET', path: '/ops/sidebar-summary', authRequired: true },
  rbacChecks: [
    { method: 'GET', path: '/ops/overview', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/ops/sidebar-summary', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/ops/secrets', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/ops/configuration', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/ops/logs?limit=20', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/ops/logs/audit', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/ops/database/queries', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/ops/cache/keys', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/ops/incidents', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/ops/backups/overview', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
  ],
  bundleBudget: {
    coreShellPrefix: 'index-',
    maxCoreShellGzipKb: 100,
    moduleEntryPrefix: 'MonitoringApp-',
    maxModuleEntryGzipKb: 45,
    pageChunkPrefixes: [
      'OverviewPage-',
      'HealthPage-',
      'AlertsPage-',
      'IncidentsPage-',
      'LogsPage-',
      'TracesPage-',
      'AuditPage-',
      'TrafficPage-',
      'PerformancePage-',
      'ResiliencePage-',
      'RuntimesPage-',
      'DatabasePage-',
      'CachePage-',
      'StoragePage-',
      'WorkersPage-',
      'JobsPage-',
      'SchedulerPage-',
      'MessagingPage-',
      'BackupsPage-',
      'DrPage-',
      'ReleasesPage-',
      'SecurityConfigPage-',
    ],
    maxPageGzipKb: 35,
    maxAvgPageGzipKb: 22,
  },
  customChecks: [
    {
      id: 'log-stream-hygiene',
      name: 'Redis Log Stream Hygiene',
      requiresApi: true,
      requiresAuth: true,
      async run({ apiUrl, apiPrefix, authHeaders, fetchWithTiming }) {
        const res = await fetchWithTiming(`${apiUrl}${apiPrefix}/ops/logs?limit=100`, {
          method: 'GET',
          headers: authHeaders,
        });
        if (!res.ok) {
          return {
            passed: false,
            score: 0,
            detail: `Failed to fetch /ops/logs (HTTP ${res.status || res.error})`,
            hardGate: {
              id: 'obs-log-stream-reachable',
              label: 'Log stream readable via /ops/logs',
              passed: false,
              detail: `HTTP ${res.status || res.error}`,
            },
          };
        }

        const payload = res.json?.data ?? res.json;
        const items = Array.isArray(payload?.items) ? payload.items : [];
        if (items.length === 0) {
          return {
            passed: true,
            score: 90,
            detail: 'Log stream reachable (0 recent entries).',
          };
        }

        const httpRows = items.filter((r) => r.module === 'HTTP' || Boolean(r.route));
        const validStatusRows = httpRows.filter((r) => typeof r.status === 'number' && Number.isFinite(r.status));
        const statusPct = httpRows.length > 0 ? round1((validStatusRows.length / httpRows.length) * 100) : 100;

        const noisyRows = items.filter((r) => {
          const isBootstrapNoise =
            BOOTSTRAP_SPAM_MODULES.has(String(r.module ?? '')) && (r.level === 'info' || r.level === 'debug');
          const isQuietRouteNoise =
            Boolean(r.route) &&
            QUIET_NOISE_PATHS.some((p) => String(r.route).includes(p)) &&
            (typeof r.status !== 'number' || r.status < 400);
          return isBootstrapNoise || isQuietRouteNoise;
        });
        const noisePct = round1((noisyRows.length / items.length) * 100);

        const statusScore = scoreHigherIsBetter(statusPct, { excellent: 99, good: 95, poor: 70 });
        const noiseScore = scoreLowerIsBetter(noisePct, { excellent: 0, good: 2, poor: 15 });
        const score = clampScore(statusScore * 0.6 + noiseScore * 0.4);
        const passed = statusPct >= 95 && noisePct <= 5;

        const findings = [];
        if (statusPct < 95) {
          findings.push({
            severity: 'high',
            message: `Only ${statusPct}% of HTTP log rows (${validStatusRows.length}/${httpRows.length}) have a numeric statusCode.`,
          });
        }
        if (noisePct > 2) {
          findings.push({
            severity: 'medium',
            message: `${noisePct}% of sampled Redis logs (${noisyRows.length}/${items.length}) are /health, /metrics, or NestJS bootstrap noise.`,
          });
        }

        return {
          passed,
          score,
          detail: `Sampled ${items.length} logs: HTTP numeric status=${statusPct}% (${validStatusRows.length}/${httpRows.length}), noise=${noisePct}%`,
          metrics: { sampled: items.length, httpRows: httpRows.length, statusPct, noisePct },
          findings,
          hardGate: {
            id: 'obs-http-status-populated',
            label: 'HTTP logs carry non-null numeric statusCode (>= 95%)',
            passed: statusPct >= 95,
            detail: `${validStatusRows.length}/${httpRows.length} (${statusPct}%)`,
          },
        };
      },
    },
  ],
};
