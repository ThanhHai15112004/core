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
      <section className="flex min-h-[60px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel px-4 py-3 shadow-sm lg:flex-nowrap">
        <Skeleton className="h-7 w-96 max-w-full" />
        <div className="flex shrink-0 gap-2">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-7 w-36" />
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
    <section className="flex min-h-[60px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel px-4 py-3 shadow-sm lg:flex-nowrap">
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <Badge tone={healthTone} className="shrink-0">
          <StatusDot tone={healthTone} size="xs" />
          <span>{t(`mon.workers.health.${health.status}`)}</span>
        </Badge>

        <Badge tone="unknown" className="shrink-0">
          <Boxes className="size-3" />
          <span className="font-mono">{`${provider.product} · ${provider.backend}`}</span>
        </Badge>

        <span className="max-w-[160px] truncate font-mono text-xs text-muted">
          {provider.endpoint}
        </span>

        {health.pingMs !== null && (
          <Badge tone="info" size="xs" className="shrink-0 font-mono tabular-nums">
            {t('mon.workers.header.pingLabel', { ms: health.pingMs })}
          </Badge>
        )}

        <div className="flex min-w-0 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-panel-2/70 px-2.5 py-1 text-xs">
          <span className="text-muted">{t('mon.workers.header.rateLabel')}</span>
          <span className="font-mono font-medium text-fg tabular-nums">
            {t('mon.workers.header.inOutPair', {
              in: f.number(rates.incomingPerMin, 1),
              out: f.number(rates.processingPerMin, 1),
            })}
          </span>
          <Badge tone={rateTone} size="xs" className="shrink-0">
            {rates.state === 'growing' ? (
              <TrendingUp className="size-3" />
            ) : rates.state === 'draining' ? (
              <TrendingDown className="size-3" />
            ) : null}
            <span>{rateText}</span>
          </Badge>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          size="xs"
          variant="ghost"
          onClick={() => navigate('audit', { domain: 'queue' })}
        >
          <FileSearch className="size-3.5" />
          <span>{t('mon.workers.header.auditBtn')}</span>
        </Button>

        <Button size="xs" variant="secondary" onClick={onOpenEnvConfig}>
          <Lock className="size-3.5" />
          <span>{t('mon.workers.header.envConfigBtn')}</span>
        </Button>

        <Button size="xs" variant="primary" onClick={onOpenSettings}>
          <Settings2 className="size-3.5" />
          <span>{t('mon.workers.header.settingsBtn')}</span>
        </Button>
      </div>
    </section>
  );
};
