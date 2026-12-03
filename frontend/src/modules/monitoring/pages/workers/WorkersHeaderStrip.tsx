import React from 'react';
import {
  Boxes,
  FileSearch,
  Lock,
  Settings2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button, Skeleton } from '@core/ui/primitives';
import { StatusDot } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import type { WorkerOverviewDto } from '../../types/worker-ops.types';
import { backgroundStatusTone, rateStateTone } from './worker-format';

interface WorkersHeaderStripProps {
  overview: WorkerOverviewDto | undefined;
  loading: boolean;
  onOpenEnvConfig: () => void;
  onOpenSettings: () => void;
}

export const WorkersHeaderStrip: React.FC<WorkersHeaderStripProps> = ({
  overview,
  loading,
  onOpenEnvConfig,
  onOpenSettings,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  if (loading && !overview) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel p-4 shadow-sm">
        <Skeleton className="h-7 w-96" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-36" />
        </div>
      </section>
    );
  }

  if (!overview) return null;

  const { health, provider, rates } = overview;
  const healthTone = backgroundStatusTone(health.status);
  const rateTone = rateStateTone(rates.state);

  const diffFormatted =
    rates.diffPerMin !== null
      ? `${rates.diffPerMin > 0 ? '+' : ''}${f.number(rates.diffPerMin, 1)}`
      : NO_VALUE;

  const rateText =
    rates.state === 'growing' || rates.state === 'draining'
      ? t(`mon.workers.rateState.${rates.state}`, { diff: diffFormatted })
      : rates.state === 'stable'
        ? t('mon.workers.rateState.stable')
        : t('mon.workers.rateState.unknown');

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel p-4 shadow-sm">
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <Badge tone={healthTone}>
          <StatusDot tone={healthTone} size="xs" />
          <span>{t(`mon.workers.health.${health.status}`)}</span>
        </Badge>

        <Badge tone="unknown">
          <Boxes className="size-3" />
          <span className="font-mono">{`${provider.product} · ${provider.backend}`}</span>
        </Badge>

        <span className="truncate font-mono text-xs text-muted">{provider.endpoint}</span>

        {health.pingMs !== null && (
          <Badge tone="info" size="xs" className="font-mono tabular-nums">
            {t('mon.workers.header.pingLabel', { ms: health.pingMs })}
          </Badge>
        )}

        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-panel-2/70 px-2.5 py-1 text-xs">
          <span className="text-muted">{t('mon.workers.header.rateLabel')}</span>
          <span className="font-mono font-medium text-fg tabular-nums">
            {t('mon.workers.header.inOutPair', {
              in: f.number(rates.incomingPerMin, 1),
              out: f.number(rates.processingPerMin, 1),
            })}
          </span>
          <Badge tone={rateTone} size="xs">
            {rates.state === 'growing' ? (
              <TrendingUp className="size-3" />
            ) : rates.state === 'draining' ? (
              <TrendingDown className="size-3" />
            ) : null}
            <span>{rateText}</span>
          </Badge>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => navigate('audit', { domain: 'queue' })}
        >
          <FileSearch className="size-3.5" />
          <span>{t('mon.workers.header.auditBtn')}</span>
        </Button>

        <Button size="sm" variant="secondary" onClick={onOpenEnvConfig}>
          <Lock className="size-3.5" />
          <span>{t('mon.workers.header.envConfigBtn')}</span>
        </Button>

        <Button size="sm" variant="primary" onClick={onOpenSettings}>
          <Settings2 className="size-3.5" />
          <span>{t('mon.workers.header.settingsBtn')}</span>
        </Button>
      </div>
    </section>
  );
};
