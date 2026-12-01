import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useFormat } from '@core/hooks/useFormat';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import { Panel, PanelState, StatusDot, UsageBar } from '@core/ui/blocks';
import { BarList, type BarListItem } from '@core/ui/charts';
import { useMonitoring } from '../../context/monitoring-context';
import type { PerformanceOverviewDto, SlowEndpointDto } from '../../types/monitoring.types';

interface OverviewDiagnosticsRowProps {
  slowEndpoints?: SlowEndpointDto[];
  slowEndpointsLoading: boolean;
  slowEndpointsError?: unknown;
  onRetrySlowEndpoints: () => void;
  perf?: PerformanceOverviewDto;
}

const CAP_LABEL_KEY: Record<'cpu' | 'memory' | 'dbPool' | 'workerConcurrency', string> = {
  cpu: 'mon.overview.diag.capCpu',
  memory: 'mon.overview.diag.capMemory',
  dbPool: 'mon.overview.diag.capDbPool',
  workerConcurrency: 'mon.overview.diag.capWorker',
};

const CAP_TARGET: Record<'cpu' | 'memory' | 'dbPool' | 'workerConcurrency', string> = {
  cpu: 'runtimes',
  memory: 'runtimes',
  dbPool: 'database',
  workerConcurrency: 'workers',
};

const CAP_THRESHOLDS = { warn: 70, crit: 85 };

function endpointTone(ep: SlowEndpointDto): Tone {
  if (ep.status === 'failing' || ep.status === 'high_error') return 'crit';
  if (ep.status === 'slow') return 'warn';
  return 'info';
}

/**
 * Hàng chẩn đoán trực quan đáy trang (3 cột):
 *  1. Top 5 Slowest Endpoints (BarList thanh ngang theo P95 ms)
 *  2. Capacity Saturation (CPU · RAM · DB Pool · Worker) + Multi-Layer Throughput
 *  3. Service Health Matrix (chip màu 1-chấm-1-số) + Migration/Backup + Active Issues gọn
 */
