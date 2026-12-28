import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  Building2,
  CalendarDays,
  Code2,
  CreditCard,
  DatabaseZap,
  FileCheck2,
  Flag,
  FolderOpen,
  GitBranch,
  Globe,
  KeyRound,
  LayoutDashboard,
  Navigation,
  ShieldCheck,
  SlidersHorizontal,
  UploadCloud,
  Users,
  Webhook,
} from 'lucide-react';
import { ADMIN_BASE_PATH } from './admin.constants';

export type AdminGroupId =
  | 'overview'
  | 'identity'
  | 'platform'
  | 'workspace'
  | 'data'
  | 'integrations'
  | 'governance';

export type AdminPageId =
  | 'overview'
  | 'users'
  | 'roles'
  | 'organizations'
  | 'access'
  | 'codes'
  | 'settings'
  | 'feature-flags'
  | 'localization-sequences'
  | 'navigation-fields'
  | 'workflows'
  | 'calendar-templates'
  | 'files'
  | 'data-hub'
  | 'notifications'
  | 'providers-payments'
  | 'webhooks'
  | 'reliability'
  | 'governance';

export interface AdminPageDef {
  id: AdminPageId;
  group: AdminGroupId;
  icon: LucideIcon;
  keywords: readonly string[];
  phase: number;
  modules: readonly string[];
  /** Cần ít nhất 1 quyền trong danh sách (hoặc rỗng nếu mọi tài khoản Admin đã xác thực đều truy cập được). */
  requiredAnyPermissions: readonly string[];
}

export const ADMIN_GROUPS: readonly { id: AdminGroupId; defaultCollapsed?: boolean }[] = [
  { id: 'overview' },
  { id: 'identity' },
  { id: 'platform', defaultCollapsed: true },
  { id: 'workspace', defaultCollapsed: true },
  { id: 'data', defaultCollapsed: true },
  { id: 'integrations', defaultCollapsed: true },
  { id: 'governance', defaultCollapsed: true },
];

