/**
 * Backend API endpoints (relative to `frontendConfig.apiBaseUrl`).
 * Must stay in sync with backend `modules/<module>/routes/*.routes.ts`.
 */
const HEALTH_PREFIX = '/health';
const OPS_PREFIX = '/ops';

export const API_ROUTES = {
  HEALTH: HEALTH_PREFIX,
  HEALTH_ENDPOINTS: {
    CHECK: HEALTH_PREFIX,
    LIVE: `${HEALTH_PREFIX}/live`,
    READY: `${HEALTH_PREFIX}/ready`,
    DETAILS: `${HEALTH_PREFIX}/details`,
  },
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
      EVENTS: (limit: number, runtime?: string) =>
        `${OPS_PREFIX}/runtimes/events?limit=${limit}${runtime ? `&runtime=${runtime}` : ''}`,
      AUTOSCALING: `${OPS_PREFIX}/runtimes/autoscaling`,
      AUTOSCALING_HPA: (target: 'api' | 'worker') =>
        `${OPS_PREFIX}/runtimes/autoscaling/hpa?target=${target}`,
      COMMAND: (commandId: string) => `${OPS_PREFIX}/runtimes/commands/${commandId}`,
      DETAIL: (id: string) => `${OPS_PREFIX}/runtimes/${id}`,
      METRICS: (id: string, range: string) => `${OPS_PREFIX}/runtimes/${id}/metrics?range=${range}`,
      LOGS: (id: string, limit: number, level?: string) =>
        `${OPS_PREFIX}/runtimes/${id}/logs?limit=${limit}${level ? `&level=${level}` : ''}`,
      ACTION: (id: string, action: 'stop' | 'start') => `${OPS_PREFIX}/runtimes/${id}/${action}`,
    },
    TRAFFIC: {
      SUMMARY: (qs: string) => `${OPS_PREFIX}/traffic/summary?${qs}`,
      TIMESERIES: (qs: string) => `${OPS_PREFIX}/traffic/timeseries?${qs}`,
      ENDPOINTS: (qs: string) => `${OPS_PREFIX}/traffic/endpoints?${qs}`,
      ENDPOINT_DETAIL: (routeId: string, qs: string) =>
        `${OPS_PREFIX}/traffic/endpoints/${encodeURIComponent(routeId)}?${qs}`,
      ERRORS: (qs: string) => `${OPS_PREFIX}/traffic/errors?${qs}`,
      INSIGHTS: (qs: string) => `${OPS_PREFIX}/traffic/insights?${qs}`,
      GATEWAY: `${OPS_PREFIX}/traffic/gateway`,
    },
    DATABASE: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/database/${path}${qs ? `?${qs}` : ''}`,
    },
    CACHE: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/cache/${path}${qs ? `?${qs}` : ''}`,
    },
    STORAGE: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/storage/${path}${qs ? `?${qs}` : ''}`,
    },
    MESSAGING: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/messaging/${path}${qs ? `?${qs}` : ''}`,
    },
    HTTP_CLIENT: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/http-client/${path}${qs ? `?${qs}` : ''}`,
    },
    WORKERS: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/workers${path ? `/${path}` : ''}${qs ? `?${qs}` : ''}`,
    },
    QUEUES: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/queues${path ? `/${path}` : ''}${qs ? `?${qs}` : ''}`,
    },
    SCHEDULER: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/scheduler/${path}${qs ? `?${qs}` : ''}`,
    },
    JOBS: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/jobs${path ? `/${path}` : ''}${qs ? `?${qs}` : ''}`,
    },
    LOGS_CENTER: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/logs${path ? `/${path}` : ''}${qs ? `?${qs}` : ''}`,
    },
    PERFORMANCE: {
      OVERVIEW: (qs: string) => `${OPS_PREFIX}/performance/overview?${qs}`,
      TIMESERIES: (qs: string) => `${OPS_PREFIX}/performance/timeseries?${qs}`,
      EVENTS: (qs: string) => `${OPS_PREFIX}/performance/events?${qs}`,
      COMPONENT: (id: string, qs: string) => `${OPS_PREFIX}/performance/components/${id}?${qs}`,
    },
    METRICS: {
      path: (path: string, qs = '') => `${OPS_PREFIX}/metrics/${path}${qs ? `?${qs}` : ''}`,
    },
    INCIDENTS: {
      path: (path = '', qs = '') =>
        `${OPS_PREFIX}/incidents${path ? `/${path}` : ''}${qs ? `?${qs}` : ''}`,
    },
    BACKUPS: {
      path: (path = '', qs = '') =>
        `${OPS_PREFIX}/backups${path ? `/${path}` : ''}${qs ? `?${qs}` : ''}`,
    },
    DR: {
      path: (path = '', qs = '') =>
        `${OPS_PREFIX}/dr${path ? `/${path}` : ''}${qs ? `?${qs}` : ''}`,
    },
  },
  AUTH: {
    REGISTER: '/auth/register',
    LOGIN: '/auth/login',
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
    LOGOUT_ALL: '/auth/logout-all',
    ME: '/auth/me',
    PREFERENCES: '/auth/preferences',
    SESSIONS: '/auth/sessions',
    REVOKE_SESSION: (id: string | number) => `/auth/sessions/${id}`,
    REVOKE_ALL_SESSIONS: '/auth/sessions/revoke-all',
    LOGIN_HISTORY: (limit = 50) => `/sessions/login-history?limit=${limit}`,
    PASSWORD_CHANGE: '/auth/password/change',
    PASSWORD_FORGOT: '/auth/password/forgot',
    PASSWORD_RESET: '/auth/password/reset',
    PASSWORD_SUGGEST: (count = 3, length = 16) =>
      `/auth/password/suggest?count=${count}&length=${length}`,
    PASSWORD_ADMIN_RESET: '/auth/password/admin-reset',
    VERIFY_EMAIL_SEND: '/auth/verify/email/send',
    VERIFY_EMAIL_CONFIRM: '/auth/verify/email/confirm',
    VERIFY_PHONE_SEND: '/auth/verify/phone/send',
    VERIFY_PHONE_CONFIRM: '/auth/verify/phone/confirm',
    MFA_STATUS: '/auth/mfa/status',
    MFA_VERIFY: '/auth/mfa/verify',
    MFA_TOTP_SETUP: '/auth/mfa/totp/setup',
    MFA_TOTP_ENABLE: '/auth/mfa/totp/enable',
    MFA_EMAIL_OTP_ENABLE: '/auth/mfa/email-otp/enable',
    MFA_EMAIL_OTP_SEND: '/auth/mfa/email-otp/send',
    MFA_SMS_OTP_ENABLE: '/auth/mfa/sms-otp/enable',
    MFA_SMS_OTP_SEND: '/auth/mfa/sms-otp/send',
    MFA_TRUSTED_DEVICES: '/auth/mfa/trusted-devices',
    MFA_TRUSTED_DEVICE_BY_ID: (deviceId: string) =>
      `/auth/mfa/trusted-devices/${encodeURIComponent(deviceId)}`,
    MFA_ADMIN_RESET: '/auth/mfa/admin-reset',
    MFA_DISABLE: '/auth/mfa/disable',
    MFA_RECOVERY_CODES: '/auth/mfa/recovery-codes',
    STEP_UP_VERIFY: '/auth/step-up/verify',
    SECURITY_SETTINGS: '/credentials/security-settings',
    SERVICE_ACCOUNTS: '/machine-identities/service-accounts',
    SERVICE_ACCOUNT_BY_ID: (id: string | number) =>
      `/machine-identities/service-accounts/${id}`,
    API_CLIENTS: (serviceAccountId?: number) =>
      `/machine-identities/api-clients${serviceAccountId ? `?serviceAccountId=${serviceAccountId}` : ''}`,
    API_CLIENT_TOKEN: '/machine-identities/api-clients/token',
    API_CLIENT_BY_ID: (id: string | number) => `/machine-identities/api-clients/${id}`,
    API_CLIENT_SCOPES: (id: string | number) => `/machine-identities/api-clients/${id}/scopes`,
    API_CLIENT_ALLOWED_IPS: (id: string | number) =>
      `/machine-identities/api-clients/${id}/allowed-ips`,
    API_CLIENT_ROTATE_SECRET: (id: string | number) =>
      `/machine-identities/api-clients/${id}/rotate-secret`,
    API_CLIENT_REVOKE: (id: string | number) => `/machine-identities/api-clients/${id}/revoke`,
    API_CLIENT_USAGE: (id: string | number) => `/machine-identities/api-clients/${id}/usage`,
  },
  FEDERATED_IDENTITY: {
    PUBLIC_PROVIDERS: '/federated-identity/providers/public',
    AUTHORIZE: (providerCode: string) =>
      `/federated-identity/providers/${encodeURIComponent(providerCode)}/authorize`,
    CALLBACK: (providerCode: string) =>
      `/federated-identity/providers/${encodeURIComponent(providerCode)}/callback`,
    MY_ACCOUNTS: '/federated-identity/accounts/me',
    LINK_AUTHORIZE: (providerCode: string) =>
      `/federated-identity/accounts/link/${encodeURIComponent(providerCode)}/authorize`,
    LINK_CALLBACK: (providerCode: string) =>
      `/federated-identity/accounts/link/${encodeURIComponent(providerCode)}/callback`,
    UNLINK_ACCOUNT: (id: string | number, stepUpToken?: string) =>
      `/federated-identity/accounts/${id}${stepUpToken ? `?stepUpToken=${encodeURIComponent(stepUpToken)}` : ''}`,
    DRIVERS: '/federated-identity/drivers',
    POLICY: '/federated-identity/policy',
    PROVIDERS: '/federated-identity/providers',
    PROVIDER_BY_CODE: (providerCode: string) =>
      `/federated-identity/providers/${encodeURIComponent(providerCode)}`,
    PROVIDER_TEST: (providerCode: string) =>
      `/federated-identity/providers/${encodeURIComponent(providerCode)}/test`,
    PROVIDER_DISCOVER: (providerCode: string) =>
      `/federated-identity/providers/${encodeURIComponent(providerCode)}/discover`,
    USER_ACCOUNTS: (userId: string | number) => `/federated-identity/users/${userId}/accounts`,
    MONITORING_SUMMARY: (qs = '') =>
      `/federated-identity/monitoring/summary${qs ? `?${qs}` : ''}`,
    MONITORING_ERRORS: (qs = '') =>
      `/federated-identity/monitoring/errors${qs ? `?${qs}` : ''}`,
    SAML_METADATA: (providerCode: string) =>
      `/federated-identity/saml/${encodeURIComponent(providerCode)}/metadata`,
    SAML_METADATA_IMPORT: (providerCode: string) =>
      `/federated-identity/saml/${encodeURIComponent(providerCode)}/metadata/import`,
    SAML_ACS: (providerCode: string) =>
      `/federated-identity/saml/${encodeURIComponent(providerCode)}/acs`,
    SAML_EXCHANGE: (providerCode: string) =>
      `/federated-identity/saml/${encodeURIComponent(providerCode)}/exchange`,
  },
  IDENTITY_PROVISIONING: {
    CLIENTS: '/identity-provisioning/clients',
    CLIENT_BY_ID: (id: string | number) => `/identity-provisioning/clients/${id}`,
    CLIENT_ROTATE_TOKEN: (id: string | number) =>
      `/identity-provisioning/clients/${id}/rotate-token`,
    CLIENT_RECONCILE: (id: string | number) => `/identity-provisioning/clients/${id}/reconcile`,
    USER_LINKS: (qs = '') => `/identity-provisioning/user-links${qs ? `?${qs}` : ''}`,
    GROUPS: (qs = '') => `/identity-provisioning/groups${qs ? `?${qs}` : ''}`,
    SYNC_LOGS: (qs = '') => `/identity-provisioning/sync-logs${qs ? `?${qs}` : ''}`,
    RECONCILIATIONS: (qs = '') => `/identity-provisioning/reconciliations${qs ? `?${qs}` : ''}`,
    RECONCILIATION_BY_ID: (id: string | number) =>
      `/identity-provisioning/reconciliations/${id}`,
  },
  PRIVILEGED_ACCESS: {
    OVERVIEW: '/privileged-access/overview',
    DIRECTORY_USERS: (qs = '') => `/privileged-access/directory/users${qs ? `?${qs}` : ''}`,
    DIRECTORY_STANDING_USERS: '/privileged-access/directory/standing-users',
    TARGETS: (qs = '') => `/privileged-access/targets${qs ? `?${qs}` : ''}`,
    TARGET_BY_ID: (id: string | number) => `/privileged-access/targets/${id}`,
    GRANTS: (qs = '') => `/privileged-access/grants${qs ? `?${qs}` : ''}`,
    GRANT_APPROVE: (id: string | number) => `/privileged-access/grants/${id}/approve`,
    GRANT_REJECT: (id: string | number) => `/privileged-access/grants/${id}/reject`,
    GRANT_REVOKE: (id: string | number) => `/privileged-access/grants/${id}/revoke`,
    GRANT_CANCEL: (id: string | number) => `/privileged-access/grants/${id}/cancel`,
    GRANTS_SWEEP_EXPIRED: '/privileged-access/grants/sweep-expired',
    BREAK_GLASS: (qs = '') => `/privileged-access/break-glass${qs ? `?${qs}` : ''}`,
    BREAK_GLASS_ACTIVATE: (id: string | number) =>
      `/privileged-access/break-glass/${id}/activate`,
    BREAK_GLASS_SEAL: (id: string | number) => `/privileged-access/break-glass/${id}/seal`,
    ALERTS: (qs = '') => `/privileged-access/alerts${qs ? `?${qs}` : ''}`,
    ALERT_ACKNOWLEDGE: (id: string | number) => `/privileged-access/alerts/${id}/acknowledge`,
    REVIEWS: (qs = '') => `/privileged-access/reviews${qs ? `?${qs}` : ''}`,
    REVIEW_BY_ID: (id: string | number) => `/privileged-access/reviews/${id}`,
    REVIEW_ITEM_DECIDE: (reviewId: string | number, itemId: string | number) =>
      `/privileged-access/reviews/${reviewId}/items/${itemId}/decide`,
    REVIEW_CLOSE: (id: string | number) => `/privileged-access/reviews/${id}/close`,
  },
  DATA_GOVERNANCE: {
    OVERVIEW: '/data-governance/overview',
    CLASSIFICATIONS: (qs = '') => `/data-governance/classifications${qs ? `?${qs}` : ''}`,
    CLASSIFICATION_BY_ID: (id: string | number) => `/data-governance/classifications/${id}`,
    SENSITIVE_FIELDS: (qs = '') => `/data-governance/sensitive-fields${qs ? `?${qs}` : ''}`,
    SENSITIVE_FIELD_BY_ID: (id: string | number) => `/data-governance/sensitive-fields/${id}`,
    RETENTION_SWEEP: '/data-governance/retention/sweep',
    DSAR: (qs = '') => `/data-governance/dsar${qs ? `?${qs}` : ''}`,
    DSAR_BY_ID: (id: string | number) => `/data-governance/dsar/${id}`,
    DSAR_APPROVE: (id: string | number) => `/data-governance/dsar/${id}/approve`,
    DSAR_REJECT: (id: string | number) => `/data-governance/dsar/${id}/reject`,
    DSAR_DOWNLOAD: (token: string) =>
      `/data-governance/dsar/downloads/${encodeURIComponent(token)}`,
    CONSENT_DEFINITIONS: (qs = '') =>
      `/data-governance/consents/definitions${qs ? `?${qs}` : ''}`,
    CONSENT_RECORDS: (qs = '') => `/data-governance/consents/records${qs ? `?${qs}` : ''}`,
    CONSENT_GRANT: '/data-governance/consents/grant',
    CONSENT_WITHDRAW: '/data-governance/consents/withdraw',
    LEGAL_HOLDS: (qs = '') => `/data-governance/legal-holds${qs ? `?${qs}` : ''}`,
    LEGAL_HOLD_RELEASE: (id: string | number) => `/data-governance/legal-holds/${id}/release`,
  },
  COMPLIANCE: {
    OVERVIEW: '/compliance/overview',
    REVIEWS_SWEEP: '/compliance/reviews/sweep',
    CONTROLS: (qs = '') => `/compliance/controls${qs ? `?${qs}` : ''}`,
    CONTROL_BY_ID: (id: string | number) => `/compliance/controls/${id}`,
    CONTROL_CHECKS: (id: string | number, qs = '') =>
      `/compliance/controls/${id}/checks${qs ? `?${qs}` : ''}`,
    CHECKS: (qs = '') => `/compliance/checks${qs ? `?${qs}` : ''}`,
    EVIDENCES: (qs = '') => `/compliance/evidences${qs ? `?${qs}` : ''}`,
    EVIDENCE_BY_ID: (id: string | number) => `/compliance/evidences/${id}`,
    VENDORS: (qs = '') => `/compliance/vendors${qs ? `?${qs}` : ''}`,
    VENDOR_BY_ID: (id: string | number) => `/compliance/vendors/${id}`,
    VENDOR_DATA_ASSESSMENTS: (id: string | number) =>
      `/compliance/vendors/${id}/data-assessments`,
    DATA_ASSESSMENT_BY_ID: (id: string | number) => `/compliance/data-assessments/${id}`,
    REPORTS_SUMMARY: (qs = '') => `/compliance/reports/summary${qs ? `?${qs}` : ''}`,
    REPORTS_GENERATE: '/compliance/reports/generate',
    REPORTS_DOWNLOAD: (token: string) =>
      `/compliance/reports/downloads/${encodeURIComponent(token)}`,
  },
  USERS: {
    LIST: (qs = '') => `/users${qs ? `?${qs}` : ''}`,
    CREATE: '/users',
    ME_PREFERENCES: '/users/me/preferences',
    DETAIL: (id: string | number) => `/users/${id}`,
    UPDATE: (id: string | number) => `/users/${id}`,
    STATUS_HISTORY: (id: string | number) => `/users/${id}/status-history`,
    ORGANIZATION_HISTORY: (id: string | number) => `/organization-members/${id}/history`,
    SUBORDINATES: (id: string | number, qs = '') =>
      `/organization-members/${id}/subordinates${qs ? `?${qs}` : ''}`,
    LOGIN_HISTORY: (id: string | number) => `/users/${id}/login-history`,
    LOCK: (id: string | number) => `/users/${id}/lock`,
    UNLOCK: (id: string | number) => `/users/${id}/unlock`,
    RESET_PASSWORD: (id: string | number) => `/users/${id}/reset-password`,
    RESET_MFA: (id: string | number) => `/users/${id}/reset-mfa`,
    REVOKE_SESSIONS: (id: string | number) => `/users/${id}/revoke-sessions`,
    STATUS: (id: string | number) => `/users/${id}/status`,
    DEACTIVATE: (id: string | number) => `/users/${id}/deactivate`,
    ACTIVATE: (id: string | number) => `/users/${id}/activate`,
    ARCHIVE: (id: string | number) => `/users/${id}`,
    RESTORE: (id: string | number) => `/users/${id}/restore`,
    ASSIGN_ROLES: (id: string | number) => `/roles/users/${id}`,
    ASSIGN_ORGANIZATIONS: (id: string | number) => `/organization-members/${id}/memberships`,
    IMPORT: '/imports/users',
    IMPORT_PREVIEW: '/imports/users/preview',
    IMPORT_HISTORIES: (qs = '') => `/imports/histories${qs ? `?${qs}` : ''}`,
    IMPORT_HISTORY_DETAIL: (id: string | number) => `/imports/histories/${id}`,
    IMPORT_JOB_PROGRESS: (jobId: string) =>
      `/imports/jobs/${encodeURIComponent(jobId)}/progress`,
    IMPORT_TEMPLATE: (format: 'csv' | 'xlsx' = 'xlsx') =>
      `/imports/users/template?format=${format}`,
    EXPORT: (qs = '') => `/exports/users${qs ? `?${qs}` : ''}`,
    EXPORT_HISTORIES: (qs = '') => `/exports/histories${qs ? `?${qs}` : ''}`,
    EXPORT_HISTORY_DETAIL: (id: string | number) => `/exports/histories/${id}`,
    EXPORT_JOB_PROGRESS: (jobId: string) =>
      `/exports/jobs/${encodeURIComponent(jobId)}/progress`,
    EXPORT_DOWNLOAD_BY_TOKEN: (token: string) =>
      `/exports/downloads/${encodeURIComponent(token)}`,
    REPORTS: '/reports',
    REPORTS_RUN: '/reports/run',
    REPORTS_SCHEDULES: (qs = '') => `/reports/schedules${qs ? `?${qs}` : ''}`,
    REPORTS_SCHEDULES_TRIGGER_DUE: '/reports/schedules/trigger-due',
    REPORTS_HISTORIES: (qs = '') => `/reports/histories${qs ? `?${qs}` : ''}`,
    REPORTS_HISTORY_DETAIL: (id: string | number) => `/reports/histories/${id}`,
    REPORTS_DOWNLOAD_BY_TOKEN: (token: string) =>
      `/reports/downloads/${encodeURIComponent(token)}`,
    SEARCH: (qs = '') => `/search${qs ? `?${qs}` : ''}`,
    SEARCH_ENTITIES: '/search/entities',
    SEARCH_SYNC: '/search/sync',
    SEARCH_REBUILD: '/search/rebuild',
    SEARCH_LAG: (qs = '') => `/search/lag${qs ? `?${qs}` : ''}`,
    SEARCH_ZERO_RESULTS: (qs = '') => `/search/zero-results${qs ? `?${qs}` : ''}`,
  },
  IMPORTS: {
    PROFILES: '/imports/profiles',
    HISTORIES: (qs = '') => `/imports/histories${qs ? `?${qs}` : ''}`,
    HISTORY_BY_ID: (id: string | number) => `/imports/histories/${id}`,
    JOB_PROGRESS: (jobId: string) => `/imports/jobs/${encodeURIComponent(jobId)}/progress`,
    TEMPLATE_BY_PROFILE: (profileCode: string, format: 'csv' | 'xlsx' = 'xlsx') =>
      `/imports/${encodeURIComponent(profileCode)}/template?format=${format}`,
    PREVIEW_BY_PROFILE: (profileCode: string) =>
      `/imports/${encodeURIComponent(profileCode)}/preview`,
    EXECUTE_BY_PROFILE: (profileCode: string) => `/imports/${encodeURIComponent(profileCode)}`,
  },
  EXPORTS: {
    HISTORIES: (qs = '') => `/exports/histories${qs ? `?${qs}` : ''}`,
    HISTORY_BY_ID: (id: string | number) => `/exports/histories/${id}`,
    JOB_PROGRESS: (jobId: string) => `/exports/jobs/${encodeURIComponent(jobId)}/progress`,
    DOWNLOAD_BY_TOKEN: (token: string) => `/exports/downloads/${encodeURIComponent(token)}`,
    PURGE_EXPIRED: '/exports/purge-expired',
    EXECUTE_BY_PROFILE: (profileCode: string, qs = '') =>
      `/exports/${encodeURIComponent(profileCode)}${qs ? `?${qs}` : ''}`,
  },
  REPORTS: {
    LIST: (qs = '') => `/reports${qs ? `?${qs}` : ''}`,
    RUN: '/reports/run',
    SCHEDULES: (qs = '') => `/reports/schedules${qs ? `?${qs}` : ''}`,
    SCHEDULE_BY_ID: (id: string | number) => `/reports/schedules/${id}`,
    SCHEDULES_TRIGGER_DUE: '/reports/schedules/trigger-due',
    HISTORIES: (qs = '') => `/reports/histories${qs ? `?${qs}` : ''}`,
    HISTORY_BY_ID: (id: string | number) => `/reports/histories/${id}`,
    DOWNLOAD_BY_TOKEN: (token: string) => `/reports/downloads/${encodeURIComponent(token)}`,
  },
  SEARCH: {
    ROOT: (qs = '') => `/search${qs ? `?${qs}` : ''}`,
    ENTITIES: (qs = '') => `/search/entities${qs ? `?${qs}` : ''}`,
    DOCUMENTS: '/search/documents',
    DOCUMENT_BY_ENTITY_AND_ID: (entityCode: string, entityId: string | number) =>
      `/search/documents/${encodeURIComponent(entityCode)}/${encodeURIComponent(String(entityId))}`,
    SYNC: '/search/sync',
    REBUILD: '/search/rebuild',
    LAG: (qs = '') => `/search/lag${qs ? `?${qs}` : ''}`,
    ZERO_RESULTS: (qs = '') => `/search/zero-results${qs ? `?${qs}` : ''}`,
    ZERO_RESULT_BY_KEYWORD: (keyword: string) =>
      `/search/zero-results/${encodeURIComponent(keyword)}`,
    HISTORIES: (qs = '') => `/search/histories${qs ? `?${qs}` : ''}`,
    HISTORY_BY_ID: (id: string | number) => `/search/histories/${id}`,
  },
  PERMISSIONS: {
    CATALOG: '/permissions',
    GROUPED: '/permissions/grouped',
    SYNC: '/permissions/sync',
    ORPHANS: '/permissions/orphans',
  },
  AUDIT: {
    LOGS: (qs = '') => `/audit/logs${qs ? `?${qs}` : ''}`,
    LOG_DETAIL: (id: string | number) => `/audit/logs/${id}`,
    SECURITY_EVENTS: (qs = '') => `/audit/security-events${qs ? `?${qs}` : ''}`,
    SECURITY_ALERTS: (qs = '') => `/audit/security-alerts${qs ? `?${qs}` : ''}`,
  },
  ROLES: {
    LIST: (qs = '') => `/roles${qs ? `?${qs}` : ''}`,
    CREATE: '/roles',
    MATRIX: '/roles/matrix',
    DATA_SCOPES_ME: '/roles/data-scopes/me',
    DATA_SCOPES_RULES: '/roles/data-scopes/rules',
    ASSIGN_USER_ROLES: (userId: string | number) => `/roles/users/${userId}`,
    DETAIL: (id: string | number) => `/roles/${id}`,
    UPDATE: (id: string | number) => `/roles/${id}`,
    DELETE: (id: string | number) => `/roles/${id}`,
    SET_PERMISSIONS: (id: string | number) => `/roles/${id}/permissions`,
    CLONE: (id: string | number) => `/roles/${id}/clone`,
    USERS: (id: string | number) => `/roles/${id}/users`,
  },
  ORGANIZATIONS: {
    LIST: (qs = '') => `/organizations${qs ? `?${qs}` : ''}`,
    TREE: (qs = '') => `/organizations/tree${qs ? `?${qs}` : ''}`,
    STATS: '/organizations/stats',
    EXPORT: (qs = '') => `/organizations/export${qs ? `?${qs}` : ''}`,
    IMPORT_TEMPLATE: (format: 'csv' | 'xlsx' = 'xlsx') =>
      `/organizations/import/template?format=${format}`,
    IMPORT: '/organizations/import',
    CREATE: '/organizations',
    DETAIL: (id: string | number) => `/organizations/${id}`,
    UPDATE: (id: string | number) => `/organizations/${id}`,
    DELETE: (id: string | number) => `/organizations/${id}`,
    MOVE_IMPACT: (id: string | number, newParentId: number | null) =>
      `/organizations/${id}/move-impact${newParentId !== null ? `?newParentId=${newParentId}` : ''}`,
    MOVE: (id: string | number) => `/organizations/${id}/move`,
    LOCK: (id: string | number) => `/organizations/${id}/lock`,
    UNLOCK: (id: string | number) => `/organizations/${id}/unlock`,
  },
  CODES: {
    BOOTSTRAP: (qs = '') => `/codes/bootstrap${qs ? `?${qs}` : ''}`,
    LIST_TYPES: (qs = '') => `/codes${qs ? `?${qs}` : ''}`,
    CREATE_TYPE: '/codes',
    UPDATE_TYPE: (typeCode: string) => `/codes/${encodeURIComponent(typeCode)}`,
    SYNC: '/codes/sync',
    EXPORT: (qs = '') => `/codes/export${qs ? `?${qs}` : ''}`,
    IMPORT_TEMPLATE: (format: 'csv' | 'xlsx' = 'xlsx') =>
      `/codes/import/template?format=${format}`,
    IMPORT: '/codes/import',
    VALUES: (typeCode: string, qs = '') =>
      `/codes/${encodeURIComponent(typeCode)}/values${qs ? `?${qs}` : ''}`,
    REORDER_VALUES: (typeCode: string) =>
      `/codes/${encodeURIComponent(typeCode)}/values/reorder`,
    IMPORT_BY_TYPE: (typeCode: string) =>
      `/codes/${encodeURIComponent(typeCode)}/values/import`,
    VALUE_BY_NUMERIC: (typeCode: string, numericCode: number) =>
      `/codes/${encodeURIComponent(typeCode)}/values/${numericCode}`,
    VALUE_USAGE: (typeCode: string, numericCode: number) =>
      `/codes/${encodeURIComponent(typeCode)}/values/${numericCode}/usage`,
  },
  SETTINGS: {
    LIST: (qs = '') => `/settings${qs ? `?${qs}` : ''}`,
    CREATE: '/settings',
    SYNC: '/settings/sync',
    GROUPS: (qs = '') => `/settings/groups${qs ? `?${qs}` : ''}`,
    RESOLVE: (qs = '') => `/settings/resolve${qs ? `?${qs}` : ''}`,
    BULK: '/settings/bulk',
    HISTORY: (qs = '') => `/settings/history${qs ? `?${qs}` : ''}`,
    DETAIL: (key: string, qs = '') =>
      `/settings/${encodeURIComponent(key)}${qs ? `?${qs}` : ''}`,
    KEY_SCOPES: (key: string, qs = '') =>
      `/settings/${encodeURIComponent(key)}/scopes${qs ? `?${qs}` : ''}`,
    KEY_HISTORY: (key: string, qs = '') =>
      `/settings/${encodeURIComponent(key)}/history${qs ? `?${qs}` : ''}`,
    FEATURE_FLAGS: {
      LIST: (qs = '') => `/feature-flags${qs ? `?${qs}` : ''}`,
      CREATE: '/feature-flags',
      SYNC: '/feature-flags/sync',
      EVALUATE: (qs = '') => `/feature-flags/evaluate${qs ? `?${qs}` : ''}`,
      HISTORY: (qs = '') => `/feature-flags/history${qs ? `?${qs}` : ''}`,
      DETAIL: (key: string) => `/feature-flags/${encodeURIComponent(key)}`,
      TOGGLE: (key: string) => `/feature-flags/${encodeURIComponent(key)}/toggle`,
      KEY_HISTORY: (key: string, qs = '') =>
        `/feature-flags/${encodeURIComponent(key)}/history${qs ? `?${qs}` : ''}`,
    },
    I18N: {
      SYNC: '/localization/sync',
      LOCALES: (qs = '') => `/localization/locales${qs ? `?${qs}` : ''}`,
      LOCALE_DETAIL: (code: string) => `/localization/locales/${encodeURIComponent(code)}`,
      TIMEZONES: (qs = '') => `/localization/timezones${qs ? `?${qs}` : ''}`,
      TIMEZONE_DETAIL: (code: string) => `/localization/timezones/${encodeURIComponent(code)}`,
      TRANSLATIONS: (qs = '') => `/localization/translations${qs ? `?${qs}` : ''}`,
    },
    SEQUENCES: {
      LIST: (qs = '') => `/sequences${qs ? `?${qs}` : ''}`,
      CREATE: '/sequences',
      SYNC: '/sequences/sync',
      PREVIEW: '/sequences/preview',
      HISTORY: (qs = '') => `/sequences/history${qs ? `?${qs}` : ''}`,
      DETAIL: (key: string) => `/sequences/${encodeURIComponent(key)}`,
      NEXT: (key: string) => `/sequences/${encodeURIComponent(key)}/next`,
      KEY_HISTORY: (key: string, qs = '') =>
        `/sequences/${encodeURIComponent(key)}/history${qs ? `?${qs}` : ''}`,
    },
    MENUS: {
      TREE: (position = 'SYSTEM_CONSOLE') =>
        `/navigation/menus/tree?position=${encodeURIComponent(position)}`,
      LIST: (qs = '') => `/navigation/menus${qs ? `?${qs}` : ''}`,
      CREATE: '/navigation/menus',
      SYNC: '/navigation/menus/sync',
      REORDER: '/navigation/menus/reorder',
      INVALIDATE_CACHE: '/navigation/menus/cache/invalidate',
      DETAIL: (code: string) => `/navigation/menus/${encodeURIComponent(code)}`,
      TOGGLE: (code: string) => `/navigation/menus/${encodeURIComponent(code)}/toggle`,
    },
  },
  FEATURE_FLAGS: {
    LIST: (qs = '') => `/feature-flags${qs ? `?${qs}` : ''}`,
    CREATE: '/feature-flags',
    SYNC: '/feature-flags/sync',
    EVALUATE: (qs = '') => `/feature-flags/evaluate${qs ? `?${qs}` : ''}`,
    HISTORY: (qs = '') => `/feature-flags/history${qs ? `?${qs}` : ''}`,
    DETAIL: (key: string) => `/feature-flags/${encodeURIComponent(key)}`,
    TOGGLE: (key: string) => `/feature-flags/${encodeURIComponent(key)}/toggle`,
    KEY_HISTORY: (key: string, qs = '') =>
      `/feature-flags/${encodeURIComponent(key)}/history${qs ? `?${qs}` : ''}`,
  },
  LOCALIZATION: {
    SYNC: '/localization/sync',
    LOCALES: (qs = '') => `/localization/locales${qs ? `?${qs}` : ''}`,
    LOCALE_DETAIL: (code: string) => `/localization/locales/${encodeURIComponent(code)}`,
    TIMEZONES: (qs = '') => `/localization/timezones${qs ? `?${qs}` : ''}`,
    TIMEZONE_DETAIL: (code: string) => `/localization/timezones/${encodeURIComponent(code)}`,
    TRANSLATIONS: (qs = '') => `/localization/translations${qs ? `?${qs}` : ''}`,
  },
  SEQUENCES: {
    LIST: (qs = '') => `/sequences${qs ? `?${qs}` : ''}`,
    CREATE: '/sequences',
    SYNC: '/sequences/sync',
    PREVIEW: '/sequences/preview',
    HISTORY: (qs = '') => `/sequences/history${qs ? `?${qs}` : ''}`,
    DETAIL: (key: string) => `/sequences/${encodeURIComponent(key)}`,
    NEXT: (key: string) => `/sequences/${encodeURIComponent(key)}/next`,
    KEY_HISTORY: (key: string, qs = '') =>
      `/sequences/${encodeURIComponent(key)}/history${qs ? `?${qs}` : ''}`,
  },
  NAVIGATION: {
    TREE: (position = 'SYSTEM_CONSOLE') =>
      `/navigation/menus/tree?position=${encodeURIComponent(position)}`,
    LIST: (qs = '') => `/navigation/menus${qs ? `?${qs}` : ''}`,
    CREATE: '/navigation/menus',
    SYNC: '/navigation/menus/sync',
    REORDER: '/navigation/menus/reorder',
    INVALIDATE_CACHE: '/navigation/menus/cache/invalidate',
    DETAIL: (code: string) => `/navigation/menus/${encodeURIComponent(code)}`,
    TOGGLE: (code: string) => `/navigation/menus/${encodeURIComponent(code)}/toggle`,
  },
  FILES: {
    STATS: '/files/stats',
    FOLDERS: (qs = '') => `/files/folders${qs ? `?${qs}` : ''}`,
    FOLDER_BY_ID: (id: string | number) => `/files/folders/${id}`,
    LIST: (qs = '') => `/files${qs ? `?${qs}` : ''}`,
    UPLOAD: '/files/upload',
    UPLOAD_BATCH: '/files/upload-batch',
    UPLOAD_CHUNKED_INIT: '/files/upload-chunked/init',
    UPLOAD_CHUNKED_PART: (uploadId: string) =>
      `/files/upload-chunked/${encodeURIComponent(uploadId)}/chunk`,
    UPLOAD_CHUNKED_COMPLETE: (uploadId: string) =>
      `/files/upload-chunked/${encodeURIComponent(uploadId)}/complete`,
    TRASH_PURGE_EXPIRED: '/files/trash/purge-expired',
    CLEANUP_UNUSED: '/files/cleanup-unused',
    DETAIL: (id: string | number) => `/files/${id}`,
    UPDATE: (id: string | number) => `/files/${id}`,
    DOWNLOAD: (id: string | number) => `/files/${id}/download`,
    STREAM: (id: string | number) => `/files/${id}/stream`,
    THUMBNAIL: (id: string | number) => `/files/${id}/thumbnail`,
    PUBLISH: (id: string | number) => `/files/${id}/publish`,
    QUARANTINE: (id: string | number) => `/files/${id}/quarantine`,
    VERIFY_INTEGRITY: (id: string | number) => `/files/${id}/verify-integrity`,
    TRASH: (id: string | number) => `/files/${id}/trash`,
    RESTORE: (id: string | number) => `/files/${id}/restore`,
    PURGE: (id: string | number) => `/files/${id}`,
    USAGES: (id: string | number) => `/files/${id}/usages`,
    USAGES_DETACH: (id: string | number) => `/files/${id}/usages/detach`,
    USAGE_BY_ID: (id: string | number, usageId: string | number) =>
      `/files/${id}/usages/${usageId}`,
    PERMISSIONS: (id: string | number) => `/files/${id}/permissions`,
    PERMISSION_BY_ID: (id: string | number, permissionId: string | number) =>
      `/files/${id}/permissions/${permissionId}`,
    TEMPORARY_LINK: (id: string | number) => `/files/${id}/temporary-link`,
    TEMPORARY_DOWNLOAD: (token: string) => `/files/temporary-download/${token}`,
  },
  NOTIFICATIONS: {
    CONFIG: (qs = '') => `/notifications/config${qs ? `?${qs}` : ''}`,
    UNREAD_COUNT: '/notifications/unread-count',
    INBOX: (qs = '') => `/notifications/inbox${qs ? `?${qs}` : ''}`,
    INBOX_BY_ID: (id: string | number) => `/notifications/inbox/${id}`,
    INBOX_READ: (id: string | number) => `/notifications/inbox/${id}/read`,
    INBOX_MARK_ALL_READ: '/notifications/inbox/mark-all-read',
    INBOX_ARCHIVE: (id: string | number) => `/notifications/inbox/${id}/archive`,
    PREFERENCES: '/notifications/preferences',
    SEND: '/notifications/send',
    DISPATCHES: (qs = '') => `/notifications/dispatches${qs ? `?${qs}` : ''}`,
    DISPATCH_BY_ID: (id: string | number) => `/notifications/dispatches/${id}`,
    TEMPLATES: (qs = '') => `/templates${qs ? `?${qs}` : ''}`,
    TEMPLATES_PREVIEW: '/templates/preview',
    TEMPLATES_RENDER_DOCUMENT: '/templates/render-document',
    TEMPLATE_BY_ID: (id: string | number) => `/templates/${id}`,
    TEMPLATE_VERSIONS_BY_ID: (id: string | number) => `/templates/${id}/versions`,
    TEMPLATE_PUBLISH_BY_ID: (id: string | number) => `/templates/${id}/publish`,
    TEMPLATE_ROLLBACK_BY_ID: (id: string | number) => `/templates/${id}/rollback`,
    TEMPLATE_USAGES_BY_ID: (id: string | number) => `/templates/${id}/usages`,
    TEMPLATE_USAGE_BY_USAGE_ID: (usageId: string | number) => `/templates/usages/${usageId}`,
    DELIVERIES: (qs = '') => `/notification-delivery/deliveries${qs ? `?${qs}` : ''}`,
    DELIVERIES_RETRY_DUE: '/notification-delivery/deliveries/retry-due',
    DELIVERY_RETRY_BY_ID: (id: string | number) => `/notification-delivery/deliveries/${id}/retry`,
    SUPPRESSIONS: (qs = '') => `/notification-delivery/suppressions${qs ? `?${qs}` : ''}`,
    SUPPRESSION_BY_ID: (id: string | number) => `/notification-delivery/suppressions/${id}`,
    PUSH_SUBSCRIPTIONS: '/notification-delivery/push-subscriptions',
    PUSH_SUBSCRIPTION_BY_ID: (id: string | number) =>
      `/notification-delivery/push-subscriptions/${id}`,
    QUOTA_SUMMARY: '/notification-delivery/quota-summary',
  },
  TEMPLATES: {
    LIST: (qs = '') => `/templates${qs ? `?${qs}` : ''}`,
    PREVIEW: '/templates/preview',
    RENDER_DOCUMENT: '/templates/render-document',
    BY_ID: (id: string | number) => `/templates/${id}`,
    VERSIONS_BY_ID: (id: string | number) => `/templates/${id}/versions`,
    PUBLISH_BY_ID: (id: string | number) => `/templates/${id}/publish`,
    ROLLBACK_BY_ID: (id: string | number) => `/templates/${id}/rollback`,
    USAGES_BY_ID: (id: string | number) => `/templates/${id}/usages`,
    USAGE_BY_USAGE_ID: (usageId: string | number) => `/templates/usages/${usageId}`,
  },
  NOTIFICATION_DELIVERY: {
    DELIVERIES: (qs = '') => `/notification-delivery/deliveries${qs ? `?${qs}` : ''}`,
    DELIVERIES_RETRY_DUE: '/notification-delivery/deliveries/retry-due',
    DELIVERY_RETRY_BY_ID: (id: string | number) => `/notification-delivery/deliveries/${id}/retry`,
    DELIVERY_STATUS_BY_ID: (id: string | number) =>
      `/notification-delivery/deliveries/${id}/status`,
    SUPPRESSIONS: (qs = '') => `/notification-delivery/suppressions${qs ? `?${qs}` : ''}`,
    SUPPRESSION_BY_ID: (id: string | number) => `/notification-delivery/suppressions/${id}`,
    PUSH_SUBSCRIPTIONS: '/notification-delivery/push-subscriptions',
    PUSH_SUBSCRIPTION_BY_ID: (id: string | number) =>
      `/notification-delivery/push-subscriptions/${id}`,
    QUOTA_SUMMARY: '/notification-delivery/quota-summary',
  },
  WORKFLOWS: {
    DEFINITIONS: (qs = '') => `/workflows/definitions${qs ? `?${qs}` : ''}`,
    DEFINITION_BY_ID: (id: string | number) => `/workflows/definitions/${id}`,
    DEFINITION_NEW_VERSION: (id: string | number) => `/workflows/definitions/${id}/new-version`,
    DEFINITION_STATES: (id: string | number) => `/workflows/definitions/${id}/states`,
    DEFINITION_TRANSITIONS: (id: string | number) => `/workflows/definitions/${id}/transitions`,
    INSTANCES: (qs = '') => `/workflows/instances${qs ? `?${qs}` : ''}`,
    INSTANCE_BY_ID: (id: string | number) => `/workflows/instances/${id}`,
    INSTANCE_START: '/workflows/instances/start',
    INSTANCE_TRANSITION: (id: string | number) => `/workflows/instances/${id}/transition`,
    INSTANCE_APPROVE: (id: string | number) => `/approvals/instances/${id}/decide`,
    INSTANCE_DELEGATE: (id: string | number) => `/approvals/instances/${id}/delegate`,
    INSTANCE_CANCEL: (id: string | number) => `/workflows/instances/${id}/cancel`,
    INSTANCE_HISTORIES: (id: string | number) => `/workflows/instances/${id}/histories`,
    SLA_SCAN_OVERDUE: '/workflows/sla/scan-overdue',
    COMMENTS: (qs = '') => `/comments${qs ? `?${qs}` : ''}`,
    COMMENT_BY_ID: (id: string | number) => `/comments/${id}`,
    TIMELINE: (qs = '') => `/comments/timeline${qs ? `?${qs}` : ''}`,
  },
  ORGANIZATION_MEMBERS: {
    LIST: (qs = '') => `/organization-members${qs ? `?${qs}` : ''}`,
    BY_USER_ID: (userId: string | number) => `/organization-members/${userId}`,
    MEMBERSHIPS: (userId: string | number) => `/organization-members/${userId}/memberships`,
    TRANSFER: (userId: string | number) => `/organization-members/${userId}/transfer`,
    MANAGERS: (userId: string | number) => `/organization-members/${userId}/managers`,
    HISTORY: (userId: string | number) => `/organization-members/${userId}/history`,
    SUBORDINATES: (userId: string | number, qs = '') =>
      `/organization-members/${userId}/subordinates${qs ? `?${qs}` : ''}`,
  },
  APPROVALS: {
    DELEGATIONS: (qs = '') => `/approvals/delegations${qs ? `?${qs}` : ''}`,
    DELEGATION_BY_ID: (id: string | number) => `/approvals/delegations/${id}`,
    DELEGATION_REVOKE: (id: string | number) => `/approvals/delegations/${id}/revoke`,
    INSTANCE_STEPS: (id: string | number) => `/approvals/instances/${id}/steps`,
    INSTANCE_DECIDE: (id: string | number) => `/approvals/instances/${id}/decide`,
    INSTANCE_DELEGATE: (id: string | number) => `/approvals/instances/${id}/delegate`,
  },
  COMMENTS: {
    LIST: (qs = '') => `/comments${qs ? `?${qs}` : ''}`,
    CREATE: '/comments',
    BY_ID: (id: string | number) => `/comments/${id}`,
    TIMELINE: (qs = '') => `/comments/timeline${qs ? `?${qs}` : ''}`,
  },
  CALENDAR: {
    EVENTS: (qs = '') => `/calendar/events${qs ? `?${qs}` : ''}`,
    OCCURRENCES: (qs = '') => `/calendar/occurrences${qs ? `?${qs}` : ''}`,
    EVENT_BY_ID: (id: string | number) => `/calendar/events/${id}`,
    EVENT_PARTICIPANTS: (id: string | number) => `/calendar/events/${id}/participants`,
    EVENT_PARTICIPANT_BY_ID: (id: string | number, participantId: string | number) =>
      `/calendar/events/${id}/participants/${participantId}`,
    EVENT_RSVP: (id: string | number) => `/calendar/events/${id}/rsvp`,
    EVENT_CANCEL: (id: string | number) => `/calendar/events/${id}/cancel`,
    EVENT_ACCESS: (id: string | number) => `/calendar/events/${id}/access`,
    EVENT_HISTORIES: (id: string | number, qs = '') =>
      `/calendar/events/${id}/histories${qs ? `?${qs}` : ''}`,
    EVENT_SYNC_EXTERNAL: (id: string | number) => `/calendar/events/${id}/sync`,
    CONFLICTS_CHECK: '/calendar/conflicts/check',
    REMINDERS_SCAN: '/calendar/reminders/scan',
    EVENT_REMINDERS: (id: string | number) => `/calendar/events/${id}/reminders`,
    INTEGRATION_PROVIDERS: '/calendar/integrations/providers',
    INTEGRATION_INBOUND_SYNC: (provider: string) =>
      `/calendar/integrations/${encodeURIComponent(provider)}/inbound-sync`,
  },
  CUSTOM_FIELDS: {
    ENTITIES: (qs = '') => `/custom-fields/entities${qs ? `?${qs}` : ''}`,
    HISTORIES: (qs = '') => `/custom-fields/histories${qs ? `?${qs}` : ''}`,
    FILTER: '/custom-fields/values/filter',
    DEFINITIONS: (qs = '') => `/custom-fields/definitions${qs ? `?${qs}` : ''}`,
    DEFINITION_BY_ID: (id: string | number) => `/custom-fields/definitions/${id}`,
    DEFINITION_OPTIONS: (id: string | number) => `/custom-fields/definitions/${id}/options`,
    DEFINITION_HISTORIES: (id: string | number, qs = '') =>
      `/custom-fields/definitions/${id}/histories${qs ? `?${qs}` : ''}`,
    VALUES_BY_RECORD: (entityCode: string, recordId: string | number, qs = '') =>
      `/custom-fields/values/${encodeURIComponent(entityCode)}/${encodeURIComponent(String(recordId))}${qs ? `?${qs}` : ''}`,
  },
  WEBHOOKS: {
    EVENTS: '/webhooks/events',
    ENDPOINTS: (qs = '') => `/webhooks/endpoints${qs ? `?${qs}` : ''}`,
    ENDPOINT_BY_ID: (id: string | number) => `/webhooks/endpoints/${id}`,
    ENDPOINT_ROTATE_SECRET: (id: string | number) => `/webhooks/endpoints/${id}/rotate-secret`,
    ENDPOINT_REACTIVATE: (id: string | number) => `/webhooks/endpoints/${id}/reactivate`,
    ENDPOINT_TEST: (id: string | number) => `/webhooks/endpoints/${id}/test`,
    DELIVERIES: (qs = '') => `/webhooks/deliveries${qs ? `?${qs}` : ''}`,
    DELIVERY_BY_ID: (id: string | number) => `/webhooks/deliveries/${id}`,
    DELIVERY_REPLAY: (id: string | number) => `/webhooks/deliveries/${id}/replay`,
  },
  INBOUND_WEBHOOKS: {
    PROVIDERS: (qs = '') => `/inbound-webhooks/providers${qs ? `?${qs}` : ''}`,
    PROVIDER_BY_ID: (id: string | number) => `/inbound-webhooks/providers/${id}`,
    PROVIDER_ROTATE_SECRET: (id: string | number) =>
      `/inbound-webhooks/providers/${id}/rotate-secret`,
    PROVIDER_SIMULATE: (id: string | number) => `/inbound-webhooks/providers/${id}/simulate`,
    RECEIVE_BY_PROVIDER: (providerCode: string) =>
      `/inbound-webhooks/receive/${encodeURIComponent(providerCode)}`,
    EVENTS: (qs = '') => `/inbound-webhooks/events${qs ? `?${qs}` : ''}`,
    EVENT_BY_ID: (id: string | number) => `/inbound-webhooks/events/${id}`,
    EVENT_REPROCESS: (id: string | number) => `/inbound-webhooks/events/${id}/reprocess`,
  },
  PAYMENTS: {
    DRIVERS: '/payments/drivers',
    PROVIDERS: (qs = '') => `/payments/providers${qs ? `?${qs}` : ''}`,
    PROVIDER_BY_ID: (id: string | number) => `/payments/providers/${id}`,
    TRANSACTIONS: (qs = '') => `/payments/transactions${qs ? `?${qs}` : ''}`,
    TRANSACTION_BY_ID: (id: string | number) => `/payments/transactions/${id}`,
    TRANSACTION_REFUNDS: (id: string | number) => `/payments/transactions/${id}/refunds`,
    TRANSACTION_SIMULATE_CALLBACK: (id: string | number) =>
      `/payments/transactions/${id}/simulate-callback`,
    REFUNDS: (qs = '') => `/payments/refunds${qs ? `?${qs}` : ''}`,
    CALLBACKS: (qs = '') => `/payments/callbacks${qs ? `?${qs}` : ''}`,
    CALLBACK_LOG_BY_ID: (id: string | number) => `/payments/callback-logs/${id}`,
    CALLBACK_RECEIVE: (providerCode: string) =>
      `/payments/callbacks/${encodeURIComponent(providerCode)}`,
    RECONCILIATIONS: (qs = '') => `/payments/reconciliations${qs ? `?${qs}` : ''}`,
    RECONCILIATION_RUN: '/payments/reconciliations/run',
    RECONCILIATION_BY_ID: (id: string | number, qs = '') =>
      `/payments/reconciliations/${id}${qs ? `?${qs}` : ''}`,
    RECONCILIATION_RESOLVE_ITEM: (id: string | number, itemId: string | number) =>
      `/payments/reconciliations/${id}/items/${itemId}/resolve`,
  },
  PROVIDER_REGISTRY: {
    CATALOG: '/provider-registry/catalog',
    DASHBOARD: (qs = '') => `/provider-registry/dashboard${qs ? `?${qs}` : ''}`,
    PROVIDERS: (qs = '') => `/provider-registry/providers${qs ? `?${qs}` : ''}`,
    PROVIDER_BY_ID: (id: string | number) => `/provider-registry/providers/${id}`,
    PROVIDER_SET_PRIMARY: (id: string | number) => `/provider-registry/providers/${id}/set-primary`,
    PROVIDER_PAUSE: (id: string | number) => `/provider-registry/providers/${id}/pause`,
    PROVIDER_RESUME: (id: string | number) => `/provider-registry/providers/${id}/resume`,
    PROVIDER_HEALTH_CHECK: (id: string | number) =>
      `/provider-registry/providers/${id}/health-check`,
    PROVIDER_HEALTH_CHECKS: (id: string | number, qs = '') =>
      `/provider-registry/providers/${id}/health-checks${qs ? `?${qs}` : ''}`,
    PROVIDER_OBSERVATIONS: (id: string | number) =>
      `/provider-registry/providers/${id}/observations`,
    HEALTH_CHECK_ALL: '/provider-registry/health-check-all',
    RESOLVE: '/provider-registry/resolve',
    UNIT_ASSIGNMENTS: (qs = '') => `/provider-registry/unit-assignments${qs ? `?${qs}` : ''}`,
    UNIT_ASSIGNMENT_BY_ID: (id: string | number) => `/provider-registry/unit-assignments/${id}`,
    HISTORIES: (qs = '') => `/provider-registry/histories${qs ? `?${qs}` : ''}`,
  },
  OUTBOX: {
    METRICS: '/outbox/metrics',
    EVENTS: (qs = '') => `/outbox/events${qs ? `?${qs}` : ''}`,
    EVENT_BY_ID: (id: string | number) => `/outbox/events/${id}`,
    EVENT_REPLAY: (id: string | number) => `/outbox/events/${id}/replay`,
    EVENTS_REPLAY_BATCH: '/outbox/events/replay-batch',
    CLEANUP: '/outbox/cleanup',
    PROCESS_NOW: '/outbox/process-now',
  },
  IDEMPOTENCY: {
    METRICS: (windowHours = 24) => `/idempotency/metrics?windowHours=${windowHours}`,
    RECORDS: (qs = '') => `/idempotency/records${qs ? `?${qs}` : ''}`,
    RECORD_BY_ID: (id: string | number) => `/idempotency/records/${id}`,
    REVOKE_RECORD: (id: string | number, reason?: string) =>
      `/idempotency/records/${id}${reason ? `?reason=${encodeURIComponent(reason)}` : ''}`,
    PURGE_EXPIRED: '/idempotency/purge-expired',
  },
  RECONCILIATION: {
    CATALOG: '/reconciliation/catalog',
    JOBS: (qs = '') => `/reconciliation/jobs${qs ? `?${qs}` : ''}`,
    JOB_BY_ID: (id: string | number) => `/reconciliation/jobs/${id}`,
    JOB_RUN: (id: string | number) => `/reconciliation/jobs/${id}/run`,
    RUNS: (qs = '') => `/reconciliation/runs${qs ? `?${qs}` : ''}`,
    RUN_BY_ID: (id: string | number) => `/reconciliation/runs/${id}`,
    DISCREPANCIES: (qs = '') => `/reconciliation/discrepancies${qs ? `?${qs}` : ''}`,
    DISCREPANCIES_REPORT: (qs = '') => `/reconciliation/discrepancies/report${qs ? `?${qs}` : ''}`,
    DISCREPANCIES_EXPORT: (qs = '') => `/reconciliation/discrepancies/export${qs ? `?${qs}` : ''}`,
    DISCREPANCY_BY_ID: (id: string | number) => `/reconciliation/discrepancies/${id}`,
    DISCREPANCY_ASSIGN: (id: string | number) => `/reconciliation/discrepancies/${id}/assign`,
    DISCREPANCY_STATUS: (id: string | number) => `/reconciliation/discrepancies/${id}/status`,
    REPAIRS: (qs = '') => `/reconciliation/repairs${qs ? `?${qs}` : ''}`,
    REPAIR_PREVIEW: '/reconciliation/repairs/preview',
    REPAIR_BY_ID: (id: string | number) => `/reconciliation/repairs/${id}`,
    REPAIR_APPROVE: (id: string | number) => `/reconciliation/repairs/${id}/approve`,
    REPAIR_REJECT: (id: string | number) => `/reconciliation/repairs/${id}/reject`,
    REPAIR_APPLY: (id: string | number) => `/reconciliation/repairs/${id}/apply`,
    REPAIR_COMPENSATE: (id: string | number) => `/reconciliation/repairs/${id}/compensate`,
  },
  INTERNAL_REQUESTS: {
    ROOT: '/internal-requests',
    LIST: (qs = '') => `/internal-requests${qs ? `?${qs}` : ''}`,
    STATS: '/internal-requests/stats',
    BY_ID: (id: string | number) => `/internal-requests/${id}`,
    SUBMIT: (id: string | number) => `/internal-requests/${id}/submit`,
    APPROVE: (id: string | number) => `/internal-requests/${id}/approve`,
    REJECT: (id: string | number) => `/internal-requests/${id}/reject`,
    IMPORT_TEMPLATE: (format: 'csv' | 'xlsx' = 'xlsx') =>
      `/internal-requests/import/template?format=${format}`,
    IMPORT_PREVIEW: '/internal-requests/import/preview',
    IMPORT_EXECUTE: '/internal-requests/import',
    EXPORT: (qs = '') => `/internal-requests/export${qs ? `?${qs}` : ''}`,
  },
  CREDENTIALS: {
    PASSWORD_SUGGEST: (count = 3, length = 16) =>
      `/credentials/password/suggest?count=${count}&length=${length}`,
    PASSWORD_CHANGE: '/credentials/password/change',
    PASSWORD_ADMIN_RESET: '/credentials/password/admin-reset',
    SECURITY_SETTINGS: '/credentials/security-settings',
  },
  MFA: {
    STATUS: '/mfa/status',
    TOTP_SETUP: '/mfa/totp/setup',
    TOTP_ENABLE: '/mfa/totp/enable',
    TRUSTED_DEVICES: '/mfa/trusted-devices',
    TRUSTED_DEVICE_BY_ID: (deviceId: string) =>
      `/mfa/trusted-devices/${encodeURIComponent(deviceId)}`,
    ADMIN_RESET: '/mfa/admin-reset',
    DISABLE: '/mfa/disable',
    RECOVERY_CODES: '/mfa/recovery-codes',
  },
  SESSIONS: {
    LIST: '/sessions',
    BY_ID: (sessionId: string | number) => `/sessions/${sessionId}`,
    REVOKE_ALL: '/sessions/revoke-all',
    LOGIN_HISTORY: (limit = 50) => `/sessions/login-history?limit=${limit}`,
    USER_LOGIN_HISTORY: (userId: string | number, limit = 50) =>
      `/sessions/users/${userId}/login-history?limit=${limit}`,
    USER_REVOKE_ALL: (userId: string | number) => `/sessions/users/${userId}/revoke`,
  },
} as const;
