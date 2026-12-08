import { fetchApi, fetchApiWithMeta } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';

export interface AdminRecentUser {
  id: number;
  fullName: string;
  email: string;
  primaryRole: string;
  status: 'active' | 'pending' | 'locked';
  mfaEnabled: boolean;
  createdAt: string | null;
}

export interface AdminWorkflowItem {
  id: number | string;
  code: string;
  title: string;
  stateName: string;
  status: string;
  updatedAt: string | null;
}

export interface AdminAuditItem {
  id: number | string;
  actor: string;
  action: string;
  module: string;
  createdAt: string;
}

export interface AdminDailyActivityPoint {
  dateKey: string;
  label: string;
  loginsOk: number;
  loginsFail: number;
  auditCount: number;
}

export interface AdminDashboardSummary {
  days: 7 | 30;
  usersTotal: number;
  usersActive: number;
  usersPending: number;
  usersLocked: number;
  mfaEnabledRatio: number | null;
  rolesTotal: number;
  orgsTotal: number;
  orgsActive: number;
  workflowsTotal: number;
  workflowsPending: number;
  filesTotal: number;
  filesBytes: number;
  storageQuotaBytes: number | null;
  loginSuccessRate: number | null;
  auditTotal: number;
  dailyActivity: AdminDailyActivityPoint[];
  recentUsers: AdminRecentUser[];
  pendingWorkflows: AdminWorkflowItem[];
  recentAudits: AdminAuditItem[];
}

export interface AdminNotificationItem {
  id: number | string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string | null;
}

export interface AdminNotificationsSnapshot {
  unreadCount: number;
  items: AdminNotificationItem[];
}

type UnknownRecord = Record<string, unknown>;

