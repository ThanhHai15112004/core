import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  Clock,
  GitBranch,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Users,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useActiveModules } from '@core/hooks/useActiveModules';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE, formatBytes, formatNumber, formatPercent } from '@core/lib/format';
import { Link } from '@core/router';
import { RelativeTime, UsageBar } from '@core/ui/blocks';
import { DonutGauge, Sparkline } from '@core/ui/charts';
import { Button, Hint } from '@core/ui/primitives';
import {
  canAccessAdminPage,
  getAdminPageDef,
  getAdminPagePath,
  QUICK_HUB_IDS,
} from '../../constants/navigation';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminDashboardApi } from '../../services/admin-dashboard.api';
import { LoadErrorBanner } from '../../shell/LoadErrorBanner';
import {
  ActivityBarChart,
  MiniStackedBars,
  MiniVerticalBars,
  SessionAreaChart,
} from './BentoCharts';

function getGreetingKey(): 'morning' | 'afternoon' | 'evening' {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export const AdminOverviewPage: React.FC = () => {
  const { t, locale } = useLocale();
  const { user, isSuperAdmin, hasPermission } = useAdminAuth();
  const { isActive, isAnyActive } = useActiveModules();
  const [days, setDays] = useState<7 | 30>(7);

  const { data, isFetching, refetch } = useLiveQuery(
    ['admin', 'overview-summary', days],
    () => adminDashboardApi.getSummary(days),
  );

  /** Số liệu của một module; module đang tắt hoặc tải lỗi thì hiện gạch ngang, không hiện 0. */
  const countOf = (moduleName: string, value: number | null | undefined) =>
    isActive(moduleName) && value != null ? formatNumber(value, locale) : NO_VALUE;

  /** Câu hiện trong ô danh sách không có dòng nào: module tắt, tải lỗi hay thật sự trống. */
  const emptyText = (moduleName: string, rows: unknown[] | null | undefined, emptyKey: string) =>
    t(!isActive(moduleName) ? 'ui.moduleOff.title' : rows === null ? 'ui.state.error' : emptyKey);

  const greetingName = user?.fullName || user?.username || '';
  const greeting = `${t(`admin.overview.${getGreetingKey()}`)}${greetingName ? `, ${greetingName}` : ''}`;

  const sparkValues = useMemo(
    () => (data?.dailyActivity ?? []).slice(-7).map((p) => p.loginsOk + p.auditCount),
    [data],
  );

  /** Phần trăm dung lượng đã dùng; chưa đặt hạn mức thì không có để hiện. */
  const storagePercent = useMemo(() => {
    if (!data?.storageQuotaBytes || data.filesBytes === null) return null;
    return Math.min(100, Math.round((data.filesBytes / data.storageQuotaBytes) * 100));
  }, [data]);

  const orgActiveRatio = useMemo(() => {
    if (!data || !data.orgsTotal || data.orgsActive === null) return null;
    return Math.round((data.orgsActive / data.orgsTotal) * 100);
  }, [data]);

  const recentMiniBars = sparkValues.slice(-6);

  const hubDescriptions: Record<string, string> = {
    users: t('admin.overview.hubUsersDesc'),
    settings: t('admin.overview.hubSettingsDesc'),
    workflows: t('admin.overview.hubWorkflowsDesc'),
    files: t('admin.overview.hubFilesDesc'),
    webhooks: t('admin.overview.hubWebhooksDesc'),
    governance: t('admin.overview.hubAuditDesc'),
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Compact Greeting + Period Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight text-fg">{greeting}</h2>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-panel p-0.5">
            {([7, 30] as const).map((d) => {
              const active = days === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    active ? 'bg-primary text-primary-fg' : 'text-muted hover:text-fg',
                  )}
                >
                  {t(`admin.overview.d${d}`)}
                </button>
              );
            })}
          </div>

          <Hint content={t('admin.shell.refresh')}>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => void refetch()}
              aria-label={t('admin.shell.refresh')}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} />
            </Button>
          </Hint>
        </div>
      </div>

      <LoadErrorBanner errors={data?.errors ?? []} onRetry={() => void refetch()} />

      {/* Row 1: 4 Bento KPI Cards with Icon Badges & Mini-Charts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Users */}
        <Link
          to={getAdminPagePath('users')}
          className="group flex flex-col justify-between gap-3 rounded-bento border border-border bg-panel p-4 shadow-sm transition-colors hover:border-border-strong"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-pastel-mint-bg text-pastel-mint-fg">
                <Users className="size-4" />
              </span>
              <span className="text-xs font-medium text-muted">{t('admin.overview.users')}</span>
            </div>
            <span className="rounded-full bg-pastel-mint-bg px-2 py-0.5 text-2xs font-medium tabular-nums text-pastel-mint-fg">
              {t('admin.overview.activeRate', { count: countOf('users', data?.usersActive) })}
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-fg">
              {countOf('users', data?.usersTotal)}
            </span>
            <MiniStackedBars values={recentMiniBars} />
          </div>
        </Link>

        {/* KPI 2: Orgs & Roles */}
        <Link
          to={getAdminPagePath('organizations')}
          className="group flex flex-col justify-between gap-3 rounded-bento border border-border bg-panel p-4 shadow-sm transition-colors hover:border-border-strong"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-pastel-sky-bg text-pastel-sky-fg">
                <Building2 className="size-4" />
              </span>
              <span className="text-xs font-medium text-muted">
                {t('admin.overview.orgsAndRoles')}
              </span>
            </div>
            <span className="rounded-full bg-pastel-sky-bg px-2 py-0.5 text-2xs font-medium tabular-nums text-pastel-sky-fg">
              {t('admin.overview.rolesUnit', { count: countOf('roles', data?.rolesTotal) })}
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-fg">
              {countOf('organizations', data?.orgsTotal)}
            </span>
            <MiniVerticalBars values={recentMiniBars} />
          </div>
        </Link>

        {/* KPI 3: Workflows & Approvals */}
        <Link
          to={getAdminPagePath('workflows')}
          className="group flex flex-col justify-between gap-3 rounded-bento border border-border bg-panel p-4 shadow-sm transition-colors hover:border-border-strong"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-pastel-amber-bg text-pastel-amber-fg">
                <GitBranch className="size-4" />
              </span>
              <span className="text-xs font-medium text-muted">{t('admin.overview.workflows')}</span>
            </div>
            <span className="rounded-full bg-pastel-amber-bg px-2 py-0.5 text-2xs font-medium tabular-nums text-pastel-amber-fg">
              {t('admin.overview.pendingCount', { count: countOf('workflows', data?.workflowsPending) })}
            </span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-fg">
              {countOf('workflows', data?.workflowsTotal)}
            </span>
            <Sparkline values={sparkValues} tone="ok" smooth className="max-w-28" />
          </div>
        </Link>

        {/* KPI 4: Storage & Files */}
        <Link
          to={getAdminPagePath('files')}
          className="group flex items-center justify-between gap-3 rounded-bento border border-border bg-panel p-4 shadow-sm transition-colors hover:border-border-strong"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-pastel-violet-bg text-pastel-violet-fg">
                <HardDrive className="size-4" />
              </span>
              <span className="text-xs font-medium text-muted">{t('admin.overview.storage')}</span>
            </div>
            <div className="text-2xl font-bold tracking-tight tabular-nums text-fg">
              {isActive('files') && data?.filesBytes != null ? formatBytes(data.filesBytes) : NO_VALUE}
            </div>
            <div className="text-2xs tabular-nums text-muted">
              {t('admin.overview.filesCount', { count: countOf('files', data?.filesTotal) })}
            </div>
          </div>
          <DonutGauge percent={isActive('files') ? storagePercent : null} size="sm" tone="info" />
        </Link>
      </div>

      {/* Row 2: Asymmetric Bento Grid (8 cols Activity Chart + 4 cols Health Ratios) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left 8 cols */}
        <div className="flex flex-col justify-between gap-4 rounded-bento border border-border bg-panel p-5 shadow-sm lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Activity className="size-4 text-muted" />
              <span>{t('admin.overview.activityTitle')}</span>
            </div>
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-2xs font-medium tabular-nums text-accent-soft-fg">
              {t(`admin.overview.d${days}`)}
            </span>
          </div>

          <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-12">
            <div className="md:col-span-8">
              <ActivityBarChart
                points={data?.dailyActivity ?? []}
                okLabel={t('admin.overview.loginsOk')}
                auditLabel={t('admin.overview.auditEvents')}
                ariaLabel={t('admin.overview.activityTitle')}
              />
            </div>

            <div className="space-y-2.5 md:col-span-4">
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg p-3">
                <span className="text-xs text-muted">{t('admin.overview.successRate')}</span>
                <span className="text-sm font-bold tabular-nums text-pastel-mint-fg">
                  {formatPercent(data?.loginSuccessRate ?? null)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg p-3">
                <span className="text-xs text-muted">{t('admin.overview.auditEvents')}</span>
                <span className="text-sm font-bold tabular-nums text-fg">
                  {countOf('audit', data?.auditTotal)}
                </span>
              </div>
              <Link
                to={getAdminPagePath('users')}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-fg transition-colors hover:bg-primary-hover"
              >
                <span>{t('admin.overview.viewUsers')}</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Right 4 cols */}
        <div className="flex flex-col justify-between gap-4 rounded-bento border border-border bg-panel p-5 shadow-sm lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-fg">
              {t('admin.overview.distributionTitle')}
            </span>
            <span className="rounded-full bg-pastel-mint-bg px-2 py-0.5 text-2xs font-medium tabular-nums text-pastel-mint-fg">
              {formatPercent(data?.loginSuccessRate ?? null)}
            </span>
          </div>

          <SessionAreaChart
            points={data?.dailyActivity ?? []}
            seriesLabel={t('admin.overview.activeSessions')}
            ariaLabel={t('admin.overview.activeSessions')}
          />

          <div className="space-y-2.5 border-t border-border pt-3">
            <UsageBar
              label={t('admin.overview.mfaCoverage')}
              percent={data?.mfaEnabledRatio ?? null}
              tone="ok"
            />
            <UsageBar
              label={t('admin.overview.orgActiveRate')}
              percent={orgActiveRatio}
              tone="info"
            />
            <UsageBar
              label={t('admin.overview.storageRatio')}
              percent={data?.loginSuccessRate ?? null}
              tone="ok"
            />
          </div>
        </div>
      </div>

      {/* Row 3: 3 Operational Bento Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Card 1: Pending Workflows */}
        <div className="flex flex-col gap-3 rounded-bento border border-border bg-panel p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <GitBranch className="size-4 text-muted" />
              <span>{t('admin.overview.approvalsTitle')}</span>
            </div>
            <Hint content={t('admin.overview.viewAll')}>
              <Link
                to={getAdminPagePath('workflows')}
                className="inline-flex size-7 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:bg-panel-2 hover:text-fg"
                aria-label={t('admin.overview.viewAll')}
              >
                <ArrowRight className="size-3.5" />
              </Link>
            </Hint>
          </div>

          {(data?.pendingWorkflows?.length ?? 0) === 0 ? (
            <div className="flex flex-1 items-center justify-center py-8 text-xs text-muted">
              {emptyText('workflows', data?.pendingWorkflows, 'admin.overview.noApprovals')}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data?.pendingWorkflows?.map((wf) => (
                <div key={String(wf.id)} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-fg">{wf.title}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted">
                      <span className="font-mono">{wf.code}</span>
                      {wf.updatedAt && <RelativeTime value={wf.updatedAt} />}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-pastel-amber-bg px-2 py-0.5 text-2xs font-medium text-pastel-amber-fg">
                    {wf.stateName}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card 2: Recent Users */}
        <div className="flex flex-col gap-3 rounded-bento border border-border bg-panel p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Users className="size-4 text-muted" />
              <span>{t('admin.overview.recentUsersTitle')}</span>
            </div>
            <Hint content={t('admin.overview.viewAll')}>
              <Link
                to={getAdminPagePath('users')}
                className="inline-flex size-7 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:bg-panel-2 hover:text-fg"
                aria-label={t('admin.overview.viewAll')}
              >
                <ArrowRight className="size-3.5" />
              </Link>
            </Hint>
          </div>

          {(data?.recentUsers?.length ?? 0) === 0 ? (
            <div className="flex flex-1 items-center justify-center py-8 text-xs text-muted">
              {emptyText('users', data?.recentUsers, 'admin.overview.noUsers')}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data?.recentUsers?.slice(0, 5).map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-panel-2 text-2xs font-semibold text-fg">
                      {getInitials(u.fullName)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-fg">{u.fullName}</div>
                      <div className="truncate text-2xs text-muted">{u.email}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Hint content={u.primaryRole}>
                      <span className="max-w-24 truncate rounded-md border border-border bg-bg px-2 py-0.5 text-2xs font-medium text-fg-2">
                        {u.primaryRole}
                      </span>
                    </Hint>
                    <Hint content={u.mfaEnabled ? t('admin.overview.mfaOn') : t('admin.overview.mfaOff')}>
                      <span className={u.mfaEnabled ? 'text-pastel-mint-fg' : 'text-muted'}>
                        {u.mfaEnabled ? (
                          <ShieldCheck className="size-4" />
                        ) : (
                          <ShieldOff className="size-4" />
                        )}
                      </span>
                    </Hint>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card 3: Recent Audit Logs */}
        <div className="flex flex-col gap-3 rounded-bento border border-border bg-panel p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Clock className="size-4 text-muted" />
              <span>{t('admin.overview.recentAuditTitle')}</span>
            </div>
            <Hint content={t('admin.overview.viewAll')}>
              <Link
                to={getAdminPagePath('governance')}
                className="inline-flex size-7 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:bg-panel-2 hover:text-fg"
                aria-label={t('admin.overview.viewAll')}
              >
                <ArrowRight className="size-3.5" />
              </Link>
            </Hint>
          </div>

          {(data?.recentAudits?.length ?? 0) === 0 ? (
            <div className="flex flex-1 items-center justify-center py-8 text-xs text-muted">
              {emptyText('audit', data?.recentAudits, 'admin.overview.noAudit')}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data?.recentAudits?.map((ev) => (
                <div key={String(ev.id)} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-fg">
                      {ev.action}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted">
                      <span className="truncate">{ev.actor}</span>
                      <span className="font-mono text-faint">{ev.module}</span>
                    </div>
                  </div>
                  <RelativeTime value={ev.createdAt} className="shrink-0 text-2xs text-muted" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 4: 6-Hub Quick Access Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {QUICK_HUB_IDS.filter((hubId) => {
          const def = getAdminPageDef(hubId);
          return canAccessAdminPage(def, isSuperAdmin, hasPermission) && isAnyActive(def.modules);
        }).map((hubId) => {
          const def = getAdminPageDef(hubId);
          const HubIcon = def.icon;
          return (
            <Link
              key={hubId}
              to={getAdminPagePath(hubId)}
              className="group flex items-center gap-3 rounded-bento border border-border bg-panel p-3.5 shadow-sm transition-colors hover:border-border-strong hover:bg-panel-2"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-soft-fg">
                <HubIcon className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-fg">
                  {t(`admin.nav.page.${hubId}`)}
                </div>
                <div className="truncate text-2xs text-muted">{hubDescriptions[hubId] ?? ''}</div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
};
