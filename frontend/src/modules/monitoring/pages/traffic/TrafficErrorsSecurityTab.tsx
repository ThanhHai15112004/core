import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  FileText,
  Gauge,
  Lock,
  ShieldAlert,
  ShieldBan,
} from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { TONE_CLASS, type Tone } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  StatusDot,
  type ColumnDef,
} from '@core/ui/blocks';
import type {
  ErrorAnalysisDto,
  ErrorTopRouteDto,
  SecurityTrafficDto,
  TrafficInsightsDto,
} from '../../types/traffic.types';

function securityMeta(status: 401 | 403 | 429) {
  if (status === 401) {
    return {
      icon: Lock,
      titleKey: 'mon.traffic.errorsTab.sec401Title',
      descKey: 'mon.traffic.errorsTab.sec401Desc',
    };
  }
  if (status === 403) {
    return {
      icon: ShieldBan,
      titleKey: 'mon.traffic.errorsTab.sec403Title',
      descKey: 'mon.traffic.errorsTab.sec403Desc',
    };
  }
  return {
    icon: Gauge,
    titleKey: 'mon.traffic.errorsTab.sec429Title',
    descKey: 'mon.traffic.errorsTab.sec429Desc',
  };
}

function securityTone(status: 401 | 403 | 429, count: number): Tone {
  if (count === 0) return 'ok';
  if (status === 429 || count >= 50) return 'crit';
  return 'warn';
}

interface TrafficErrorsSecurityTabProps {
  errors: ErrorAnalysisDto | undefined;
  errorsLoading: boolean;
  errorsError: unknown;
  onRetryErrors: () => void;
  insights: TrafficInsightsDto | undefined;
  insightsLoading: boolean;
  onSelectEndpoint: (routeId: string) => void;
  onOpenLogs: (route?: string, statusFilter?: string) => void;
}

