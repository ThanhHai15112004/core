import React from 'react';
import { Flame, Lock, RotateCcw, Settings2, ShieldAlert } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { Badge, Button, Hint, Skeleton } from '@core/ui/primitives';
import { StatusDot } from '@core/ui/blocks';
import type { HttpClientOpsOverviewDto } from '../../types/http-client-ops.types';
import { healthStatusTone } from './resilience-format';

interface ResilienceHeaderStripProps {
  overview: HttpClientOpsOverviewDto | undefined;
  loading: boolean;
  opsResetEnabled: boolean;
  resettingAll: boolean;
  onResetAll: () => void;
  onOpenSettings: () => void;
}

export const ResilienceHeaderStrip: React.FC<ResilienceHeaderStripProps> = ({
  overview,
  loading,
  opsResetEnabled,
  resettingAll,
  onResetAll,
  onOpenSettings,
}) => {
  const { t } = useLocale();

  if (loading && !overview) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel p-4 shadow-sm">
        <Skeleton className="h-7 w-96" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-8 w-44" />
        </div>
      </section>
    );
  }

  if (!overview) return null;

  const { totals, retryStorm } = overview;
  const statusTone = healthStatusTone(overview.status);
  const hasCriticalStorm = retryStorm.alerts.some((a) => a.active && a.severity === 'critical');
  const resettableCount = totals.openCircuits + totals.halfOpenCircuits;
  const canResetAll = opsResetEnabled && resettableCount > 0 && !resettingAll;

  const resetDisabledHint = !opsResetEnabled
    ? t('mon.resilience.header.resetLockedHint')
    : resettableCount === 0
      ? t('mon.resilience.header.noOpenCircuitsHint')
      : undefined;

  const resetAllButton = (
    <Button
      size="sm"
      variant={totals.openCircuits > 0 ? 'destructive' : 'secondary'}
      disabled={!canResetAll}
      onClick={onResetAll}
    >
      <RotateCcw className="size-3.5" />
      <span>{t('mon.resilience.header.resetAllBtn')}</span>
    </Button>
  );

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel p-4 shadow-sm">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Badge tone={statusTone}>
          <StatusDot tone={statusTone} size="xs" />
          <span>{t(`mon.resilience.health.${overview.status}`)}</span>
        </Badge>

        <Badge tone={totals.openCircuits > 0 ? 'crit' : 'ok'} className="font-mono tabular-nums">
          <ShieldAlert className="size-3" />
          <span>{t('mon.resilience.header.openCircuits', { count: totals.openCircuits })}</span>
        </Badge>

        {totals.halfOpenCircuits > 0 && (
          <Badge tone="warn" className="font-mono tabular-nums">
            <span>
              {t('mon.resilience.header.halfOpenCircuits', { count: totals.halfOpenCircuits })}
            </span>
          </Badge>
        )}

        <Badge
          tone={
            totals.activeRetryStorms > 0
              ? hasCriticalStorm
                ? 'crit'
                : 'warn'
              : 'ok'
          }
          className="font-mono tabular-nums"
        >
          <Flame className="size-3" />
          <span>
            {t('mon.resilience.header.activeStorms', { count: totals.activeRetryStorms })}
          </span>
        </Badge>

        {!opsResetEnabled && (
          <Hint content={t('mon.resilience.header.resetLockedHint')}>
            <Badge tone="unknown" size="xs">
              <Lock className="size-3" />
              <span>{t('mon.resilience.header.resetLockedBadge')}</span>
            </Badge>
          </Hint>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {resetDisabledHint ? (
          <Hint content={resetDisabledHint}>
            <span className="inline-flex">{resetAllButton}</span>
          </Hint>
        ) : (
          resetAllButton
        )}

        <Button size="sm" variant="secondary" onClick={onOpenSettings}>
          <Settings2 className="size-3.5" />
          <span>{t('mon.resilience.header.settingsBtn')}</span>
        </Button>
      </div>
    </section>
  );
};
