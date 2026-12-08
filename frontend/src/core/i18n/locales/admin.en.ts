import type { AdminTranslation } from './admin.vi';
import { adminAccessEn } from './admin-access.en';
import { adminCalendarTemplatesEn } from './admin-calendar-templates.en';
import { adminCodesEn } from './admin-codes.en';
import { adminDataHubEn } from './admin-data-hub.en';
import { adminFeatureFlagsEn } from './admin-feature-flags.en';
import { adminFilesEn } from './admin-files.en';
import { adminGovernanceEn } from './admin-governance.en';
import { adminLocalizationSequencesEn } from './admin-localization-sequences.en';
import { adminNavigationFieldsEn } from './admin-navigation-fields.en';
import { adminNotificationsEn } from './admin-notifications.en';
import { adminOrganizationsEn } from './admin-organizations.en';
import { adminProvidersPaymentsEn } from './admin-providers-payments.en';
import { adminReliabilityEn } from './admin-reliability.en';
import { adminRolesEn } from './admin-roles.en';
import { adminSettingsEn } from './admin-settings.en';
import { adminUsersEn } from './admin-users.en';
import { adminWebhooksEn } from './admin-webhooks.en';
import { adminWorkflowsEn } from './admin-workflows.en';

export const adminEn: AdminTranslation = {
  users: adminUsersEn,
  roles: adminRolesEn,
  organizations: adminOrganizationsEn,
  access: adminAccessEn,
  codes: adminCodesEn,
  settings: adminSettingsEn,
  featureFlags: adminFeatureFlagsEn,
  localizationSequences: adminLocalizationSequencesEn,
  navigationFields: adminNavigationFieldsEn,
  workflows: adminWorkflowsEn,
  calendarTemplates: adminCalendarTemplatesEn,
  files: adminFilesEn,
  dataHub: adminDataHubEn,
  notifications: adminNotificationsEn,
  providersPayments: adminProvidersPaymentsEn,
  webhooks: adminWebhooksEn,
  reliability: adminReliabilityEn,
  governance: adminGovernanceEn,
  brand: {
    title: 'Core Admin',
    subtitle: 'Enterprise Console',
  },
  nav: {
    group: {
      overview: 'Overview',
      identity: 'Identity & Org',
      platform: 'Platform Config',
      workspace: 'Workflows',
      data: 'Data & Alerts',
      integrations: 'Integrations',
      governance: 'Governance',
    },
    page: {
      overview: 'Overview',
      users: 'Users',
      roles: 'Roles & Access',
      organizations: 'Organizations',
      access: 'Auth & SSO',
      codes: 'Dynamic Codes',
      settings: 'Settings',
      'feature-flags': 'Feature Flags',
      'localization-sequences': 'i18n & Sequences',
      'navigation-fields': 'Menus & Fields',
      workflows: 'Workflows',
      'calendar-templates': 'Calendar & Templates',
      files: 'Files & Media',
      'data-hub': 'Import / Export',
      notifications: 'Notifications',
      'providers-payments': 'Providers & Pay',
      webhooks: 'Webhooks',
      reliability: 'Reliability',
      governance: 'Audit & Compliance',
    },
  },
  shell: {
    searchPlaceholder: 'Search pages, actions…',
    monitoring: 'Monitoring',
    notifications: 'Notifications',
    noNotifications: 'No new notifications',
    markAllRead: 'Mark all read',
    profile: 'Account',
    logout: 'Sign out',
    loggedOut: 'Signed out',
    checkingSession: 'Checking session…',
    refresh: 'Refresh',
  },
  auth: {
    title: 'Core Admin',
    subtitle: 'Enterprise administration sign in',
    identifier: 'Email or username',
    identifierPlaceholder: 'admin@company.com',
    password: 'Password',
    passwordPlaceholder: 'Enter password',
    signIn: 'Sign in',
    signingIn: 'Signing in…',
    mfaTitle: 'Two-factor authentication',
    mfaCode: 'Verification code',
    mfaPlaceholder: '6-digit code',
    verifyMfa: 'Verify',
    backToLogin: 'Back',
    invalidCredentials: 'Invalid credentials',
    openMonitoring: 'Open Ops Monitoring',
  },
  overview: {
    morning: 'Good morning',
    afternoon: 'Good afternoon',
    evening: 'Good evening',
    d7: '7D',
    d30: '30D',
    users: 'Users',
    activeRate: '{{count}} active',
    orgsAndRoles: 'Orgs & Roles',
    rolesUnit: '{{count}} roles',
    workflows: 'Approvals',
    pendingCount: '{{count}} in progress',
    storage: 'Storage',
    filesCount: '{{count}} files',
    activityTitle: 'Logins & Audit Activity',
    loginsOk: 'Successful logins',
    loginsFail: 'Failed',
    auditEvents: 'Audit events',
    successRate: 'Success rate',
    activeSessions: 'Recent activity',
    viewUsers: 'Manage users',
    growthTitle: 'Security & Health Ratio',
    distributionTitle: 'Operational health',
    mfaCoverage: 'MFA',
    orgActiveRate: 'Units',
    storageRatio: 'Auth pass',
    approvalsTitle: 'Workflows & Approvals',
    recentUsersTitle: 'Recent users',
    recentAuditTitle: 'Recent audit logs',
    hubsTitle: 'Quick hubs',
    noApprovals: 'No pending workflows',
    noUsers: 'No users found',
    noAudit: 'No audit events yet',
    viewAll: 'Open',
    mfaOn: 'MFA enabled',
    mfaOff: 'MFA disabled',
    statusActive: 'Active',
    statusPending: 'Pending',
    statusLocked: 'Locked',
    hubUsersDesc: 'Accounts, MFA, Sessions',
    hubSettingsDesc: 'Settings, Codes',
    hubWorkflowsDesc: 'Flows, Kanban',
    hubFilesDesc: 'Folders, Media',
    hubWebhooksDesc: 'Outbound & Inbound',
    hubAuditDesc: 'Audit, Compliance',
  },
  forbidden: {
    badge: '403 · Forbidden',
    title: 'Access denied to {{page}}',
    description:
      'Your current account does not hold the required RBAC permissions for this administration module. Contact an administrator or return to Overview.',
    requiredPermissions: 'Requires at least one of the following permissions',
    backOverview: 'Back to Overview',
  },
};