export const TrafficErrorsSecurityTab: React.FC<TrafficErrorsSecurityTabProps> = ({
  errors,
  errorsLoading,
  errorsError,
  onRetryErrors,
  insights,
  insightsLoading,
  onSelectEndpoint,
  onOpenLogs,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const routeColumns = useMemo<ColumnDef<ErrorTopRouteDto>[]>(
    () => [
      {
        id: 'method',
        header: t('mon.traffic.overview.colMethod'),
        accessorKey: 'method',
        meta: { width: '84px', mono: true },
        cell: ({ row }) => (
          <Badge tone="info" size="xs" className="font-mono font-semibold">
            {row.original.method}
          </Badge>
        ),
      },
      {
        id: 'route',
        header: t('mon.traffic.overview.colRoute'),
        accessorKey: 'route',
        meta: { mono: true, truncate: true },
      },
      {
        id: 'serverErrors',
        header: t('mon.traffic.overview.col5xx'),
        accessorKey: 'serverErrors',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => (
          <span
            className={cn(
              'font-semibold',
              row.original.serverErrors > 0 ? 'text-crit-fg' : 'text-muted',
            )}
          >
            {f.compact(row.original.serverErrors)}
          </span>
        ),
      },
      {
        id: 'clientErrors',
        header: t('mon.traffic.overview.col4xx'),
        accessorKey: 'clientErrors',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => (
          <span className={row.original.clientErrors > 0 ? 'text-warn-fg' : 'text-muted'}>
            {f.compact(row.original.clientErrors)}
          </span>
        ),
      },
      {
        id: 'total',
        header: t('mon.traffic.errorsTab.colTotalErrors'),
        accessorFn: (row) => row.serverErrors + row.clientErrors,
        meta: { align: 'right', mono: true, width: '104px' },
        cell: ({ row }) => f.compact(row.original.serverErrors + row.original.clientErrors),
      },
      {
        id: 'actions',
        header: t('mon.traffic.overview.colActions'),
        meta: { align: 'right', width: '110px' },
        cell: ({ row }) => {
          const item = row.original;
          const filter = item.serverErrors > 0 ? '5xx' : '4xx';
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Button
                size="xs"
                variant={item.serverErrors > 0 ? 'destructive-outline' : 'secondary'}
                onClick={() => onOpenLogs(item.route, filter)}
              >
                <FileText />
                <span>{t('mon.traffic.common.openLogs')}</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [t, f, onOpenLogs],
  );

  const securityCards: SecurityTrafficDto[] = useMemo(() => {
    const map = new Map((insights?.security ?? []).map((s) => [s.status, s]));
    return ([401, 403, 429] as const).map(
      (code) => map.get(code) ?? { status: code, count: 0, topRoute: null },
    );
  }, [insights?.security]);

  const topStatuses = errors?.topStatuses ?? [];
  const totalErrorCodes = Math.max(
    1,
    topStatuses.reduce((sum, s) => sum + s.count, 0),
  );

  return (
    <div className="flex flex-col gap-4">
      {/* 3 Security Signal Cards: 401 / 403 / 429 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {securityCards.map((item) => {
          const meta = securityMeta(item.status);
          const Icon = meta.icon;
          const tone = securityTone(item.status, item.count);
          return (
            <div
              key={item.status}
              className={cn(
                'flex flex-col justify-between gap-3 rounded-xl border border-border bg-panel p-4 shadow-sm',
                tone === 'crit' && 'border-crit-border/60',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl',
                      TONE_CLASS[tone].soft,
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-fg">{t(meta.titleKey)}</div>
                    <div className="text-2xs text-muted">{t(meta.descKey)}</div>
                  </div>
                </div>
                <span className={cn('font-mono text-2xl font-bold tabular-nums', TONE_CLASS[tone].fg)}>
                  {insightsLoading && !insights ? NO_VALUE : f.compact(item.count)}
                </span>
              </div>

              <div className="rounded-lg border border-border/60 bg-panel-2/60 px-3 py-2 text-xs">
                <div className="text-2xs text-muted">{t('mon.traffic.errorsTab.topTargetLabel')}</div>
                {item.topRoute ? (
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-fg">
                    <span className="shrink-0 font-semibold text-primary-hover">
                      {item.topRoute.method}
                    </span>
                    <span className="truncate" title={item.topRoute.route}>
                      {item.topRoute.route}
                    </span>
                  </div>
                ) : (
                  <div className="mt-0.5 text-faint">{t('mon.traffic.errorsTab.noTopTarget')}</div>
                )}
              </div>

              <div className="flex justify-end">
                <Button
                  size="xs"
                  variant={item.count > 0 ? 'secondary' : 'ghost'}
                  onClick={() => onOpenLogs(item.topRoute?.route, String(item.status))}
                >
                  <FileText />
                  <span>{t('mon.traffic.errorsTab.codeFilterLabel', { code: item.status })}</span>
                  <ArrowUpRight />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Rate Limit Layer Callout */}
      {insights?.rateLimit && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border border-l-[3px] bg-panel px-4 py-2.5 text-xs shadow-sm',
            insights.rateLimit.configured ? 'border-l-ok' : 'border-l-warn',
          )}
        >
          <div className="flex items-center gap-2">
            <ShieldAlert
              className={cn(
                'size-4 shrink-0',
                insights.rateLimit.configured ? 'text-ok-fg' : 'text-warn-fg',
              )}
            />
            <span className="font-semibold text-fg">
              {t('mon.traffic.errorsTab.rateLimitCardTitle')}
            </span>
            <span className="text-fg-2">{insights.rateLimit.message}</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="info" size="xs" className="font-mono">
              {insights.rateLimit.mode}
            </Badge>
            <Badge tone={insights.rateLimit.configured ? 'ok' : 'warn'} size="xs">
              <StatusDot tone={insights.rateLimit.configured ? 'ok' : 'warn'} size="xs" />
              <span>
                {t(
                  insights.rateLimit.configured
                    ? 'mon.traffic.errorsTab.rateLimitConfigured'
                    : 'mon.traffic.errorsTab.rateLimitUnconfigured',
                )}
              </span>
            </Badge>
          </div>
        </div>
      )}

      {/* Bottom Bento: Top Error Routes (8) + Top HTTP Error Codes (4) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          title={t('mon.traffic.errorsTab.topErrorRoutesTitle')}
          icon={<AlertTriangle className="size-4 text-crit-fg" />}
          hint={t('mon.traffic.errorsTab.topErrorRoutesHint')}
          className="xl:col-span-8"
        >
          {errorsLoading && !errors ? (
            <PanelState status="loading" skeleton="rows" />
          ) : errorsError && !errors ? (
            <PanelState status="error" error={errorsError} onRetry={onRetryErrors} />
          ) : (
            <DataTable
              data={errors?.topRoutes ?? []}
              columns={routeColumns}
              getRowId={(row) => row.routeId}
              onRowClick={(row) => onSelectEndpoint(row.routeId)}
              rowTone={(row) => (row.serverErrors > 0 ? 'crit' : 'warn')}
              maxHeight={380}
              emptyMessage={t('mon.traffic.errorsTab.topErrorRoutesEmpty')}
            />
          )}
        </Panel>

        <Panel
          title={t('mon.traffic.errorsTab.topErrorCodesTitle')}
          icon={<ShieldAlert className="size-4" />}
          className="xl:col-span-4"
        >
          {errorsLoading && !errors ? (
            <PanelState status="loading" skeleton="rows" />
          ) : topStatuses.length === 0 ? (
            <PanelState
              status="empty"
              compact
              message={t('mon.traffic.errorsTab.topErrorCodesEmpty')}
            />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {topStatuses.map((s) => {
                const is5xx = s.status >= 500;
                const tone: Tone = is5xx ? 'crit' : 'warn';
                const pct = Math.max(6, Math.round((s.count / totalErrorCodes) * 100));
                return (
                  <li
                    key={s.status}
                    className="flex flex-col gap-1.5 rounded-xl border border-border/60 bg-panel-2/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone={tone} size="xs" className="font-mono font-semibold">
                          {s.status}
                        </Badge>
                        <span className="font-mono font-semibold tabular-nums text-fg">
                          {f.compact(s.count)}
                        </span>
                      </div>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => onOpenLogs(undefined, String(s.status))}
                      >
                        <FileText />
                        <span>{t('mon.traffic.common.openLogs')}</span>
                      </Button>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel-3">
                      <div
                        className={cn('h-full rounded-full', TONE_CLASS[tone].bg)}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
};
