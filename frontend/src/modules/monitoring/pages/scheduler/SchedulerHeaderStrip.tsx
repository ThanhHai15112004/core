import React from 'react';
import {
  AlertTriangle,
  Clock,
  FileSearch,
  Globe,
  Lock,
  Pause,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { Badge, Button, Hint, Skeleton } from '@core/ui/primitives';
import { RelativeTime, StatusDot } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import type { SchedulerOverviewDto } from '../../types/scheduler-ops.types';
import { CronInspectorPopover } from './CronInspectorPopover';
import { hasTimezoneMismatch, schedulerStatusTone } from './scheduler-format';

interface SchedulerHeaderStripProps {
  overview: SchedulerOverviewDto | undefined;
  loading: boolean;
  onOpenConfig: () => void;
}

export const SchedulerHeaderStrip: React.FC<SchedulerHeaderStripProps> = ({
  overview,
  loading,
  onOpenConfig,
}) => {
  const { t } = useLocale();
  const { navigate } = useMonitoring();

  if (loading && !overview) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel p-4 shadow-sm">
        <Skeleton className="h-7 w-96" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-8 w-28" />
        </div>
      </section>
    );
  }

  if (!overview) return null;

  const { health, instance, timezone, kpis } = overview;
  const statusTone = schedulerStatusTone(health.status);
  const tzMismatch = hasTimezoneMismatch(timezone);

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel p-4 shadow-sm">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Badge tone={statusTone}>
          <StatusDot tone={statusTone} size="xs" />
          <span>{t(`mon.scheduler.health.${health.status}`)}</span>
        </Badge>

        {instance ? (
          <Badge tone={instance.paused ? 'warn' : 'unknown'} className="font-mono tabular-nums">
            {instance.paused && <Pause className="size-3" />}
            <span>
              {t('mon.scheduler.header.heartbeat', {
                age: instance.heartbeatAgeSec,
                pid: instance.pid,
              })}
            </span>
          </Badge>
        ) : (
          <Badge tone="crit" size="xs">
            <span>{t('mon.scheduler.header.noInstance')}</span>
          </Badge>
        )}

        <Badge tone="info" size="xs" className="font-mono">
          <Globe className="size-3" />
          <span>
            {t('mon.scheduler.header.tzLabel', {
              tz: timezone.schedule,
              offset: timezone.scheduleOffset,
            })}
          </span>
        </Badge>

        {tzMismatch && timezone.runtime && (
          <Hint
            content={t('mon.scheduler.header.tzMismatchHint', {
              schedule: timezone.schedule,
              runtime: timezone.runtime,
            })}
          >
            <Badge tone="warn" size="xs" className="font-mono">
              <AlertTriangle className="size-3" />
              <span>
                {t('mon.scheduler.header.tzMismatch', {
                  schedule: timezone.schedule,
                  runtime: timezone.runtime,
                })}
              </span>
            </Badge>
          </Hint>
        )}

        <div className="flex items-center gap-1.5 rounded-lg border border-border bg-panel-2/70 px-2.5 py-1 text-xs">
          <Clock className="size-3.5 text-muted" />
          {kpis.nextExecutionTask && kpis.nextExecutionAt ? (
            <>
              <span className="font-mono font-medium text-fg">
                {t('mon.scheduler.header.nextRun', { task: kpis.nextExecutionTask })}
              </span>
              <RelativeTime
                value={kpis.nextExecutionAt}
                className="font-mono text-2xs text-muted"
              />
            </>
          ) : (
            <span className="text-muted">{t('mon.scheduler.header.noNextRun')}</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => navigate('audit', { domain: 'scheduler' })}
        >
          <FileSearch className="size-3.5" />
          <span>{t('mon.scheduler.header.auditBtn')}</span>
        </Button>

        <CronInspectorPopover defaultTimezone={timezone.schedule} />

        <Button size="sm" variant="secondary" onClick={onOpenConfig}>
          <Lock className="size-3.5" />
          <span>{t('mon.scheduler.header.configBtn')}</span>
        </Button>
      </div>
    </section>
  );
};
