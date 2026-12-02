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
  OPS: {
    OVERVIEW: `${OPS_PREFIX}/overview`,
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
      METRICS_ALL: (range: string) => `${OPS_PREFIX}/runtimes/metrics?range=${range}`,
    },
    TRAFFIC: {
      SUMMARY: (qs: string) => `${OPS_PREFIX}/traffic/summary?${qs}`,
      TIMESERIES: (qs: string) => `${OPS_PREFIX}/traffic/timeseries?${qs}`,
      ENDPOINTS: (qs: string) => `${OPS_PREFIX}/traffic/endpoints?${qs}`,
    },
    PERFORMANCE: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/performance/overview?${qs}`,
      TIMESERIES: (qs: string) => `${OPS_PREFIX}/performance/timeseries?${qs}`,
    },
    INCIDENTS: {
      path: (path = '', qs = '') =>
        `${OPS_PREFIX}/incidents${path ? `/${path}` : ''}${qs ? `?${qs}` : ''}`,
    },
  },
  SETTINGS: {
    LIST: '/settings',
    GROUPS: '/settings/groups',
    BULK: '/settings/bulk',
    UPDATE: (key: string) => `/settings/${encodeURIComponent(key)}`,
  },
} as const;
