import {
  fetchApi,
  fetchApiWithMeta,
  isModuleDisabled,
  type PaginationMeta,
} from '@core/services/api';
import { moduleSwitchApi } from '@core/services/module-switch.api';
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

/** `null` = không có số liệu (module đang tắt hoặc tải lỗi), khác với 0. */
export interface AdminDashboardSummary {
  days: 7 | 30;
  usersTotal: number | null;
  usersActive: number | null;
  mfaEnabledRatio: number | null;
  rolesTotal: number | null;
  orgsTotal: number | null;
  orgsActive: number | null;
  workflowsTotal: number | null;
  workflowsPending: number | null;
  filesTotal: number | null;
  filesBytes: number | null;
  storageQuotaBytes: number | null;
  loginSuccessRate: number | null;
  auditTotal: number | null;
  dailyActivity: AdminDailyActivityPoint[];
  recentUsers: AdminRecentUser[] | null;
  pendingWorkflows: AdminWorkflowItem[] | null;
  recentAudits: AdminAuditItem[] | null;
  /** Lỗi của những phần tải không được. */
  errors?: unknown[];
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

/** Tổng số dòng của một danh sách; `null` nếu chưa tải được. Module kiểm toán trả tổng ở `totalItems`. */
function totalOf(response: { data: unknown; meta?: PaginationMeta } | null): number | null {
  if (!response) return null;
  const meta: { total?: number; totalItems?: number } = response.meta ?? {};
  return asNumber(meta.total ?? meta.totalItems, extractList(response.data).length);
}

/** Tính phần trăm làm tròn; `null` nếu thiếu số liệu hoặc tổng bằng 0. */
function percentOf(part: number | null, total: number | null): number | null {
  return part !== null && total ? Math.round((part / total) * 100) : null;
}

/** Lấy kết quả đã tải được; `null` nếu lỗi hoặc không gọi. */
function loaded<T>(result: PromiseSettledResult<T | null>): T | null {
  return result.status === 'fulfilled' ? result.value : null;
}

export const adminDashboardApi = {
  async getSummary(days: 7 | 30 = 7): Promise<AdminDashboardSummary> {
    // Không đọc được trạng thái module thì coi như bật hết
    const enabled = await moduleSwitchApi.getActive().then(
      (state) => state.enabledModules,
      () => undefined,
    );
    const callIfOn = <T>(moduleName: string, request: () => Promise<T>): Promise<T | null> =>
      !enabled || enabled.includes(moduleName) ? request() : Promise.resolve(null);

    const results = await Promise.allSettled([
      callIfOn('users', () => fetchApiWithMeta<unknown>(API_ROUTES.USERS.LIST('page=1&limit=6'))),
      callIfOn('users', () =>
        fetchApiWithMeta<unknown>(API_ROUTES.USERS.LIST('page=1&limit=1&status=ACTIVE')),
      ),
      callIfOn('users', () =>
        fetchApiWithMeta<unknown>(API_ROUTES.USERS.LIST('page=1&limit=1&mfaEnabled=true')),
      ),
      callIfOn('roles', () => fetchApiWithMeta<unknown>(API_ROUTES.ROLES.LIST('page=1&limit=50'))),
      callIfOn('organizations', () => fetchApi<unknown>(API_ROUTES.ORGANIZATIONS.STATS)),
      callIfOn('files', () => fetchApi<unknown>(API_ROUTES.FILES.STATS)),
      callIfOn('workflows', () =>
        fetchApiWithMeta<unknown>(API_ROUTES.WORKFLOWS.INSTANCES('page=1&limit=1')),
      ),
      callIfOn('workflows', () =>
        fetchApiWithMeta<unknown>(API_ROUTES.WORKFLOWS.INSTANCES('page=1&limit=5&status=RUNNING')),
      ),
      callIfOn('audit', () => fetchApiWithMeta<unknown>(API_ROUTES.AUDIT.LOGS('page=1&limit=40'))),
      callIfOn('auth', () => fetchApi<unknown>(API_ROUTES.AUTH.LOGIN_HISTORY(50))),
    ]);
    const [
      usersRes,
      activeUsersRes,
      mfaUsersRes,
      rolesRes,
      orgStatsRes,
      fileStatsRes,
      workflowsRes,
      runningWorkflowsRes,
      auditRes,
      loginRes,
    ] = results;
    const errors = results.flatMap((r) =>
      r.status === 'rejected' && !isModuleDisabled(r.reason) ? [r.reason as unknown] : [],
    );

    const users = loaded(usersRes);
    const usersTotal = totalOf(users);
    const recentUsers: AdminRecentUser[] = extractList(users?.data).map((u) => {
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
        status: mapUserStatus(u),
        mfaEnabled: Boolean(u.mfaEnabled),
        createdAt: typeof u.createdAt === 'string' ? u.createdAt : null,
      };
    });

    const orgStatsValue = loaded(orgStatsRes);
    const orgStats = isRecord(orgStatsValue) ? orgStatsValue : null;
    const orgsTotal = orgStats ? asNumber(orgStats.total ?? orgStats.totalUnits, 0) : null;
    const orgsActive = orgStats
      ? asNumber(orgStats.active ?? orgStats.activeUnits, orgsTotal ?? 0)
      : null;

    const fileStatsValue = loaded(fileStatsRes);
    const fileStats = isRecord(fileStatsValue) ? fileStatsValue : null;
    const filesTotal = fileStats
      ? asNumber(fileStats.totalActiveFiles ?? fileStats.totalFiles, 0)
      : null;
    const filesBytes = fileStats
      ? asNumber(fileStats.totalActiveBytes ?? fileStats.totalBytes, 0)
      : null;
    const quotaRaw = asNumber(fileStats?.quotaBytes ?? fileStats?.maxBytes, 0);
    const storageQuotaBytes = quotaRaw > 0 ? quotaRaw : null;

    const runningWorkflows = loaded(runningWorkflowsRes);
    const pendingWorkflows: AdminWorkflowItem[] = extractList(runningWorkflows?.data).map((wf) => ({
      id: typeof wf.id === 'number' || typeof wf.id === 'string' ? wf.id : '-',
      code: asString(wf.workflowCode, '#'),
      title: asString(wf.title, 'Workflow'),
      stateName: asString(wf.currentStateName ?? wf.currentStateCode, 'PENDING'),
      status: asString(wf.statusName, 'RUNNING'),
      updatedAt: typeof wf.updatedAt === 'string' ? wf.updatedAt : null,
    }));

    const audits = loaded(auditRes);
    const auditRows = extractList(audits?.data);
    const recentAudits: AdminAuditItem[] = auditRows.slice(0, 5).map((a) => ({
      id: typeof a.id === 'number' || typeof a.id === 'string' ? a.id : '-',
      actor: asString(a.actorIdentifier, 'system'),
      action: asString(a.action ?? a.eventType, 'UPDATE'),
      module: asString(a.module ?? a.resourceType, 'core'),
      createdAt: asString(a.createdAt, new Date().toISOString()),
    }));

    // Lịch sử còn có đăng xuất, đổi mật khẩu…; ở đây chỉ đếm các lần đăng nhập
    const loginRows = extractList(loaded(loginRes)).filter(
      (row) => row.eventTypeName === 'LOGIN_SUCCESS' || row.eventTypeName === 'LOGIN_FAILED',
    );
    // Một nguồn của biểu đồ bị lỗi thì không vẽ, để không hiện cột 0 giả
    const isChartBroken = loginRes.status === 'rejected' || auditRes.status === 'rejected';
    const buckets = buildDateBuckets(days);
    const bucketMap = new Map(buckets.map((b) => [b.dateKey, b]));

    let okCount = 0;
    for (const row of loginRows) {
      const success = row.eventTypeName === 'LOGIN_SUCCESS';
      if (success) okCount += 1;
      const key = toDateKey(row.createdAt);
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

    return {
      days,
      usersTotal,
      usersActive: totalOf(loaded(activeUsersRes)),
      mfaEnabledRatio: percentOf(totalOf(loaded(mfaUsersRes)), usersTotal),
      rolesTotal: totalOf(loaded(rolesRes)),
      orgsTotal,
      orgsActive,
      workflowsTotal: totalOf(loaded(workflowsRes)),
      workflowsPending: totalOf(runningWorkflows),
      filesTotal,
      filesBytes,
      storageQuotaBytes,
      loginSuccessRate: percentOf(okCount, loginRows.length),
      auditTotal: totalOf(audits),
      dailyActivity: isChartBroken ? [] : buckets,
      recentUsers: users ? recentUsers : null,
      pendingWorkflows: runningWorkflows ? pendingWorkflows : null,
      recentAudits: audits ? recentAudits : null,
      errors,
    };
  },

  async getNotifications(): Promise<AdminNotificationsSnapshot> {
    const [count, inbox] = await Promise.all([
      fetchApi<unknown>(API_ROUTES.NOTIFICATIONS.UNREAD_COUNT),
      fetchApi<unknown>(API_ROUTES.NOTIFICATIONS.INBOX('page=1&limit=6')),
    ]);

    const unreadCount = isRecord(count) ? asNumber(count.unreadCount ?? count.count, 0) : 0;
    const rows = extractList(inbox);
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
