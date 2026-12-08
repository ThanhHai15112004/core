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
import { ROUTES } from '../../../routes/index';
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
  legacyRoute?: string;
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
  },
  // Hub 1: Identity, Access & Organizations (13)
  {
    id: 'users',
    group: 'identity',
    icon: Users,
    keywords: ['users', 'mfa', 'sessions', 'credentials', 'accounts'],
    phase: 2,
    modules: ['users', 'credentials', 'mfa', 'sessions'],
    legacyRoute: ROUTES.USERS,
  },
  {
    id: 'roles',
    group: 'identity',
    icon: KeyRound,
    keywords: ['roles', 'permissions', 'rbac', 'privileged'],
    phase: 2,
    modules: ['roles', 'permissions', 'privileged-access'],
    legacyRoute: ROUTES.ROLES,
  },
  {
    id: 'organizations',
    group: 'identity',
    icon: Building2,
    keywords: ['organizations', 'units', 'departments', 'members'],
    phase: 2,
    modules: ['organizations', 'organization-members'],
    legacyRoute: ROUTES.ORGANIZATIONS,
  },
  {
    id: 'access',
    group: 'identity',
    icon: ShieldCheck,
    keywords: ['auth', 'sso', 'scim', 'service-accounts', 'federated'],
    phase: 2,
    modules: ['auth', 'machine-identities', 'federated-identity', 'identity-provisioning'],
    legacyRoute: ROUTES.AUTH,
  },
  // Hub 2: Platform Configuration & Navigation (7)
  {
    id: 'codes',
    group: 'platform',
    icon: Code2,
    keywords: ['codes', 'lookup', 'enum', 'catalog'],
    phase: 3,
    modules: ['codes'],
    legacyRoute: ROUTES.CODES,
  },
  {
    id: 'settings',
    group: 'platform',
    icon: SlidersHorizontal,
    keywords: ['settings', 'config', 'parameters'],
    phase: 3,
    modules: ['settings'],
    legacyRoute: ROUTES.SETTINGS,
  },
  {
    id: 'feature-flags',
    group: 'platform',
    icon: Flag,
    keywords: ['feature-flags', 'rollout', 'toggle'],
    phase: 3,
    modules: ['feature-flags'],
  },
  {
    id: 'localization-sequences',
    group: 'platform',
    icon: Globe,
    keywords: ['i18n', 'locales', 'timezones', 'sequences', 'numbering'],
    phase: 3,
    modules: ['localization', 'sequences'],
  },
  {
    id: 'navigation-fields',
    group: 'platform',
    icon: Navigation,
    keywords: ['navigation', 'menus', 'custom-fields', 'metadata'],
    phase: 3,
    modules: ['navigation', 'custom-fields'],
    legacyRoute: ROUTES.CUSTOM_FIELDS,
  },
  // Hub 3: Workflows, Collaboration & Scheduling (5)
  {
    id: 'workflows',
    group: 'workspace',
    icon: GitBranch,
    keywords: ['workflows', 'approvals', 'kanban', 'sla'],
    phase: 4,
    modules: ['workflows', 'approvals'],
    legacyRoute: ROUTES.WORKFLOWS,
  },
  {
    id: 'calendar-templates',
    group: 'workspace',
    icon: CalendarDays,
    keywords: ['calendar', 'events', 'templates', 'comments'],
    phase: 4,
    modules: ['calendar', 'templates', 'comments'],
    legacyRoute: ROUTES.CALENDAR,
  },
  // Hub 4: Content, Data & Notifications (7)
  {
    id: 'files',
    group: 'data',
    icon: FolderOpen,
    keywords: ['files', 'media', 'folders', 'storage'],
    phase: 4,
    modules: ['files'],
    legacyRoute: ROUTES.FILES,
  },
  {
    id: 'data-hub',
    group: 'data',
    icon: UploadCloud,
    keywords: ['imports', 'exports', 'reports', 'search'],
    phase: 4,
    modules: ['imports', 'exports', 'reports', 'search'],
  },
  {
    id: 'notifications',
    group: 'data',
    icon: Bell,
    keywords: ['notifications', 'delivery', 'email', 'sms', 'push'],
    phase: 4,
    modules: ['notifications', 'notification-delivery'],
    legacyRoute: ROUTES.NOTIFICATIONS,
  },
  // Hub 5: Integrations, Payments & Reliability (7)
  {
    id: 'providers-payments',
    group: 'integrations',
    icon: CreditCard,
    keywords: ['providers', 'payments', 'gateway'],
    phase: 5,
    modules: ['provider-registry', 'payments'],
    legacyRoute: ROUTES.PAYMENTS,
  },
  {
    id: 'webhooks',
    group: 'integrations',
    icon: Webhook,
    keywords: ['webhooks', 'inbound', 'outbound', 'events'],
    phase: 5,
    modules: ['webhooks', 'inbound-webhooks'],
    legacyRoute: ROUTES.WEBHOOKS,
  },
  {
    id: 'reliability',
    group: 'integrations',
    icon: DatabaseZap,
    keywords: ['outbox', 'idempotency', 'reconciliation'],
    phase: 5,
    modules: ['outbox', 'idempotency', 'reconciliation'],
    legacyRoute: ROUTES.OUTBOX,
  },
  // Hub 6: Audit, Data Governance & Compliance (3)
  {
    id: 'governance',
    group: 'governance',
    icon: FileCheck2,
    keywords: ['audit', 'compliance', 'data-governance', 'pii'],
    phase: 6,
    modules: ['audit', 'data-governance', 'compliance'],
  },
];

const PAGE_MAP = new Map<AdminPageId, AdminPageDef>(ADMIN_PAGES.map((p) => [p.id, p]));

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