function isRecord(val: unknown): val is UnknownRecord {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function asNumber(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function asString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function extractList(payload: unknown): UnknownRecord[] {
  if (Array.isArray(payload)) return payload.filter(isRecord);
  if (isRecord(payload)) {
    const items = payload.items ?? payload.rows ?? payload.data ?? payload.records;
    if (Array.isArray(items)) return items.filter(isRecord);
  }
  return [];
}

function mapUserStatus(raw: UnknownRecord): 'active' | 'pending' | 'locked' {
  const name = asString(raw.statusName ?? raw.statusLabel ?? raw.status).toLowerCase();
  const code = typeof raw.status === 'number' ? raw.status : -1;
  if (name.includes('lock') || name.includes('suspend') || code === 3) return 'locked';
  if (name.includes('pend') || name.includes('invit') || code === 0 || code === 2) return 'pending';
  return 'active';
}

function buildDateBuckets(days: 7 | 30): AdminDailyActivityPoint[] {
  const buckets: AdminDailyActivityPoint[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    buckets.push({
      dateKey: `${yyyy}-${mm}-${dd}`,
      label: `${dd}/${mm}`,
      loginsOk: 0,
      loginsFail: 0,
      auditCount: 0,
    });
  }
  return buckets;
}

function toDateKey(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const adminDashboardApi = {
  async getSummary(days: 7 | 30 = 7): Promise<AdminDashboardSummary> {
    const [usersRes, rolesRes, orgStatsRes, fileStatsRes, wfRes, auditRes, loginRes] =
      await Promise.allSettled([
        fetchApiWithMeta<unknown>(API_ROUTES.USERS.LIST('page=1&limit=10')),
        fetchApiWithMeta<unknown>(API_ROUTES.ROLES.LIST('page=1&limit=50')),
        fetchApi<unknown>(API_ROUTES.ORGANIZATIONS.STATS),
        fetchApi<unknown>(API_ROUTES.FILES.STATS),
        fetchApiWithMeta<unknown>(API_ROUTES.WORKFLOWS.INSTANCES('page=1&limit=8')),
        fetchApiWithMeta<unknown>(API_ROUTES.AUDIT.LOGS('page=1&limit=40')),
        fetchApi<unknown>(API_ROUTES.AUTH.LOGIN_HISTORY(50)),
      ]);

    const userRows = usersRes.status === 'fulfilled' ? extractList(usersRes.value.data) : [];
    const usersTotal =
      usersRes.status === 'fulfilled'
        ? asNumber(usersRes.value.meta?.total, userRows.length)
        : 0;

    let usersActive = 0;
    let usersPending = 0;
    let usersLocked = 0;
    let mfaEnabledCount = 0;

    const recentUsers: AdminRecentUser[] = userRows.slice(0, 6).map((u) => {
      const st = mapUserStatus(u);
      if (st === 'active') usersActive += 1;
      else if (st === 'pending') usersPending += 1;
      else usersLocked += 1;
      const mfaEnabled = Boolean(u.mfaEnabled);
      if (mfaEnabled) mfaEnabledCount += 1;
      const roles = Array.isArray(u.roles) ? u.roles : [];
      const firstRole = roles[0];
      const primaryRole = isRecord(firstRole)
        ? asString(firstRole.name ?? firstRole.code, '-')
        : typeof firstRole === 'string'
          ? firstRole
          : '-';
      return {
        id: asNumber(u.id, 0),
        fullName:
          asString(u.fullName) ||
          `${asString(u.firstName)} ${asString(u.lastName)}`.trim() ||
          asString(u.username, 'User'),
        email: asString(u.email),
        primaryRole,
        status: st,
        mfaEnabled,
        createdAt: typeof u.createdAt === 'string' ? u.createdAt : null,
      };
    });

    if (userRows.length > 6) {
      for (const u of userRows.slice(6)) {
        const st = mapUserStatus(u);
        if (st === 'active') usersActive += 1;
        else if (st === 'pending') usersPending += 1;
        else usersLocked += 1;
        if (u.mfaEnabled) mfaEnabledCount += 1;
      }
    }

    const mfaEnabledRatio =
      userRows.length > 0 ? Math.round((mfaEnabledCount / userRows.length) * 100) : null;

    const roleRows = rolesRes.status === 'fulfilled' ? extractList(rolesRes.value.data) : [];
    const rolesTotal =
      rolesRes.status === 'fulfilled'
        ? asNumber(rolesRes.value.meta?.total, roleRows.length)
        : 0;

    const orgStats =
      orgStatsRes.status === 'fulfilled' && isRecord(orgStatsRes.value) ? orgStatsRes.value : {};
    const orgsTotal = asNumber(orgStats.total ?? orgStats.totalUnits, 0);
    const orgsActive = asNumber(orgStats.active ?? orgStats.activeUnits, orgsTotal);

    const fileStats =
      fileStatsRes.status === 'fulfilled' && isRecord(fileStatsRes.value) ? fileStatsRes.value : {};
    const filesTotal = asNumber(fileStats.totalFiles ?? fileStats.totalCount ?? fileStats.count, 0);
    const filesBytes = asNumber(fileStats.totalSize ?? fileStats.totalBytes ?? fileStats.usedBytes, 0);
    const quotaRaw = asNumber(fileStats.quotaBytes ?? fileStats.maxBytes, 0);
    const storageQuotaBytes = quotaRaw > 0 ? quotaRaw : null;

    const wfRows = wfRes.status === 'fulfilled' ? extractList(wfRes.value.data) : [];
    const workflowsTotal =
      wfRes.status === 'fulfilled' ? asNumber(wfRes.value.meta?.total, wfRows.length) : 0;
    const pendingWorkflows: AdminWorkflowItem[] = wfRows.slice(0, 5).map((wf) => ({
      id: typeof wf.id === 'number' || typeof wf.id === 'string' ? wf.id : '-',
      code: asString(wf.referenceCode ?? wf.code ?? wf.id, '#'),
      title: asString(wf.title ?? wf.subject ?? wf.definitionName, 'Workflow'),
      stateName: asString(wf.currentStateName ?? wf.stateName ?? wf.status, 'PENDING'),
      status: asString(wf.status, 'IN_PROGRESS'),
      updatedAt: typeof wf.updatedAt === 'string' ? wf.updatedAt : null,
    }));
    const workflowsPending = wfRows.filter((w) => {
      const s = asString(w.status).toUpperCase();
      return s !== 'COMPLETED' && s !== 'APPROVED' && s !== 'CANCELLED' && s !== 'REJECTED';
    }).length;

    const auditRows = auditRes.status === 'fulfilled' ? extractList(auditRes.value.data) : [];
    const auditTotal =
      auditRes.status === 'fulfilled'
        ? asNumber(auditRes.value.meta?.total, auditRows.length)
        : 0;
    const recentAudits: AdminAuditItem[] = auditRows.slice(0, 5).map((a) => ({
      id: typeof a.id === 'number' || typeof a.id === 'string' ? a.id : '-',
      actor: asString(a.actorEmail ?? a.actorName ?? a.username, 'system'),
      action: asString(a.action ?? a.eventType, 'UPDATE'),
      module: asString(a.module ?? a.resourceType, 'core'),
      createdAt: asString(a.createdAt, new Date().toISOString()),
    }));

    const loginRows = loginRes.status === 'fulfilled' ? extractList(loginRes.value) : [];
    const buckets = buildDateBuckets(days);
    const bucketMap = new Map(buckets.map((b) => [b.dateKey, b]));

    let okCount = 0;
    let totalLogin = 0;
    for (const row of loginRows) {
      const success = row.success !== false && asString(row.status).toUpperCase() !== 'FAILED';
      totalLogin += 1;
      if (success) okCount += 1;
      const key = toDateKey(row.createdAt ?? row.attemptedAt ?? row.loggedInAt);
      const target = key ? bucketMap.get(key) : undefined;
      if (target) {
        if (success) target.loginsOk += 1;
        else target.loginsFail += 1;
      }
    }

    for (const row of auditRows) {
      const key = toDateKey(row.createdAt);
      const target = key ? bucketMap.get(key) : undefined;
      if (target) target.auditCount += 1;
    }

    const loginSuccessRate =
      totalLogin > 0 ? Math.round((okCount / totalLogin) * 100) : null;

    return {
      days,
      usersTotal,
      usersActive,
      usersPending,
      usersLocked,
      mfaEnabledRatio,
      rolesTotal,
      orgsTotal,
      orgsActive,
      workflowsTotal,
      workflowsPending,
      filesTotal,
      filesBytes,
      storageQuotaBytes,
      loginSuccessRate,
      auditTotal,
      dailyActivity: buckets,
      recentUsers,
      pendingWorkflows,
      recentAudits,
    };
  },

  async getNotifications(): Promise<AdminNotificationsSnapshot> {
    const [countRes, inboxRes] = await Promise.allSettled([
      fetchApi<unknown>(API_ROUTES.NOTIFICATIONS.UNREAD_COUNT),
      fetchApi<unknown>(API_ROUTES.NOTIFICATIONS.INBOX('page=1&limit=6')),
    ]);

    const unreadCount =
      countRes.status === 'fulfilled' && isRecord(countRes.value)
        ? asNumber(countRes.value.unreadCount ?? countRes.value.count, 0)
        : 0;
    const rows = inboxRes.status === 'fulfilled' ? extractList(inboxRes.value) : [];
    const items: AdminNotificationItem[] = rows.map((n) => ({
      id: typeof n.id === 'number' || typeof n.id === 'string' ? n.id : '-',
      title: asString(n.title ?? n.subject, 'Notification'),
      body: asString(n.message ?? n.body),
      isRead: Boolean(n.isRead ?? n.readAt),
      createdAt: typeof n.createdAt === 'string' ? n.createdAt : null,
    }));
    return { unreadCount, items };
  },

  async markAllNotificationsRead(): Promise<void> {
    await fetchApi(API_ROUTES.NOTIFICATIONS.INBOX_MARK_ALL_READ, { method: 'POST' });
  },
};