export const ADMIN_PAGES: readonly AdminPageDef[] = [
  {
    id: 'overview',
    group: 'overview',
    icon: LayoutDashboard,
    keywords: ['dashboard', 'home', 'bento', 'summary'],
    phase: 1,
    modules: ['users', 'roles', 'organizations', 'workflows', 'files', 'audit'],
    requiredAnyPermissions: [],
  },
  // Hub 1: Identity, Access & Organizations
  {
    id: 'users',
    group: 'identity',
    icon: Users,
    keywords: ['users', 'mfa', 'sessions', 'credentials', 'accounts'],
    phase: 2,
    modules: ['users', 'credentials', 'mfa', 'sessions'],
    requiredAnyPermissions: ['users.read', 'users.manage', 'users.update', 'users.create'],
  },
  {
    id: 'roles',
    group: 'identity',
    icon: KeyRound,
    keywords: ['roles', 'permissions', 'rbac', 'privileged'],
    phase: 2,
    modules: ['roles', 'permissions', 'privileged-access'],
    requiredAnyPermissions: [
      'roles.read',
      'roles.manage',
      'permissions.read',
      'permissions.manage',
      'privileged-access.read',
      'privileged-access.manage',
    ],
  },
  {
    id: 'organizations',
    group: 'identity',
    icon: Building2,
    keywords: ['organizations', 'units', 'departments', 'members'],
    phase: 2,
    modules: ['organizations', 'organization-members'],
    requiredAnyPermissions: [
      'organizations.read',
      'organizations.manage',
      'organization-members.read',
      'organization-members.manage',
    ],
  },
  {
    id: 'access',
    group: 'identity',
    icon: ShieldCheck,
    keywords: ['auth', 'sso', 'scim', 'service-accounts', 'federated'],
    phase: 2,
    modules: ['auth', 'machine-identities', 'federated-identity', 'identity-provisioning'],
    requiredAnyPermissions: [
      'auth.settings.read',
      'auth.settings.write',
      'federated-identity.read',
      'federated-identity.manage',
      'identity-provisioning.read',
      'identity-provisioning.manage',
      'users.read',
    ],
  },
  // Hub 2: Platform Configuration & Navigation
  {
    id: 'codes',
    group: 'platform',
    icon: Code2,
    keywords: ['codes', 'lookup', 'enum', 'catalog'],
    phase: 3,
    modules: ['codes'],
    requiredAnyPermissions: ['codes.read', 'codes.manage'],
  },
  {
    id: 'settings',
    group: 'platform',
    icon: SlidersHorizontal,
    keywords: ['settings', 'config', 'parameters'],
    phase: 3,
    modules: ['settings'],
    requiredAnyPermissions: ['settings.read', 'settings.manage'],
  },
  {
    id: 'feature-flags',
    group: 'platform',
    icon: Flag,
    keywords: ['feature-flags', 'rollout', 'toggle'],
    phase: 3,
    modules: ['feature-flags'],
    requiredAnyPermissions: [
      'feature-flags.read',
      'feature-flags.manage',
      'settings.read',
      'settings.manage',
    ],
  },
  {
    id: 'localization-sequences',
    group: 'platform',
    icon: Globe,
    keywords: ['i18n', 'locales', 'timezones', 'sequences', 'numbering'],
    phase: 3,
    modules: ['localization', 'sequences'],
    requiredAnyPermissions: [
      'localization.read',
      'localization.manage',
      'sequences.read',
      'sequences.manage',
      'settings.read',
      'settings.manage',
    ],
  },
  {
    id: 'navigation-fields',
    group: 'platform',
    icon: Navigation,
    keywords: ['navigation', 'menus', 'custom-fields', 'metadata'],
    phase: 3,
    modules: ['navigation', 'custom-fields'],
    requiredAnyPermissions: [
      'navigation.read',
      'navigation.manage',
      'custom-fields.read',
      'custom-fields.manage',
      'settings.read',
      'settings.manage',
    ],
  },
  // Hub 3: Workflows, Collaboration & Scheduling
  {
    id: 'workflows',
    group: 'workspace',
    icon: GitBranch,
    keywords: ['workflows', 'approvals', 'kanban', 'sla'],
    phase: 4,
    modules: ['workflows', 'approvals'],
    requiredAnyPermissions: [
      'workflows.read',
      'workflows.manage',
      'workflows.execute',
      'approvals.read',
      'approvals.decide',
      'approvals.delegate',
    ],
  },
  {
    id: 'calendar-templates',
    group: 'workspace',
    icon: CalendarDays,
    keywords: ['calendar', 'events', 'templates', 'comments'],
    phase: 4,
    modules: ['calendar', 'templates', 'comments'],
    requiredAnyPermissions: [
      'calendar.read',
      'calendar.manage',
      'templates.read',
      'templates.manage',
      'comments.read',
      'comments.manage',
    ],
  },
  // Hub 4: Content, Data & Notifications
  {
    id: 'files',
    group: 'data',
    icon: FolderOpen,
    keywords: ['files', 'media', 'folders', 'storage'],
    phase: 4,
    modules: ['files'],
    requiredAnyPermissions: ['files.read', 'files.upload', 'files.manage', 'files.download'],
  },
  {
    id: 'data-hub',
    group: 'data',
    icon: UploadCloud,
    keywords: ['imports', 'exports', 'reports', 'search'],
    phase: 4,
    modules: ['imports', 'exports', 'reports', 'search'],
    requiredAnyPermissions: [
      'imports.read',
      'imports.execute',
      'exports.read',
      'exports.execute',
      'reports.read',
      'reports.execute',
      'search.read',
      'search.manage',
      'users.export',
    ],
  },
  {
    id: 'notifications',
    group: 'data',
    icon: Bell,
    keywords: ['notifications', 'delivery', 'email', 'sms', 'push'],
    phase: 4,
    modules: ['notifications', 'notification-delivery'],
    requiredAnyPermissions: [
      'notifications.read',
      'notifications.manage',
      'notifications.send',
      'notification-delivery.read',
      'notification-delivery.manage',
    ],
  },
  // Hub 5: Integrations, Payments & Reliability
  {
    id: 'providers-payments',
    group: 'integrations',
    icon: CreditCard,
    keywords: ['providers', 'payments', 'gateway'],
    phase: 5,
    modules: ['provider-registry', 'payments'],
    requiredAnyPermissions: [
      'provider-registry.read',
      'provider-registry.manage',
      'payments.read',
      'payments.manage',
    ],
  },
  {
    id: 'webhooks',
    group: 'integrations',
    icon: Webhook,
    keywords: ['webhooks', 'inbound', 'outbound', 'events'],
    phase: 5,
    modules: ['webhooks', 'inbound-webhooks'],
    requiredAnyPermissions: [
      'webhooks.read',
      'webhooks.manage',
      'inbound-webhooks.read',
      'inbound-webhooks.manage',
    ],
  },
  {
    id: 'reliability',
    group: 'integrations',
    icon: DatabaseZap,
    keywords: ['outbox', 'idempotency', 'reconciliation'],
    phase: 5,
    modules: ['outbox', 'idempotency', 'reconciliation'],
    requiredAnyPermissions: [
      'outbox.read',
      'outbox.manage',
      'idempotency.read',
      'idempotency.manage',
      'reconciliation.read',
      'reconciliation.job.manage',
      'reconciliation.discrepancy.manage',
    ],
  },
  // Hub 6: Audit, Data Governance & Compliance
  {
    id: 'governance',
    group: 'governance',
    icon: FileCheck2,
    keywords: ['audit', 'compliance', 'data-governance', 'pii'],
    phase: 6,
    modules: ['audit', 'data-governance', 'compliance'],
    requiredAnyPermissions: [
      'audit.read',
      'roles.read',
      'data-governance.read',
      'data-governance.manage',
      'compliance.read',
      'compliance.manage',
    ],
  },
];

