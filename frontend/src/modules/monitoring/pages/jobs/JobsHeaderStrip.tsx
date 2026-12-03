import React from 'react';
import { FileClock, ListChecks, Settings2 } from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button, Hint, Skeleton } from '@core/ui/primitives';
import { PageHeader, StatusDot } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import type { JobStatus, JobsOverviewDto } from '../../types/jobs-ops.types';
import { jobsOverviewStatusTone } from './jobs-format';

interface JobsHeaderStripProps {
  overview: JobsOverviewDto | undefined;
  loading: boolean;
  onQuickFilterStatus: (status: JobStatus) => void;
  onOpenConfig: () => void;
}

export const JobsHeaderStrip: React.FC<JobsHeaderStripProps> = ({
  overview,
  loading,
  onQuickFilterStatus,
  onOpenConfig,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const kpis = overview?.kpis;
  const status = overview?.status;
  const rate = overview?.rate;

  const description = overview ? (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span>
        {t('mon.jobs.subtitle', {
          product: overview.provider.product,
          backend: overview.provider.backend,
        })}
      </span>
      {rate && rate.incomingPerMin !== null && rate.processingPerMin !== null && (
        <span className="font-mono text-xs text-muted">
          {t('mon.jobs.rateSummary', {
            in: f.number(rate.incomingPerMin),
            out: f.number(rate.processingPerMin),
          })}
        </span>
      )}
    </span>
  ) : undefined;

  const failedNow = kpis?.failedNow ?? 0;
  const stalled = kpis?.stalled ?? 0;
  const retrying = kpis?.retrying ?? 0;
  const delayed = kpis?.delayed ?? 0;

  return (
    <div className="flex flex-col gap-2">
      <PageHeader
        className="mb-0"
        icon={ListChecks}
        title={t('mon.jobs.title')}
        description={description}
        status={
          status
            ? {
                tone: jobsOverviewStatusTone(status),
                label: t(`mon.jobs.overviewStatus.${status}`),
              }
            : undefined
        }
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('audit', { domain: 'jobs' })}
            >
              <FileClock className="size-3.5" />
              <span>{t('mon.jobs.header.auditBtn')}</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={onOpenConfig}>
              <Settings2 className="size-3.5" />
              <span>{t('mon.jobs.header.configBtn')}</span>
            </Button>
          </>
        }
      />

      {/* Thin single-row KPI bar — keeps Job Explorer above the fold */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-panel px-3 py-2 text-xs">
        {loading && !overview ? (
          <Skeleton className="h-5 w-full max-w-xl" />
        ) : (
          <>
            <button
              type="button"
              onClick={() => onQuickFilterStatus('waiting')}
              className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-fg-2 transition-colors hover:bg-panel-2"
            >
              <StatusDot tone="warn" size="xs" />
              <span className="text-muted">{t('mon.jobs.header.waiting')}</span>
              <span className="font-mono font-semibold tabular-nums text-fg">
                {f.number(kpis?.waiting)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onQuickFilterStatus('active')}
              className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-fg-2 transition-colors hover:bg-panel-2"
            >
              <StatusDot tone="info" size="xs" />
              <span className="text-muted">{t('mon.jobs.header.active')}</span>
              <span className="font-mono font-semibold tabular-nums text-fg">
                {f.number(kpis?.active)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onQuickFilterStatus('failed')}
              className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors hover:bg-panel-2"
            >
              <Badge tone={failedNow > 0 ? 'crit' : undefined} size="xs">
                <StatusDot tone={failedNow > 0 ? 'crit' : 'ok'} size="xs" />
                <span>{t('mon.jobs.header.failedNow')}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {f.number(kpis?.failedNow)}
                </span>
              </Badge>
            </button>

            <button
              type="button"
              onClick={() => onQuickFilterStatus('stalled')}
              className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors hover:bg-panel-2"
            >
              <Badge tone={stalled > 0 ? 'crit' : undefined} size="xs">
                <StatusDot tone={stalled > 0 ? 'crit' : 'ok'} size="xs" />
                <span>{t('mon.jobs.header.stalled')}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {f.number(kpis?.stalled)}
                </span>
              </Badge>
            </button>

            {retrying > 0 && (
              <button
                type="button"
                onClick={() => onQuickFilterStatus('retrying')}
                className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-fg-2 transition-colors hover:bg-panel-2"
              >
                <StatusDot tone="warn" size="xs" />
                <span className="text-muted">{t('mon.jobs.header.retrying')}</span>
                <span className="font-mono font-semibold tabular-nums text-warn-fg">
                  {f.number(retrying)}
                </span>
              </button>
            )}

            {delayed > 0 && (
              <button
                type="button"
                onClick={() => onQuickFilterStatus('delayed')}
                className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-fg-2 transition-colors hover:bg-panel-2"
              >
                <span className="text-muted">{t('mon.jobs.header.delayed')}</span>
                <span className="font-mono font-semibold tabular-nums text-fg">
                  {f.number(delayed)}
                </span>
              </button>
            )}

            <div className="ml-auto flex items-center gap-2">
              <Hint
                content={t('mon.jobs.header.successRateHint', {
                  completed: f.number(kpis?.completedToday),
                  failed: f.number(kpis?.failedToday),
                })}
              >
                <div className="inline-flex cursor-help items-center gap-1.5">
                  <span className="text-muted">{t('mon.jobs.header.successRate')}</span>
                  <span className="font-mono font-semibold tabular-nums text-fg">
                    {kpis?.successRatePercent !== null && kpis?.successRatePercent !== undefined
                      ? f.percent(kpis.successRatePercent)
                      : NO_VALUE}
                  </span>
                </div>
              </Hint>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
