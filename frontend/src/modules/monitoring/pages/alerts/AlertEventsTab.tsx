import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { TONE_CLASS } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import { Panel, PanelState, RelativeTime, SearchInput, StatusDot } from '@core/ui/blocks';
import { METRICS_OPS_KEYS, metricsOpsApi } from '../../services/metrics-ops.api';
import type { AlertEventStatus, AlertEventView } from '../../types/metrics-ops.types';
import {
  deliveryStatusTone,
  eventStatusTone,
  formatAlertMetricValue,
  OPERATOR_SYMBOL,
  severityTone,
} from './alerts-format';

type EventStatusFilter = 'ALL' | AlertEventStatus;

interface AlertEventsTabProps {
  onSelectEvent: (event: AlertEventView) => void;
}

const PAGE_LIMIT = 20;

export const AlertEventsTab: React.FC<AlertEventsTabProps> = ({ onSelectEvent }) => {
  const { t } = useLocale();
  const f = useFormat();

  const [statusFilter, setStatusFilter] = useState<EventStatusFilter>('FIRING');
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search);

  const queryParams = useMemo(
    () => ({
      page,
      limit: PAGE_LIMIT,
      status: statusFilter === 'ALL' ? undefined : statusFilter,
      severity: criticalOnly ? ('CRITICAL' as const) : undefined,
      search: deferredSearch.trim() || undefined,
    }),
    [page, statusFilter, criticalOnly, deferredSearch],
  );

  const eventsQuery = useLiveQuery(
    METRICS_OPS_KEYS.events(queryParams),
    () => metricsOpsApi.listEvents(queryParams),
    { tier: 'live' },
  );

  const ackMut = useAppMutation({
    mutationFn: (eventId: number) => metricsOpsApi.acknowledgeEvent(eventId, {}),
    invalidate: [METRICS_OPS_KEYS.all],
    success: t('mon.alerts.eventsTab.ackSuccess'),
    error: t('mon.alerts.eventsTab.ackError'),
  });

  const resolveMut = useAppMutation({
    mutationFn: (eventId: number) => metricsOpsApi.resolveEvent(eventId, {}),
    invalidate: [METRICS_OPS_KEYS.all],
    success: t('mon.alerts.eventsTab.resolveSuccess'),
    error: t('mon.alerts.eventsTab.resolveError'),
  });

  const events = eventsQuery.data?.data ?? [];
  const meta = eventsQuery.data?.meta;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const total = meta?.total ?? events.length;

  const statusTabs: Array<{ id: EventStatusFilter; label: string }> = useMemo(
    () => [
      { id: 'FIRING', label: t('mon.alerts.eventsTab.filterFiring') },
      { id: 'ACKNOWLEDGED', label: t('mon.alerts.eventsTab.filterAcknowledged') },
      { id: 'RESOLVED', label: t('mon.alerts.eventsTab.filterResolved') },
      { id: 'ALL', label: t('mon.alerts.eventsTab.filterAll') },
    ],
    [t],
  );

  const handleStatusChange = (next: EventStatusFilter) => {
    setStatusFilter(next);
    setPage(1);
  };

  return (
    <Panel
      title={t('mon.alerts.tabs.events')}
      icon={<BellRing className="size-4" />}
      actions={
        <Badge tone="unknown" size="xs" className="tabular-nums">
          {t('mon.alerts.common.pageInfo', {
            page: meta?.page ?? page,
            totalPages,
            total,
          })}
        </Badge>
      }
    >
      {/* Filter Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border/70 bg-panel-2/60 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-panel p-0.5">
            {statusTabs.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleStatusChange(opt.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  statusFilter === opt.id
                    ? 'bg-primary text-primary-fg shadow-sm'
                    : 'text-muted hover:text-fg',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={criticalOnly}
            onClick={() => {
              setCriticalOnly((v) => !v);
              setPage(1);
            }}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
              criticalOnly
                ? 'border-crit-border bg-crit-bg text-crit-fg'
                : 'border-border bg-panel text-muted hover:text-fg',
            )}
          >
            <ShieldAlert className="size-3.5" />
            <span>{t('mon.alerts.eventsTab.criticalOnly')}</span>
          </button>
        </div>

        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder={t('mon.alerts.eventsTab.searchPlaceholder')}
          className="w-64"
        />
      </div>

      {/* Events List */}
      {eventsQuery.isPending && !eventsQuery.data ? (
        <PanelState status="loading" skeleton="rows" />
      ) : eventsQuery.error && !eventsQuery.data ? (
        <PanelState
          status="error"
          error={eventsQuery.error}
          onRetry={() => void eventsQuery.refetch()}
        />
      ) : events.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border bg-panel-2/60 px-4 py-10 text-center">
          {statusFilter === 'FIRING' ? (
            <>
              <CheckCircle2 className="size-7 text-ok-fg" />
              <p className="text-xs font-medium text-fg-2">
                {t('mon.alerts.eventsTab.emptyFiring')}
              </p>
              <Button size="xs" variant="secondary" onClick={() => handleStatusChange('ALL')}>
                {t('mon.alerts.eventsTab.viewAllBtn')}
              </Button>
            </>
          ) : (
            <p className="text-xs text-muted">{t('mon.alerts.eventsTab.emptyAll')}</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {events.map((ev) => {
            const sevTone = severityTone(ev.severity);
            const stTone = eventStatusTone(ev.status);
            const labelEntries = Object.entries(ev.labels);
            const visibleLabels = labelEntries.slice(0, 4);
            const extraCount = Math.max(0, labelEntries.length - visibleLabels.length);
            const measured = formatAlertMetricValue(ev.metricValue, ev.metricKey, f);
            const threshold = formatAlertMetricValue(ev.threshold, ev.metricKey, f);
            const opSymbol = OPERATOR_SYMBOL[ev.operator];
            const isBusy = ackMut.isPending || resolveMut.isPending;

            return (
              <div
                key={ev.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectEvent(ev)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectEvent(ev);
                  }
                }}
                className={cn(
                  'cursor-pointer rounded-xl border border-border border-l-[3px] bg-panel-2 p-3.5 transition-colors hover:border-border-strong hover:bg-panel',
                  sevTone === 'crit'
                    ? 'border-l-crit'
                    : sevTone === 'warn'
                      ? 'border-l-warn'
                      : 'border-l-info',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {/* Top Meta Badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={sevTone} size="xs">
                        {ev.severity === 'CRITICAL' ? (
                          <ShieldAlert className="size-3" />
                        ) : ev.severity === 'WARNING' ? (
                          <AlertTriangle className="size-3" />
                        ) : (
                          <Info className="size-3" />
                        )}
                        <span>{t(`mon.alerts.severity.${ev.severity}`)}</span>
                      </Badge>

                      <Badge tone={stTone} size="xs">
                        <StatusDot tone={stTone} size="xs" />
                        <span>{t(`mon.alerts.status.${ev.status}`)}</span>
                      </Badge>

                      <span className="font-mono text-2xs font-semibold text-fg-2">
                        {ev.ruleCode}
                      </span>

                      <span className="flex items-center gap-1 text-2xs text-faint">
                        <span>{t('mon.alerts.eventsTab.firedAt')}</span>
                        <RelativeTime value={ev.firedAt} className="tabular-nums" />
                      </span>
                    </div>

                    {/* Title + Measured vs Threshold Pill */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                      <h4 className={cn('text-sm font-semibold', TONE_CLASS[sevTone].fg)}>
                        {ev.ruleName}
                      </h4>
                      <Badge tone={stTone} size="xs" className="font-mono font-semibold tabular-nums">
                        {`${measured} ${opSymbol} ${threshold}`}
                      </Badge>
                    </div>

                    <p className="mt-1 text-xs leading-relaxed text-fg-2">{ev.summary}</p>

                    {/* Labels & Delivery Summary */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {visibleLabels.map(([k, v]) => (
                        <Badge key={k} tone="unknown" size="xs" className="font-mono">
                          {`${k}=${v}`}
                        </Badge>
                      ))}
                      {extraCount > 0 && (
                        <Badge tone="unknown" size="xs">
                          {t('mon.alerts.common.extraLabels', { count: extraCount })}
                        </Badge>
                      )}

                      {ev.deliveryStatus.length > 0 && (
                        <span className="mx-1 text-border-strong">|</span>
                      )}

                      {ev.deliveryStatus.map((d, idx) => {
                        const dTone = deliveryStatusTone(d.status);
                        return (
                          <Badge key={`${d.channel}-${idx}`} tone={dTone} size="xs">
                            {d.status === 'sent' ? (
                              <Check className="size-3" />
                            ) : d.status === 'failed' ? (
                              <XCircle className="size-3" />
                            ) : null}
                            <span>{t(`mon.alerts.channels.${d.channel}`)}</span>
                          </Badge>
                        );
                      })}
                    </div>

                    {ev.acknowledgeNote && (
                      <div className="mt-2 text-2xs text-muted">
                        {`${t('mon.alerts.eventsTab.acknowledgedNotePrefix')}: ${ev.acknowledgeNote}`}
                      </div>
                    )}
                  </div>

                  {/* Quick 1-click Actions */}
                  {ev.status !== 'RESOLVED' && (
                    <div
                      className="flex shrink-0 items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {ev.status === 'FIRING' && (
                        <Button
                          size="xs"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => ackMut.mutate(ev.id)}
                        >
                          <Check className="size-3.5" />
                          <span>{t('mon.alerts.eventsTab.ackBtn')}</span>
                        </Button>
                      )}
                      <Button
                        size="xs"
                        variant="primary"
                        disabled={isBusy}
                        onClick={() => resolveMut.mutate(ev.id)}
                      >
                        <CheckCircle2 className="size-3.5" />
                        <span>{t('mon.alerts.eventsTab.resolveBtn')}</span>
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Server Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-xs">
          <span className="text-muted tabular-nums">
            {t('mon.alerts.common.pageInfo', {
              page: meta?.page ?? page,
              totalPages,
              total,
            })}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              size="xs"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="size-3.5" />
              <span>{t('mon.alerts.common.prevPage')}</span>
            </Button>
            <Button
              size="xs"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <span>{t('mon.alerts.common.nextPage')}</span>
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
};