export const OverviewDiagnosticsRow: React.FC<OverviewDiagnosticsRowProps> = ({
  slowEndpoints,
  slowEndpointsLoading,
  slowEndpointsError,
  onRetrySlowEndpoints,
  perf,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { overview, signals, navigate } = useMonitoring();

  const barItems: BarListItem[] = useMemo(() => {
    const active = (slowEndpoints ?? [])
      .filter((e) => e.stats.p95LatencyMs !== null && e.stats.requests > 0)
      .slice(0, 5);
    return active.map((ep) => ({
      id: ep.id,
      tone: endpointTone(ep),
      value: ep.stats.p95LatencyMs,
      display: ep.stats.p95LatencyMs !== null ? f.duration(ep.stats.p95LatencyMs) : NO_VALUE,
      sub: f.rate(ep.stats.requestsPerSecond),
      label: (
        <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs">
          <span className="shrink-0 font-semibold text-primary-hover">{ep.method}</span>
          <span className="truncate text-fg-2">{ep.route}</span>
        </span>
      ),
      onClick: () => navigate('traffic'),
    }));
  }, [slowEndpoints, f, navigate]);

  const capacities = perf?.capacity ?? [];
  const tp = perf?.throughput;
  const healthMap = overview?.healthMap ?? [];
  const incidents = overview?.incidents ?? [];
  const hasCrit = incidents.some((i) => i.severity === 'critical');

  const mig = overview?.migrationStatus;
  const migTone: Tone = !mig
    ? 'unknown'
    : mig.tampered > 0 || mig.status === 'down'
      ? 'crit'
      : mig.pending > 0 || mig.status === 'degraded'
        ? 'warn'
        : 'ok';
  const migText = !mig
    ? NO_VALUE
    : mig.tampered > 0
      ? t('mon.overview.kpi.tampered', { count: mig.tampered })
      : mig.pending > 0
        ? t('mon.overview.kpi.pending', { pending: mig.pending })
        : t('mon.overview.kpi.synced', { count: mig.applied });

  const bkp = overview?.backupStatus;
  const bkpTone: Tone = !bkp || bkp.status === 'unknown'
    ? 'unknown'
    : bkp.status === 'critical'
      ? 'crit'
      : bkp.stale || bkp.status === 'warning'
        ? 'warn'
        : 'ok';
  const bkpText = !bkp || bkp.status === 'unknown'
    ? t('mon.overview.kpi.backupNone')
    : bkp.stale
      ? t('mon.overview.kpi.backupStale')
      : bkp.status === 'critical'
        ? t('mon.status.critical')
        : t('mon.overview.kpi.backupOk');

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* 1. Top 5 Slowest Endpoints (Bar Chart) */}
      <Panel
        title={t('mon.overview.diag.slowTitle')}
        hint={t('mon.overview.diag.slowHint')}
        className="xl:col-span-5"
        actions={
          <Button size="xs" variant="ghost" onClick={() => navigate('traffic')}>
            <span>{t('mon.overview.diag.slowViewAll')}</span>
            <ArrowRight />
          </Button>
        }
      >
        {slowEndpointsLoading && !slowEndpoints ? (
          <PanelState status="loading" skeleton="rows" />
        ) : slowEndpointsError && !slowEndpoints ? (
          <PanelState status="error" error={slowEndpointsError} onRetry={onRetrySlowEndpoints} />
        ) : barItems.length === 0 ? (
          <div className="flex h-36 items-center justify-center rounded-md border border-dashed border-border px-4 text-center text-xs text-muted">
            {t('mon.overview.diag.slowEmpty')}
          </div>
        ) : (
          <BarList items={barItems} />
        )}
      </Panel>

      {/* 2. Resource Saturation & Layer Throughput */}
      <Panel
        title={t('mon.overview.diag.capacityTitle')}
        hint={t('mon.overview.diag.capacityHint')}
        className="xl:col-span-3"
      >
        <div className="flex h-full flex-col justify-between gap-3">
          <div className="flex flex-col gap-2.5">
            {(['cpu', 'memory', 'dbPool', 'workerConcurrency'] as const).map((key) => {
              const item = capacities.find((c) => c.key === key);
              const detail =
                item && item.used !== null && item.limit !== null
                  ? `${Math.round(item.used)}/${Math.round(item.limit)} ${item.unit}`
                  : undefined;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => navigate(CAP_TARGET[key])}
                  className="flex flex-col gap-1 rounded-md p-1.5 text-left transition-colors hover:bg-panel-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-fg-2">{t(CAP_LABEL_KEY[key])}</span>
                      {item?.runtime && (
                        <span className="shrink-0 rounded bg-panel-2 px-1 py-px font-mono text-2xs text-muted">
                          {item.runtime}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 font-mono text-2xs tabular-nums text-muted">
                      {detail ? `${detail} · ` : ''}
                      <strong className="text-fg">
                        {item?.percent !== null && item?.percent !== undefined ? `${Math.round(item.percent)}%` : NO_VALUE}
                      </strong>
                    </span>
                  </div>
                  <UsageBar
                    percent={item?.percent ?? null}
                    thresholds={CAP_THRESHOLDS}
                    showValue={false}
                  />
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5 border-t border-border pt-2.5">
            {[
              { label: t('mon.overview.diag.tpDb'), val: tp?.dbQueriesPerSec !== null && tp?.dbQueriesPerSec !== undefined ? `${Math.round(tp.dbQueriesPerSec)}/s` : NO_VALUE },
              { label: t('mon.overview.diag.tpCache'), val: tp?.cacheOpsPerSec !== null && tp?.cacheOpsPerSec !== undefined ? `${Math.round(tp.cacheOpsPerSec)}/s` : NO_VALUE },
              { label: t('mon.overview.diag.tpJobs'), val: tp?.jobsPerMin !== null && tp?.jobsPerMin !== undefined ? f.compact(tp.jobsPerMin) : NO_VALUE },
              { label: t('mon.overview.diag.tpQueue'), val: tp?.queueWaiting !== null && tp?.queueWaiting !== undefined ? f.compact(tp.queueWaiting) : NO_VALUE },
            ].map((cell) => (
              <div key={cell.label} className="flex items-center justify-between rounded bg-bg px-2 py-1 text-2xs">
                <span className="text-muted">{cell.label}</span>
                <span className="font-mono font-medium tabular-nums text-fg">{cell.val}</span>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      {/* 3. Service Health Matrix + Active Issues */}
      <Panel
        title={t('mon.overview.diag.healthTitle')}
        className="xl:col-span-4"
        actions={
          <Badge tone={hasCrit ? 'crit' : incidents.length > 0 ? 'warn' : 'ok'} size="xs" className="font-mono tabular-nums">
            {incidents.length > 0
              ? t('mon.overview.diag.openCount', { count: incidents.length })
              : t('mon.overview.diag.allHealthy')}
          </Badge>
        }
      >
        <div className="flex flex-col gap-2.5">
          {incidents.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {incidents.slice(0, 3).map((item) => {
                const tone = toneOf(item.severity);
                return (
                  <li
                    key={item.id}
                    className={cn('flex items-start justify-between gap-2 rounded-md border px-2.5 py-2 text-xs', TONE_CLASS[tone].soft)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-fg">{item.title}</div>
                      {item.description && (
                        <div className="mt-0.5 line-clamp-2 font-mono text-2xs text-muted" title={item.description}>
                          {item.description}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(item.targetSection)}
                      className={cn('mt-0.5 shrink-0 font-mono text-2xs font-semibold hover:underline', TONE_CLASS[tone].fg)}
                    >
                      {t('mon.overview.diag.inspect')}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {healthMap.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted">{t('mon.overview.diag.healthEmpty')}</div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {healthMap.map((node) => {
                const tone = toneOf(node.status);
                const isIssue = tone === 'warn' || tone === 'crit';
                const sub = isIssue ? (node.subtext || node.metric) : (node.metric || node.subtext);
                const tip = [node.subtext, node.metric].filter(Boolean).join(' — ');
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => navigate(node.targetSection)}
                    className="flex min-w-0 flex-col gap-0.5 rounded-md border border-border bg-bg px-2.5 py-2 text-left transition-colors hover:border-border-strong hover:bg-panel-2"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <StatusDot tone={tone} size="xs" className="shrink-0" />
                      <span className="truncate text-xs font-medium text-fg" title={node.name}>
                        {node.name}
                      </span>
                    </span>
                    {sub && (
                      <span
                        title={tip || sub}
                        className={cn(
                          'truncate pl-3 font-mono text-2xs tabular-nums',
                          tone === 'crit' ? 'text-crit-fg' : tone === 'warn' ? 'text-warn-fg' : 'text-muted',
                        )}
                      >
                        {sub}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* 4 ô tín hiệu nền tảng: Migration, Backup, Secrets & Releases */}
          <div className="grid grid-cols-2 gap-1.5 border-t border-border pt-2">
            <button
              type="button"
              onClick={() => navigate('database')}
              className={cn('flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-2xs transition-colors hover:brightness-110', TONE_CLASS[migTone].soft)}
            >
              <span className="text-muted">{t('mon.overview.kpi.migrations')}</span>
              <span className={cn('truncate font-mono font-semibold tabular-nums', TONE_CLASS[migTone].fg)}>{migText}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('backups')}
              className={cn('flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-2xs transition-colors hover:brightness-110', TONE_CLASS[bkpTone].soft)}
            >
              <span className="text-muted">{t('mon.overview.kpi.backup')}</span>
              <span className={cn('truncate font-mono font-semibold tabular-nums', TONE_CLASS[bkpTone].fg)}>{bkpText}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('security')}
              className={cn(
                'flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-2xs transition-colors hover:brightness-110',
                TONE_CLASS[
                  signals.missingSecrets === null
                    ? 'unknown'
                    : signals.missingSecrets > 0
                      ? 'warn'
                      : 'ok'
                ].soft,
              )}
            >
              <span className="text-muted">{t('mon.signals.secrets')}</span>
              <span
                className={cn(
                  'truncate font-mono font-semibold tabular-nums',
                  TONE_CLASS[
                    signals.missingSecrets === null
                      ? 'unknown'
                      : signals.missingSecrets > 0
                        ? 'warn'
                        : 'ok'
                  ].fg,
                )}
              >
                {signals.missingSecrets === null || signals.totalSecrets === null
                  ? NO_VALUE
                  : signals.missingSecrets > 0
                    ? t('mon.signals.secretsMissing', { count: signals.missingSecrets })
                    : t('mon.signals.secretsOk', { total: signals.totalSecrets })}
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('releases')}
              className={cn(
                'flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-2xs transition-colors hover:brightness-110',
                TONE_CLASS[
                  signals.securityUpdateCount && signals.securityUpdateCount > 0
                    ? 'crit'
                    : signals.upgradableCount && signals.upgradableCount > 0
                      ? 'info'
                      : 'ok'
                ].soft,
              )}
            >
              <span className="text-muted">{t('mon.signals.releases')}</span>
              <span
                className={cn(
                  'truncate font-mono font-semibold tabular-nums',
                  TONE_CLASS[
                    signals.securityUpdateCount && signals.securityUpdateCount > 0
                      ? 'crit'
                      : signals.upgradableCount && signals.upgradableCount > 0
                        ? 'info'
                        : 'ok'
                  ].fg,
                )}
              >
                {signals.upgradableCount && signals.upgradableCount > 0
                  ? t('mon.signals.releasesUpdates', { count: signals.upgradableCount })
                  : overview?.systemInfo
                    ? t('mon.signals.releasesSynced', { count: overview.systemInfo.modules.enabled })
                    : NO_VALUE}
              </span>
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
};
