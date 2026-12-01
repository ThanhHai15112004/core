import React from 'react';
import { Activity, ArrowRight, Filter } from 'lucide-react';
import { toast } from 'sonner';
import { useLocale } from '@core/i18n/index';
import { useAppMutation } from '@core/data';
import { formatDuration, formatUptime } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { toneOf, type Tone } from '@core/theme';
import { Badge, Button, Hint, Skeleton } from '@core/ui/primitives';
import { StatusDot } from '@core/ui/blocks';
import { monitoringApi } from '../../services/monitoring.api';
import { useMonitoring } from '../../context/monitoring-context';

interface OverviewStatusStripProps {
  includeInternal: boolean;
  onToggleInternal: () => void;
}

/** Thanh nhịp tim trạng thái 1 dòng: trạng thái tổng, số dịch vụ sống, uptime, công tắc route nội bộ và nút chẩn đoán. */
export const OverviewStatusStrip: React.FC<OverviewStatusStripProps> = ({
  includeInternal,
  onToggleInternal,
}) => {
  const { t } = useLocale();
  const { overview, overviewLoading, navigate } = useMonitoring();

  const probe = useAppMutation({
    mutationFn: monitoringApi.pingHealth,
    success: false,
    onSuccess: ({ result, latencyMs }) => {
      if (result.status === 'down') {
        toast.error(t('mon.overview.diagnosticFail'));
      } else {
        toast.success(t('mon.overview.diagnosticOk', { ms: formatDuration(latencyMs) }));
      }
    },
    error: t('mon.overview.diagnosticFail'),
  });

  if (overviewLoading && !overview) {
    return <Skeleton className="mb-4 h-12 w-full rounded-lg" />;
  }

  const health = overview?.overallHealth;
  const info = overview?.systemInfo;
  const status = health?.status ?? 'unknown';
  const tone: Tone = toneOf(status);

  return (
    <section className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-border bg-panel px-3.5 py-2.5">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
        <StatusDot tone={tone} size="md" pulse={tone === 'ok'} />
        <Badge tone={tone} variant={tone === 'crit' ? 'solid' : 'soft'} className="font-mono font-semibold">
          {t(`mon.status.${status}`)}
        </Badge>
        {info && (
          <button
            type="button"
            onClick={() => navigate('releases')}
            className="hidden items-center gap-1.5 rounded bg-bg px-2 py-0.5 font-mono text-2xs text-muted transition-colors hover:text-fg md:inline-flex"
          >
            <span>{t('mon.releases.banner.core', { version: info.coreVersion })}</span>
            <span className="text-faint">·</span>
            <span>{t('mon.releases.banner.node', { version: info.deployment.nodeVersion })}</span>
            {info.deployment.shortCommit && (
              <>
                <span className="text-faint">·</span>
                <span>{info.deployment.shortCommit}</span>
              </>
            )}
          </button>
        )}
        {health && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-fg-2">
            <span className="font-mono tabular-nums">
              {t('mon.overview.servicesCount', {
                healthy: health.healthyServices,
                total: health.totalServices,
              })}
            </span>
            <span className="text-faint">·</span>
            <span className="font-mono tabular-nums text-muted">
              {t('mon.overview.uptime', { value: formatUptime(health.uptimeSeconds) })}
            </span>
            {status !== 'healthy' && health.title && (
              <>
                <span className="text-faint">·</span>
                <span className="truncate font-medium text-fg">{health.title}</span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Hint content={t('mon.overview.includeInternalHint')}>
          <button
            type="button"
            aria-pressed={includeInternal}
            onClick={onToggleInternal}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors',
              includeInternal
                ? 'border-info-border bg-info-bg text-info-fg'
                : 'border-border bg-bg text-muted hover:text-fg',
            )}
          >
            <Filter className="size-3" />
            <span>{t('mon.overview.includeInternal')}</span>
          </button>
        </Hint>

        <Button size="xs" variant="secondary" onClick={() => probe.mutate()} disabled={probe.isPending}>
          <Activity />
          <span>{t('mon.overview.runDiagnostic')}</span>
        </Button>

        {health?.actionSection && status !== 'healthy' && (
          <Button size="xs" variant="primary" onClick={() => navigate(health.actionSection!)}>
            <span>{t('mon.overview.inspectIssue')}</span>
            <ArrowRight />
          </Button>
        )}
      </div>
    </section>
  );
};
