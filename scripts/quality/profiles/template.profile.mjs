/**
 * Starter Quality Evaluation Profile Template for ANY Core Framework Module / Page.
 *
 * Copy to `scripts/quality/profiles/<module-id>.profile.mjs` and run:
 *   npm run quality:scorecard -- --profile <module-id> --api-url http://localhost:3006 --serve-dist
 */
export default {
  id: 'example-module',
  name: 'Example Module Quality Profile',
  description: 'Copy and customize routes, endpoints, RBAC checks, and bundle budgets for any page/module.',
  apiPrefix: '/api/v1',
  criteriaWeights: {
    apiPerformance: 25,
    pageLoad: 25,
    security: 20,
    bundleBudget: 10,
    codeHygiene: 10,
    custom: 10, // Automatically redistributed when customChecks is empty
  },
  auth: {
    loginPath: '/auth/login',
    logoutPath: '/auth/logout',
    storageKeys: {
      // Standard IAM / main app keys (from `frontend/src/core/services/api.ts`)
      accessToken: 'core_iam_access_token',
      refreshToken: 'core_iam_refresh_token',
    },
  },
  authGuardCheck: {
    protectedPath: '/users',
    expectedRedirectPrefix: '/login',
  },
  pages: [
    { id: 'login', path: '/login', authRequired: false },
    { id: 'users', path: '/users', authRequired: true },
    { id: 'roles', path: '/roles', authRequired: true },
  ],
  apiEndpoints: [
    { method: 'GET', path: '/health', authRequired: false, budgetColdMs: 120, budgetWarmMs: 50 },
    { method: 'GET', path: '/users?page=1&limit=20', authRequired: true, budgetColdMs: 300, budgetWarmMs: 120 },
    { method: 'GET', path: '/roles?page=1&limit=20', authRequired: true, budgetColdMs: 300, budgetWarmMs: 120 },
  ],
  burstEndpoint: { method: 'GET', path: '/users?page=1&limit=20', authRequired: true },
  rbacChecks: [
    { method: 'GET', path: '/users?page=1&limit=20', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
    { method: 'GET', path: '/roles?page=1&limit=20', expectedUnauthStatuses: [401, 403], expectedLowPrivStatus: 403 },
  ],
  bundleBudget: {
    coreShellPrefix: 'index-',
    maxCoreShellGzipKb: 100,
    moduleEntryPrefix: '',
    maxModuleEntryGzipKb: 45,
    pageChunkPrefixes: ['UsersManagementPage-', 'RolesManagementPage-'],
    maxPageGzipKb: 45,
    maxAvgPageGzipKb: 30,
  },
  customChecks: [],
};
