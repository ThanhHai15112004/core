const PREFIX = 'ops';

export const SYSTEM_OPS_ROUTES = {
  PREFIX,
  PACKAGES: 'packages',
  EXECUTE_ACTION: 'packages/:packageId/actions/:actionId',
  OVERVIEW: 'overview',
  SYSTEM_INFO: 'system-info',
  MODULES: 'modules',
  OWNERSHIP: 'ownership',
  SECRETS: 'secrets',
  CONFIGURATION: 'configuration',
  SIDEBAR_SUMMARY: 'sidebar-summary',
  buildPackagesPath: () => `/${PREFIX}/packages`,
  buildExecuteActionPath: (packageId: string, actionId: string) =>
    `/${PREFIX}/packages/${packageId}/actions/${actionId}`,
  buildOverviewPath: () => `/${PREFIX}/overview`,
  buildSystemInfoPath: () => `/${PREFIX}/system-info`,
  buildModulesPath: () => `/${PREFIX}/modules`,
  buildOwnershipPath: () => `/${PREFIX}/ownership`,
  buildSecretsPath: () => `/${PREFIX}/secrets`,
  buildConfigurationPath: () => `/${PREFIX}/configuration`,
  buildSidebarSummaryPath: () => `/${PREFIX}/sidebar-summary`,
} as const;

const VERSIONING_PREFIX = 'ops/versioning';

export const SYSTEM_VERSIONING_ROUTES = {
  PREFIX: VERSIONING_PREFIX,
  MATRIX: 'matrix',
  UPDATES: 'updates',
  PREVIEW: 'preview',
  UPGRADE: 'upgrade',
  DEPRECATIONS: 'deprecations',
  ROLLBACK_GUIDE: 'rollback-guide',
  HISTORY: 'history',
  PROJECTS: 'projects',
  PROJECTS_REPORT: 'projects/report',
  RELEASE_READINESS: 'release-readiness',
  PILOT_FEEDBACK: 'pilot-feedback',
  PILOT_FEEDBACK_BY_ID: 'pilot-feedback/:id',
} as const;
