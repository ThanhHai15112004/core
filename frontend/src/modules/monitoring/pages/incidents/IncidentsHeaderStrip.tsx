import React from 'react';
import { Plus, Settings2, ShieldAlert } from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button, Skeleton } from '@core/ui/primitives';
import { PageHeader, StatusDot } from '@core/ui/blocks';
import type { IncidentSeverity, IncidentsOverviewView } from '../../types/incidents-ops.types';
import { formatMttrSeconds, severityTone } from './incidents-format';

interface IncidentsHeaderStripProps {
  overview: IncidentsOverviewView | undefined;
  loading: boolean;
  onQuickSeverity: (severity: IncidentSeverity) => void;
  onQuickSlaBreached: () => void;
  onDeclareIncident: () => void;
  onOpenSettings: () => void;
}

const SEVERITIES: readonly IncidentSeverity[] = ['P1', 'P2', 'P3', 'P4'];

export const IncidentsHeaderStrip: React.FC<IncidentsHeaderStripProps> = ({
  overview,
  loading,
  onQuickSeverity,
  onQuickSlaBreached,
  onDeclareIncident,
  onOpenSettings,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const mttrText = overview ? (formatMttrSeconds(overview.avgRecoverySeconds) ?? NO_VALUE) : NO_VALUE;
  const headerTone = !overview
    ? undefined
    : overview.slaBreachedCount > 0 || overview.openBySeverity.P1 > 0
      ? 'crit'
      : overview.openTotal > 0
        ? 'warn'
        : 'ok';

  return (
    <div className="flex flex-col gap-2">
      <PageHeader
        className="mb-0"
        icon={ShieldAlert}
        title={t('mon.incidents.title')}
        description={t('mon.incidents.subtitle')}
        status={
          overview && headerTone
            ? {
                tone: headerTone,
                label:
                  overview.openTotal > 0
                    ? t('mon.incidents.header.openTotal', { count: overview.openTotal })
                    : t('mon.incidents.header.allClear'),
              }
            : undefined
        }
        actions={
          <>
            <Button size="sm" variant="destructive" onClick={onDeclareIncident}>
              <Plus className="size-3.5" />
              <span>{t('mon.incidents.header.declareBtn')}</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={onOpenSettings}>
              <Settings2 className="size-3.5" />
              <span>{t('mon.incidents.header.settingsBtn')}</span>
            </Button>
          </>
        }
      />

      {/* Compact single-row KPI bar */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-panel px-3 py-2 text-xs">
        {loading && !overview ? (
          <Skeleton className="h-5 w-full max-w-2xl" />
        ) : overview ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {SEVERITIES.map((sev) => {
                const count = overview.openBySeverity[sev] ?? 0;
                const tone = severityTone(sev);
                return (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => onQuickSeverity(sev)}
                    className="rounded transition-opacity hover:opacity-80"
                  >
                    <Badge tone={count > 0 ? tone : 'unknown'} size="xs">
                      <StatusDot tone={count > 0 ? tone : 'unknown'} size="xs" />
                      <span className="font-mono font-semibold">{sev}</span>
                      <span className="font-mono tabular-nums">{f.number(count)}</span>
                    </Badge>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onQuickSlaBreached}
              className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 hover:bg-panel-2"
            >
              <Badge tone={overview.slaBreachedCount > 0 ? 'crit' : 'ok'} size="xs">
                <span>{t('mon.incidents.header.slaBreached')}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {f.number(overview.slaBreachedCount)}
                </span>
              </Badge>
            </button>

            <div className="inline-flex items-center gap-1.5 text-muted">
              <span>{t('mon.incidents.header.suppressed')}</span>
              <span className="font-mono font-semibold tabular-nums text-fg">
                {f.number(overview.totalSuppressedAlerts)}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 text-muted">
              <span>{t('mon.incidents.header.mttr')}</span>
              <span className="font-mono font-semibold tabular-nums text-fg">{mttrText}</span>
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-muted">{t('mon.incidents.header.siem24h')}</span>
              {!overview.siem.enabled ? (
                <Badge size="xs">
                  <span>{t('mon.incidents.header.siemOff')}</span>
                </Badge>
              ) : overview.siem.driver === 'internal_log' ? (
                <Badge tone="info" size="xs">
                  <span className="font-mono">
                    {t('mon.incidents.header.siemLocalOnly', {
                      count: f.number(overview.siem.sentLast24h),
                    })}
                  </span>
                </Badge>
              ) : (
                <Badge tone={overview.siem.failedLast24h > 0 ? 'warn' : 'ok'} size="xs">
                  <span className="font-mono">
                    {overview.siem.driver} ·{' '}
                    {t('mon.incidents.header.siemCounts', {
                      sent: f.number(overview.siem.sentLast24h),
                      failed: f.number(overview.siem.failedLast24h),
                    })}
                  </span>
                </Badge>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