const PAGE_MAP = new Map<AdminPageId, AdminPageDef>(ADMIN_PAGES.map((p) => [p.id, p]));

/**
 * Tab nào cần module nào. Khóa là đoạn cuối của đường dẫn, chuỗi rỗng là tab mặc định.
 * Trang không có ở đây thì các tab cùng ẩn/hiện theo trang.
 */
const TAB_MODULES: Partial<Record<AdminPageId, Readonly<Record<string, string>>>> = {
  roles: { '': 'roles', matrix: 'permissions', scopes: 'roles', privileged: 'privileged-access' },
  organizations: { '': 'organizations', members: 'organization-members' },
  access: {
    '': 'auth',
    machine: 'machine-identities',
    sso: 'federated-identity',
    scim: 'identity-provisioning',
  },
  'localization-sequences': {
    '': 'localization',
    timezones: 'localization',
    translations: 'localization',
    sequences: 'sequences',
  },
  'navigation-fields': { '': 'navigation', fields: 'custom-fields', history: 'custom-fields' },
  workflows: { '': 'workflows', definitions: 'workflows', delegations: 'approvals' },
  'calendar-templates': { '': 'calendar', templates: 'templates', comments: 'comments' },
  'data-hub': { '': 'imports', exports: 'exports', reports: 'reports', search: 'search' },
  notifications: {
    '': 'notifications',
    deliveries: 'notification-delivery',
    suppressions: 'notification-delivery',
    config: 'notifications',
  },
  'providers-payments': {
    '': 'provider-registry',
    routing: 'provider-registry',
    payments: 'payments',
    reconciliation: 'payments',
  },
  webhooks: {
    '': 'webhooks',
    deliveries: 'webhooks',
    'inbound-providers': 'inbound-webhooks',
    'inbound-events': 'inbound-webhooks',
  },
  reliability: {
    '': 'outbox',
    idempotency: 'idempotency',
    reconciliation: 'reconciliation',
    repairs: 'reconciliation',
  },
  governance: {
    '': 'audit',
    privacy: 'data-governance',
    dsar: 'data-governance',
    compliance: 'compliance',
  },
};

export const QUICK_HUB_IDS: readonly AdminPageId[] = [
  'users',
  'settings',
  'workflows',
  'files',
  'webhooks',
  'governance',
];

export function getAdminPagePath(id: AdminPageId): string {
  return id === 'overview' ? ADMIN_BASE_PATH : `${ADMIN_BASE_PATH}/${id}`;
}

export function resolveAdminPage(raw: string | null | undefined): AdminPageId {
  if (!raw) return 'overview';
  const seg = raw.trim().replace(/^\/+/, '').split(/[/?]/)[0]?.toLowerCase() ?? '';
  return PAGE_MAP.has(seg as AdminPageId) ? (seg as AdminPageId) : 'overview';
}

export function getAdminPageDef(id: AdminPageId): AdminPageDef {
  return PAGE_MAP.get(id) ?? ADMIN_PAGES[0];
}

/** Tab đang mở theo đường dẫn và module nó cần; `null` nếu tab không có module riêng. */
export function getAdminTab(pathname: string): { module: string; isDefault: boolean } | null {
  const [pageId, segment = ''] = pathname.slice(ADMIN_BASE_PATH.length).split('/').filter(Boolean);
  const tabs = TAB_MODULES[pageId as AdminPageId];
  if (!tabs) return null;
  const tabModule = segment ? tabs[segment.toLowerCase()] : undefined;
  return tabModule ? { module: tabModule, isDefault: false } : { module: tabs['']!, isDefault: true };
}

/** Đường dẫn tab đầu tiên còn dùng được của một trang; không còn tab nào thì trả `null`. */
export function findActiveTabPath(
  pageId: AdminPageId,
  isActive: (moduleName: string) => boolean,
): string | null {
  const activeTab = Object.entries(TAB_MODULES[pageId] ?? {}).find(([, module]) => isActive(module));
  if (!activeTab) return null;
  const [segment] = activeTab;
  return segment ? `${getAdminPagePath(pageId)}/${segment}` : getAdminPagePath(pageId);
}

export function canAccessAdminPage(
  page: AdminPageDef,
  isSuperAdmin: boolean,
  hasPermission: (permission: string) => boolean,
): boolean {
  if (isSuperAdmin) return true;
  if (page.requiredAnyPermissions.length === 0) return true;
  return page.requiredAnyPermissions.some((perm) => hasPermission(perm));
}
