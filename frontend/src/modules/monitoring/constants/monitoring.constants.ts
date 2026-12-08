export const MONITORING_BASE_PATH = '/monitoring';
export const MONITORING_LOGIN_PATH = `${MONITORING_BASE_PATH}/login`;

export const MONITORING_STORAGE_KEYS = {
  accessToken: 'core_monitoring_access_token',
  refreshToken: 'core_monitoring_refresh_token',
  theme: 'core_monitoring_theme_v3',
} as const;

export const MONITORING_AUTH_EXPIRED_EVENT = 'core:monitoring-auth-expired';

export const MONITORING_ALLOWED_ROLES = ['super_admin', 'SUPER_ADMIN'] as const;

export function isMonitoringAuthorizedUser(roles?: readonly string[] | null): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.some((role) => role.trim().toLowerCase() === 'super_admin');
}

const HEALTH_PREFIX = '/health';
const OPS_PREFIX = '/ops';

/**
 * Self-contained API paths for the standalone Monitoring / DevOps console.
 * Decoupled from main app `src/routes/api.routes.ts`.
 */
export const MONITORING_API_PATHS = {
  AUTH: {
    LOGIN: '/auth/login',
    MFA_VERIFY: '/auth/mfa/verify',
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
    ME: '/auth/me',
  },
  HEALTH: HEALTH_PREFIX,
  HEALTH_ENDPOINTS: {
    CHECK: HEALTH_PREFIX,
    LIVE: `${HEALTH_PREFIX}/live`,
    READY: `${HEALTH_PREFIX}/ready`,
    DETAILS: `${HEALTH_PREFIX}/details`,
  },
  OPS: {
    OVERVIEW: `${OPS_PREFIX}/overview`,
    SIDEBAR_SUMMARY: `${OPS_PREFIX}/sidebar-summary`,
    SYSTEM_INFO: `${OPS_PREFIX}/system-info`,
    MODULES: `${OPS_PREFIX}/modules`,
    OWNERSHIP: `${OPS_PREFIX}/ownership`,
    PACKAGES: `${OPS_PREFIX}/packages`,
    EXECUTE_ACTION: (packageId: string, actionId: string) =>
      `${OPS_PREFIX}/packages/${packageId}/actions/${actionId}`,
    SECRETS: `${OPS_PREFIX}/secrets`,
    CONFIGURATION: `${OPS_PREFIX}/configuration`,
    VERSIONING: {
      path: (path: string, qs = '') =>
        `${OPS_PREFIX}/versioning/${path}${qs ? `?${qs}` : ''}`,
    },
    RUNTIMES: {
      LIST: `${OPS_PREFIX}/runtimes`,
      METRICS_ALL: (range: string) => `${OPS_PREFIX}/runtimes/metrics?range=${encodeURIComponent(range)}`,
      EVENTS: (qs: string) => `${OPS_PREFIX}/runtimes/events${qs ? `?${qs}` : ''}`,
      DETAIL: (runtimeId: string) => `${OPS_PREFIX}/runtimes/${encodeURIComponent(runtimeId)}`,
      METRICS: (runtimeId: string, range: string) =>
        `${OPS_PREFIX}/runtimes/${encodeURIComponent(runtimeId)}/metrics?range=${encodeURIComponent(range)}`,
      LOGS: (runtimeId: string, qs: string) =>
        `${OPS_PREFIX}/runtimes/${encodeURIComponent(runtimeId)}/logs${qs ? `?${qs}` : ''}`,
      COMMAND: (commandId: string) => `${OPS_PREFIX}/runtimes/commands/${encodeURIComponent(commandId)}`,
      START: (runtimeId: string) => `${OPS_PREFIX}/runtimes/${encodeURIComponent(runtimeId)}/start`,
      STOP: (runtimeId: string) => `${OPS_PREFIX}/runtimes/${encodeURIComponent(runtimeId)}/stop`,
      AUTOSCALING: `${OPS_PREFIX}/runtimes/autoscaling`,
      AUTOSCALING_SIMULATE: `${OPS_PREFIX}/runtimes/autoscaling/simulate`,
      AUTOSCALING_HPA: (qs: string) => `${OPS_PREFIX}/runtimes/autoscaling/hpa${qs ? `?${qs}` : ''}`,
    },
    TRAFFIC: {
      SUMMARY: (qs: string) => `${OPS_PREFIX}/traffic/summary${qs ? `?${qs}` : ''}`,
      TIMESERIES: (qs: string) => `${OPS_PREFIX}/traffic/timeseries${qs ? `?${qs}` : ''}`,
      ENDPOINTS: (qs: string) => `${OPS_PREFIX}/traffic/endpoints${qs ? `?${qs}` : ''}`,
      ENDPOINT_DETAIL: (routeId: string, qs: string) =>
        `${OPS_PREFIX}/traffic/endpoints/${encodeURIComponent(routeId)}${qs ? `?${qs}` : ''}`,
      ERRORS: (qs: string) => `${OPS_PREFIX}/traffic/errors${qs ? `?${qs}` : ''}`,
      INSIGHTS: (qs: string) => `${OPS_PREFIX}/traffic/insights${qs ? `?${qs}` : ''}`,
      GATEWAY: `${OPS_PREFIX}/traffic/gateway`,
    },
    PERFORMANCE: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/performance/overview?${qs}`,
      TIMESERIES: (qs: string) => `${OPS_PREFIX}/performance/timeseries?${qs}`,
      EVENTS: (qs: string) => `${OPS_PREFIX}/performance/events${qs ? `?${qs}` : ''}`,
      COMPONENT_DETAIL: (componentId: string, qs: string) =>
        `${OPS_PREFIX}/performance/components/${encodeURIComponent(componentId)}${qs ? `?${qs}` : ''}`,
    },
    METRICS: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/metrics/overview${qs ? `?${qs}` : ''}`,
      ERRORS_BY_MODULE: (qs: string) =>
        `${OPS_PREFIX}/metrics/errors-by-module${qs ? `?${qs}` : ''}`,
      DEPENDENCIES: (qs: string) => `${OPS_PREFIX}/metrics/dependencies${qs ? `?${qs}` : ''}`,
      ALERT_RULES: (qs = '') => `${OPS_PREFIX}/metrics/alerts/rules${qs ? `?${qs}` : ''}`,
      ALERT_RULE_BY_ID: (id: number) => `${OPS_PREFIX}/metrics/alerts/rules/${id}`,
      ALERT_RULE_TEST: (id: number) => `${OPS_PREFIX}/metrics/alerts/rules/${id}/test`,
      ALERT_EVENTS: (qs = '') => `${OPS_PREFIX}/metrics/alerts/events${qs ? `?${qs}` : ''}`,
      ALERT_EVENT_ACK: (id: number) => `${OPS_PREFIX}/metrics/alerts/events/${id}/acknowledge`,
      ALERT_EVENT_RESOLVE: (id: number) => `${OPS_PREFIX}/metrics/alerts/events/${id}/resolve`,
      ALERTS_EVALUATE: `${OPS_PREFIX}/metrics/alerts/evaluate`,
    },
    DATABASE: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/database/overview${qs ? `?${qs}` : ''}`,
      METRICS: (qs: string) => `${OPS_PREFIX}/database/metrics${qs ? `?${qs}` : ''}`,
      QUERIES: `${OPS_PREFIX}/database/queries`,
      SLOW_QUERIES: (qs: string) => `${OPS_PREFIX}/database/queries/slow${qs ? `?${qs}` : ''}`,
      QUERY_STATS: (qs: string) => `${OPS_PREFIX}/database/queries/stats${qs ? `?${qs}` : ''}`,
      QUERY_DETAIL: (digest: string) =>
        `${OPS_PREFIX}/database/queries/stats/${encodeURIComponent(digest)}`,
      QUERY_EXPLAIN: (digest: string) =>
        `${OPS_PREFIX}/database/queries/stats/${encodeURIComponent(digest)}/explain`,
      QUERY_CANCEL: (sessionId: string) =>
        `${OPS_PREFIX}/database/queries/${encodeURIComponent(sessionId)}/cancel`,
      CONNECTIONS: `${OPS_PREFIX}/database/connections`,
      CONNECTION_DETAIL: (sessionId: string) =>
        `${OPS_PREFIX}/database/connections/${encodeURIComponent(sessionId)}`,
      CONNECTION_TERMINATE: (sessionId: string) =>
        `${OPS_PREFIX}/database/connections/${encodeURIComponent(sessionId)}/terminate`,
      TRANSACTIONS: `${OPS_PREFIX}/database/transactions`,
      TABLES: `${OPS_PREFIX}/database/tables`,
      TABLE_DETAIL: (name: string) =>
        `${OPS_PREFIX}/database/tables/${encodeURIComponent(name)}`,
      STORAGE: `${OPS_PREFIX}/database/storage`,
      REPLICATION: `${OPS_PREFIX}/database/replication`,
      MIGRATIONS: `${OPS_PREFIX}/database/migrations`,
      MIGRATIONS_PREFLIGHT: (qs = '') =>
        `${OPS_PREFIX}/database/migrations/preflight${qs ? `?${qs}` : ''}`,
      MIGRATIONS_DEPLOY: `${OPS_PREFIX}/database/migrations/deploy`,
      MIGRATIONS_VERIFY: `${OPS_PREFIX}/database/migrations/verify`,
      MIGRATIONS_HISTORY: (qs = '') =>
        `${OPS_PREFIX}/database/migrations/history${qs ? `?${qs}` : ''}`,
      BACKFILLS: (qs = '') => `${OPS_PREFIX}/database/backfills${qs ? `?${qs}` : ''}`,
      BACKFILLS_RUN: `${OPS_PREFIX}/database/backfills/run`,
      BACKFILL_CANCEL: (id: number) => `${OPS_PREFIX}/database/backfills/${id}/cancel`,
      EVENTS: (qs: string) => `${OPS_PREFIX}/database/events${qs ? `?${qs}` : ''}`,
      ERRORS: (qs: string) => `${OPS_PREFIX}/database/errors${qs ? `?${qs}` : ''}`,
      CONFIG: `${OPS_PREFIX}/database/config`,
      PING: `${OPS_PREFIX}/database/ping`,
    },
    CACHE: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/cache/overview${qs ? `?${qs}` : ''}`,
      METRICS: (qs: string) => `${OPS_PREFIX}/cache/metrics${qs ? `?${qs}` : ''}`,
      NAMESPACES: `${OPS_PREFIX}/cache/namespaces`,
      NAMESPACE_DETAIL: (name: string) =>
        `${OPS_PREFIX}/cache/namespaces/${encodeURIComponent(name)}`,
      NAMESPACE_CLEAR: (name: string) =>
        `${OPS_PREFIX}/cache/namespaces/${encodeURIComponent(name)}/clear`,
      KEYS: (qs = '') => `${OPS_PREFIX}/cache/keys${qs ? `?${qs}` : ''}`,
      KEY_DETAIL: (qs: string) => `${OPS_PREFIX}/cache/keys/detail${qs ? `?${qs}` : ''}`,
      MEMORY: `${OPS_PREFIX}/cache/memory`,
      CLIENTS: `${OPS_PREFIX}/cache/clients`,
      EVENTS: (qs: string) => `${OPS_PREFIX}/cache/events${qs ? `?${qs}` : ''}`,
      ERRORS: (qs: string) => `${OPS_PREFIX}/cache/errors${qs ? `?${qs}` : ''}`,
      OPERATIONS: `${OPS_PREFIX}/cache/operations`,
      CONFIG: `${OPS_PREFIX}/cache/config`,
      FLUSH_IMPACT: `${OPS_PREFIX}/cache/flush/impact`,
      FLUSH: `${OPS_PREFIX}/cache/flush`,
      PING: `${OPS_PREFIX}/cache/ping`,
    },
    STORAGE: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/storage/overview${qs ? `?${qs}` : ''}`,
      USAGE: `${OPS_PREFIX}/storage/usage`,
      CONTAINERS: (qs: string) => `${OPS_PREFIX}/storage/containers${qs ? `?${qs}` : ''}`,
      CONTAINER_DETAIL: (id: string, qs: string) =>
        `${OPS_PREFIX}/storage/containers/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`,
      OBJECTS: (qs = '') => `${OPS_PREFIX}/storage/objects${qs ? `?${qs}` : ''}`,
      OBJECT_DETAIL: (qs: string) => `${OPS_PREFIX}/storage/objects/detail${qs ? `?${qs}` : ''}`,
      OBJECT_DOWNLOAD: (qs: string) =>
        `${OPS_PREFIX}/storage/objects/download${qs ? `?${qs}` : ''}`,
      OBJECT_PREVIEW: (qs: string) => `${OPS_PREFIX}/storage/objects/preview${qs ? `?${qs}` : ''}`,
      OBJECT_SIGNED_URL: `${OPS_PREFIX}/storage/objects/signed-url`,
      UPLOADS: (qs: string) => `${OPS_PREFIX}/storage/uploads${qs ? `?${qs}` : ''}`,
      UPLOAD_ABORT: `${OPS_PREFIX}/storage/uploads/abort`,
      LIFECYCLE: `${OPS_PREFIX}/storage/lifecycle`,
      ERRORS: (qs: string) => `${OPS_PREFIX}/storage/errors${qs ? `?${qs}` : ''}`,
      EVENTS: (qs: string) => `${OPS_PREFIX}/storage/events${qs ? `?${qs}` : ''}`,
      OPERATIONS: `${OPS_PREFIX}/storage/operations`,
      CONFIG: `${OPS_PREFIX}/storage/config`,
      TEST: `${OPS_PREFIX}/storage/test`,
    },
    BACKUPS: {
      OVERVIEW: `${OPS_PREFIX}/backups/overview`,
      POLICIES: `${OPS_PREFIX}/backups/policies`,
      POLICY_BY_ID: (id: number) => `${OPS_PREFIX}/backups/policies/${id}`,
      RECORDS: (qs = '') => `${OPS_PREFIX}/backups/records${qs ? `?${qs}` : ''}`,
      RECORD_BY_ID: (id: number) => `${OPS_PREFIX}/backups/records/${id}`,
      RECORD_VERIFY: (id: number) => `${OPS_PREFIX}/backups/records/${id}/verify`,
      RUN: `${OPS_PREFIX}/backups/run`,
      PRUNE: `${OPS_PREFIX}/backups/prune`,
      STORAGE_VERSIONING: `${OPS_PREFIX}/backups/storage/versioning`,
      STORAGE_VERSIONING_ENABLE: `${OPS_PREFIX}/backups/storage/versioning/enable`,
      RESTORES: (qs = '') => `${OPS_PREFIX}/backups/restores${qs ? `?${qs}` : ''}`,
      RUNBOOK: `${OPS_PREFIX}/backups/runbook`,
    },
    DR: {
      OVERVIEW: `${OPS_PREFIX}/dr/overview`,
      PROFILE: `${OPS_PREFIX}/dr/profile`,
      SYNC_RUNS: (qs = '') => `${OPS_PREFIX}/dr/sync/runs${qs ? `?${qs}` : ''}`,
      SYNC_RUN: `${OPS_PREFIX}/dr/sync/run`,
      SWITCHES: (qs = '') => `${OPS_PREFIX}/dr/switches${qs ? `?${qs}` : ''}`,
      SWITCH_BY_ID: (id: number) => `${OPS_PREFIX}/dr/switches/${id}`,
      SWITCH_FAILOVER: `${OPS_PREFIX}/dr/switches/failover`,
      SWITCH_FAILBACK: `${OPS_PREFIX}/dr/switches/failback`,
      SWITCH_CHECKLIST_STEP: (id: number, stepKey: string) =>
        `${OPS_PREFIX}/dr/switches/${id}/checklist/${encodeURIComponent(stepKey)}`,
      SWITCH_COMPLETE: (id: number) => `${OPS_PREFIX}/dr/switches/${id}/complete`,
      SWITCH_ABORT: (id: number) => `${OPS_PREFIX}/dr/switches/${id}/abort`,
      RECONCILIATIONS: (qs = '') => `${OPS_PREFIX}/dr/reconciliations${qs ? `?${qs}` : ''}`,
      RECONCILIATION_RUN: `${OPS_PREFIX}/dr/reconciliations/run`,
      DRILLS: (qs = '') => `${OPS_PREFIX}/dr/drills${qs ? `?${qs}` : ''}`,
      DRILL_RUN: `${OPS_PREFIX}/dr/drills/run`,
      RUNBOOK: `${OPS_PREFIX}/dr/runbook`,
    },
    MESSAGING: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/messaging/overview${qs ? `?${qs}` : ''}`,
      METRICS: (qs: string) => `${OPS_PREFIX}/messaging/metrics${qs ? `?${qs}` : ''}`,
      CHANNELS: (qs: string) => `${OPS_PREFIX}/messaging/channels${qs ? `?${qs}` : ''}`,
      CHANNEL_DETAIL: (id: string, qs: string) =>
        `${OPS_PREFIX}/messaging/channels/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`,
      CONSUMERS: (qs: string) => `${OPS_PREFIX}/messaging/consumers${qs ? `?${qs}` : ''}`,
      CONSUMER_DETAIL: (id: string, qs: string) =>
        `${OPS_PREFIX}/messaging/consumers/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`,
      MESSAGES: (qs = '') => `${OPS_PREFIX}/messaging/messages${qs ? `?${qs}` : ''}`,
      MESSAGE_DETAIL: (id: string, qs = '') =>
        `${OPS_PREFIX}/messaging/messages/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`,
      MESSAGE_PAYLOAD: (id: string, qs = '') =>
        `${OPS_PREFIX}/messaging/messages/${encodeURIComponent(id)}/payload${qs ? `?${qs}` : ''}`,
      MESSAGE_RETRY: (id: string) =>
        `${OPS_PREFIX}/messaging/messages/${encodeURIComponent(id)}/retry`,
      RETRIES: `${OPS_PREFIX}/messaging/retries`,
      DEAD_LETTER: `${OPS_PREFIX}/messaging/dead-letter`,
      DEAD_LETTER_REPLAY: (id: string) =>
        `${OPS_PREFIX}/messaging/dead-letter/${encodeURIComponent(id)}/replay`,
      DEAD_LETTER_DISCARD: (id: string) =>
        `${OPS_PREFIX}/messaging/dead-letter/${encodeURIComponent(id)}`,
      BROKER: `${OPS_PREFIX}/messaging/broker`,
      ERRORS: (qs: string) => `${OPS_PREFIX}/messaging/errors${qs ? `?${qs}` : ''}`,
      EVENTS: (qs: string) => `${OPS_PREFIX}/messaging/events${qs ? `?${qs}` : ''}`,
      DOMAIN_EVENTS: `${OPS_PREFIX}/messaging/domain-events`,
      OPERATIONS: `${OPS_PREFIX}/messaging/operations`,
      CONFIG: `${OPS_PREFIX}/messaging/config`,
      TEST: `${OPS_PREFIX}/messaging/test`,
    },
    INCIDENTS: {
      path: (path = '', qs = '') =>
        `${OPS_PREFIX}/incidents${path ? `/${path}` : ''}${qs ? `?${qs}` : ''}`,
    },
    HTTP_CLIENT: {
      OVERVIEW: `${OPS_PREFIX}/http-client/overview`,
      SERVICES: `${OPS_PREFIX}/http-client/services`,
      CIRCUITS: `${OPS_PREFIX}/http-client/circuits`,
      CIRCUIT_RESET: (service: string) =>
        `${OPS_PREFIX}/http-client/circuits/${encodeURIComponent(service)}/reset`,
      CIRCUITS_RESET_ALL: `${OPS_PREFIX}/http-client/circuits/reset-all`,
      ERRORS: (qs = '') => `${OPS_PREFIX}/http-client/errors${qs ? `?${qs}` : ''}`,
      CONFIG: `${OPS_PREFIX}/http-client/config`,
      RESILIENCE: `${OPS_PREFIX}/http-client/resilience`,
    },
    WORKERS: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/workers/overview${qs ? `?${qs}` : ''}`,
      METRICS: (qs: string) => `${OPS_PREFIX}/workers/metrics${qs ? `?${qs}` : ''}`,
      LIST: `${OPS_PREFIX}/workers`,
      DETAIL: (id: string) => `${OPS_PREFIX}/workers/${encodeURIComponent(id)}`,
      FAILURES: (qs: string) => `${OPS_PREFIX}/workers/failures${qs ? `?${qs}` : ''}`,
      DELAYED: `${OPS_PREFIX}/workers/delayed`,
      EVENTS: (qs: string) => `${OPS_PREFIX}/workers/events${qs ? `?${qs}` : ''}`,
      OPERATIONS: `${OPS_PREFIX}/workers/operations`,
      CONFIG: `${OPS_PREFIX}/workers/config`,
    },
    QUEUES: {
      LIST: (qs: string) => `${OPS_PREFIX}/queues${qs ? `?${qs}` : ''}`,
      DETAIL: (name: string, qs: string) =>
        `${OPS_PREFIX}/queues/${encodeURIComponent(name)}${qs ? `?${qs}` : ''}`,
      METRICS: (name: string, qs: string) =>
        `${OPS_PREFIX}/queues/${encodeURIComponent(name)}/metrics${qs ? `?${qs}` : ''}`,
      JOBS: (name: string, qs: string) =>
        `${OPS_PREFIX}/queues/${encodeURIComponent(name)}/jobs${qs ? `?${qs}` : ''}`,
      FAILURES: (name: string, qs: string) =>
        `${OPS_PREFIX}/queues/${encodeURIComponent(name)}/failures${qs ? `?${qs}` : ''}`,
      PAUSE: (name: string) => `${OPS_PREFIX}/queues/${encodeURIComponent(name)}/pause`,
      RESUME: (name: string) => `${OPS_PREFIX}/queues/${encodeURIComponent(name)}/resume`,
      RETRY_FAILED: (name: string) =>
        `${OPS_PREFIX}/queues/${encodeURIComponent(name)}/retry-failed`,
      DRAIN: (name: string) => `${OPS_PREFIX}/queues/${encodeURIComponent(name)}/drain`,
    },
    SCHEDULER: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/scheduler/overview${qs ? `?${qs}` : ''}`,
      METRICS: (qs: string) => `${OPS_PREFIX}/scheduler/metrics${qs ? `?${qs}` : ''}`,
      TASKS: `${OPS_PREFIX}/scheduler/tasks`,
      TASK_DETAIL: (id: string, qs: string) =>
        `${OPS_PREFIX}/scheduler/tasks/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`,
      TASK_RUN: (id: string) => `${OPS_PREFIX}/scheduler/tasks/${encodeURIComponent(id)}/run`,
      TASK_ENABLE: (id: string) =>
        `${OPS_PREFIX}/scheduler/tasks/${encodeURIComponent(id)}/enable`,
      TASK_DISABLE: (id: string) =>
        `${OPS_PREFIX}/scheduler/tasks/${encodeURIComponent(id)}/disable`,
      EXECUTIONS: (qs: string) => `${OPS_PREFIX}/scheduler/executions${qs ? `?${qs}` : ''}`,
      EXECUTION_DETAIL: (id: string) =>
        `${OPS_PREFIX}/scheduler/executions/${encodeURIComponent(id)}`,
      UPCOMING: (qs: string) => `${OPS_PREFIX}/scheduler/upcoming${qs ? `?${qs}` : ''}`,
      TIMELINE: (qs: string) => `${OPS_PREFIX}/scheduler/timeline${qs ? `?${qs}` : ''}`,
      FAILURES: (qs: string) => `${OPS_PREFIX}/scheduler/failures${qs ? `?${qs}` : ''}`,
      MISSED: `${OPS_PREFIX}/scheduler/missed`,
      FAILURE_ALERTS: `${OPS_PREFIX}/scheduler/failure-alerts`,
      OPERATIONS: `${OPS_PREFIX}/scheduler/operations`,
      CONFIG: `${OPS_PREFIX}/scheduler/config`,
      CRON: (qs: string) => `${OPS_PREFIX}/scheduler/cron${qs ? `?${qs}` : ''}`,
    },
    JOBS: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/jobs/overview${qs ? `?${qs}` : ''}`,
      SEARCH: (qs: string) => `${OPS_PREFIX}/jobs${qs ? `?${qs}` : ''}`,
      FAILURES: (qs: string) => `${OPS_PREFIX}/jobs/failures${qs ? `?${qs}` : ''}`,
      REPORT: (qs: string) => `${OPS_PREFIX}/jobs/report${qs ? `?${qs}` : ''}`,
      EVENTS: (qs: string) => `${OPS_PREFIX}/jobs/events${qs ? `?${qs}` : ''}`,
      OPERATIONS: `${OPS_PREFIX}/jobs/operations`,
      CONFIG: `${OPS_PREFIX}/jobs/config`,
      BULK_RETRY: `${OPS_PREFIX}/jobs/retry`,
      DETAIL: (id: string, qs = '') =>
        `${OPS_PREFIX}/jobs/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`,
      PAYLOAD: (id: string, qs = '') =>
        `${OPS_PREFIX}/jobs/${encodeURIComponent(id)}/payload${qs ? `?${qs}` : ''}`,
      RETRY: (id: string) => `${OPS_PREFIX}/jobs/${encodeURIComponent(id)}/retry`,
      CANCEL: (id: string) => `${OPS_PREFIX}/jobs/${encodeURIComponent(id)}/cancel`,
      REMOVE: (id: string, qs = '') =>
        `${OPS_PREFIX}/jobs/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`,
    },
    LOGS: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/logs/overview${qs ? `?${qs}` : ''}`,
      METRICS: (qs: string) => `${OPS_PREFIX}/logs/metrics${qs ? `?${qs}` : ''}`,
      SEARCH: (qs: string) => `${OPS_PREFIX}/logs${qs ? `?${qs}` : ''}`,
      TAIL: (qs: string) => `${OPS_PREFIX}/logs/tail${qs ? `?${qs}` : ''}`,
      SLOW_REQUESTS: (qs: string) => `${OPS_PREFIX}/logs/slow-requests${qs ? `?${qs}` : ''}`,
      EXPORT: (qs: string) => `${OPS_PREFIX}/logs/export${qs ? `?${qs}` : ''}`,
      ENTRY: (id: string) => `${OPS_PREFIX}/logs/entries/${encodeURIComponent(id)}`,
      ERRORS: (qs: string) => `${OPS_PREFIX}/logs/errors${qs ? `?${qs}` : ''}`,
      ERROR_GROUP: (fingerprint: string, qs: string) =>
        `${OPS_PREFIX}/logs/errors/${encodeURIComponent(fingerprint)}${qs ? `?${qs}` : ''}`,
      TRACES_RECENT: (qs: string) => `${OPS_PREFIX}/logs/traces/recent${qs ? `?${qs}` : ''}`,
      TRACE: (id: string) => `${OPS_PREFIX}/logs/trace/${encodeURIComponent(id)}`,
      AUDIT: (qs: string) => `${OPS_PREFIX}/logs/audit${qs ? `?${qs}` : ''}`,
      REPORT: `${OPS_PREFIX}/logs/report`,
      CONFIG: `${OPS_PREFIX}/logs/config`,
      LEVEL: `${OPS_PREFIX}/logs/level`,
      LEVEL_REVERT: (runtime: string) =>
        `${OPS_PREFIX}/logs/level/${encodeURIComponent(runtime)}`,
    },
  },
  SETTINGS: {
    LIST: '/settings',
    GROUPS: '/settings/groups',
    BULK: '/settings/bulk',
    UPDATE: (key: string) => `/settings/${encodeURIComponent(key)}`,
    MODULES: '/settings/modules',
    MODULE_TOGGLE: (moduleName: string) =>
      `/settings/modules/${encodeURIComponent(moduleName)}/toggle`,
    INFRA_TOGGLE: (key: string) =>
      `/settings/modules/infra/${encodeURIComponent(key)}/toggle`,
  },
} as const;
