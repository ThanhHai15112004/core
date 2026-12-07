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
      <section className="flex min-h-[60px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel px-4 py-3 shadow-sm lg:flex-nowrap">
        <Skeleton className="h-7 w-96 max-w-full" />
        <div className="flex shrink-0 gap-2">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-7 w-28" />
        </div>
      </section>
    );
  }

  if (!overview) return null;

  const { health, instance, timezone, kpis } = overview;
  const statusTone = schedulerStatusTone(health.status);
  const tzMismatch = hasTimezoneMismatch(timezone);

  return (
    <section className="flex min-h-[60px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel px-4 py-3 shadow-sm lg:flex-nowrap">
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <Badge tone={statusTone} className="shrink-0">
          <StatusDot tone={statusTone} size="xs" />
          <span>{t(`mon.scheduler.health.${health.status}`)}</span>
        </Badge>

        {instance ? (
          <Badge
            tone={instance.paused ? 'warn' : 'unknown'}
            className="shrink-0 font-mono tabular-nums"
          >
            {instance.paused && <Pause className="size-3" />}
            <span>
              {t('mon.scheduler.header.heartbeat', {
                age: instance.heartbeatAgeSec,
                pid: instance.pid,
              })}
            </span>
          </Badge>
        ) : (
          <Badge tone="crit" size="xs" className="shrink-0">
            <span>{t('mon.scheduler.header.noInstance')}</span>
          </Badge>
        )}

        <Badge tone="info" size="xs" className="shrink-0 font-mono">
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
            <Badge tone="warn" size="xs" className="shrink-0 font-mono">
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

        <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-border bg-panel-2/70 px-2.5 py-1 text-xs">
          <Clock className="size-3.5 shrink-0 text-muted" />
          {kpis.nextExecutionTask && kpis.nextExecutionAt ? (
            <>
              <span className="max-w-[200px] truncate font-mono font-medium text-fg">
                {t('mon.scheduler.header.nextRun', { task: kpis.nextExecutionTask })}
              </span>
              <RelativeTime
                value={kpis.nextExecutionAt}
                className="shrink-0 font-mono text-2xs text-muted"
              />
            </>
          ) : (
            <span className="truncate text-muted">{t('mon.scheduler.header.noNextRun')}</span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          size="xs"
          variant="ghost"
          onClick={() => navigate('audit', { domain: 'scheduler' })}
        >
          <FileSearch className="size-3.5" />
          <span>{t('mon.scheduler.header.auditBtn')}</span>
        </Button>

        <CronInspectorPopover defaultTimezone={timezone.schedule} />

        <Button size="xs" variant="secondary" onClick={onOpenConfig}>
          <Lock className="size-3.5" />
          <span>{t('mon.scheduler.header.configBtn')}</span>
        </Button>
      </div>
    </section>
  );
};
