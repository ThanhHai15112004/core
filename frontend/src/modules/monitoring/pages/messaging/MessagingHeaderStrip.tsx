import React from 'react';
import {
  Activity,
  FileSearch,
  Radio,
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
import type { MessagingOverviewDto } from '../../types/messaging-ops.types';
import { balanceStateTone, messagingHealthTone } from './messaging-format';

interface MessagingHeaderStripProps {
  overview: MessagingOverviewDto | undefined;
  loading: boolean;
  onTestBroker: () => void;
  onOpenConfig: () => void;
}

export const MessagingHeaderStrip: React.FC<MessagingHeaderStripProps> = ({
  overview,
  loading,
  onTestBroker,
  onOpenConfig,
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
          <Skeleton className="h-7 w-28" />
        </div>
      </section>
    );
  }

  if (!overview) return null;

  const { provider, health, balance } = overview;
  const healthTone = messagingHealthTone(health.status);
  const balanceTone = balanceStateTone(balance.state);

  const balanceText =
    balance.state === 'growing'
      ? t('mon.messaging.balanceState.growing', {
          rate: f.compact(balance.growthPerHour),
        })
      : balance.state === 'draining'
        ? t('mon.messaging.balanceState.draining')
        : balance.state === 'stable'
          ? t('mon.messaging.balanceState.stable')
          : t('mon.messaging.balanceState.unknown');

  const diffFormatted =
    balance.diffPerSec !== null
      ? `${balance.diffPerSec > 0 ? '+' : ''}${f.number(balance.diffPerSec, 2)}`
      : NO_VALUE;

  return (
    <section className="flex min-h-[60px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel px-4 py-3 shadow-sm lg:flex-nowrap">
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <Badge tone={healthTone} className="shrink-0">
          <StatusDot tone={healthTone} size="xs" />
          <span>{t(`mon.messaging.health.${health.status}`)}</span>
        </Badge>

        <Badge tone="unknown" className="shrink-0">
          <Radio className="size-3" />
          <span className="font-mono">{`${provider.product} · ${provider.broker}`}</span>
        </Badge>

        <span className="max-w-[160px] truncate font-mono text-xs text-muted">
          {provider.endpoint}
        </span>

        {health.pingMs !== null && (
          <Badge tone="info" size="xs" className="shrink-0 font-mono tabular-nums">
            {t('mon.messaging.header.pingLabel', { ms: health.pingMs })}
          </Badge>
        )}

        <div className="flex min-w-0 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-panel-2/70 px-2.5 py-1 text-xs">
          <span className="text-muted">{t('mon.messaging.header.balanceLabel')}</span>
          <Badge tone={balanceTone} size="xs" className="shrink-0">
            {balance.state === 'growing' ? (
              <TrendingUp className="size-3" />
            ) : balance.state === 'draining' ? (
              <TrendingDown className="size-3" />
            ) : null}
            <span>{balanceText}</span>
          </Badge>
          {balance.diffPerSec !== null && (
            <span className="font-mono text-2xs text-fg-2 tabular-nums">
              {t('mon.messaging.header.diffPerSec', { diff: diffFormatted })}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          size="xs"
          variant="ghost"
          onClick={() => navigate('audit', { domain: 'messaging' })}
        >
          <FileSearch className="size-3.5" />
          <span>{t('mon.messaging.header.auditBtn')}</span>
        </Button>

        <Button size="xs" variant="secondary" onClick={onOpenConfig}>
          <Settings2 className="size-3.5" />
          <span>{t('mon.messaging.header.configBtn')}</span>
        </Button>

        <Button size="xs" variant="primary" onClick={onTestBroker}>
          <Activity className="size-3.5" />
          <span>{t('mon.messaging.header.testBrokerBtn')}</span>
        </Button>
      </div>
    </section>
  );
};
