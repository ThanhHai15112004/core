import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CircleAlert,
  Cpu,
  Database,
  GitCommitHorizontal,
  HardDrive,
  Zap,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { toneOf, type Tone } from '@core/theme';
import { Badge, Button, Hint } from '@core/ui/primitives';
import { Panel, StatusDot, UsageBar } from '@core/ui/blocks';
import type { MonitoringPageId } from '../../constants/navigation';
import type {
  DetailedHealthCheckResult,
  HealthIndicatorStatusValue,
} from '../../types/health.types';

interface HealthDependenciesGridProps {
  details: DetailedHealthCheckResult;
  onNavigate: (page: MonitoringPageId) => void;
}

const LEFT_ACCENT: Record<Tone, string> = {
  ok: 'border-l-ok',
  warn: 'border-l-warn',
  crit: 'border-l-crit border-crit-border/60',
  info: 'border-l-info',
  unknown: 'border-l-border-strong',
};

function statusLabelKey(status: HealthIndicatorStatusValue): string {
  if (status === 'up') return 'mon.health.status.up';
  if (status === 'degraded') return 'mon.health.status.degraded';
  return 'mon.health.status.down';
}

function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return NO_VALUE;
  return `${Math.round(ms)} ms`;
}

export const HealthDependenciesGrid: React.FC<HealthDependenciesGridProps> = ({
  details,
  onNavigate,
}) => {
  const { t } = useLocale();
  const { dependencies, settings } = details;
  const { process: proc, database, redis, queue, storage, migration } = dependencies;

  const procTone = toneOf(proc.status);
  const dbTone = toneOf(database.status);
  const redisTone = toneOf(redis.status);
  const queueTone = toneOf(queue.status);
  const storageTone = toneOf(storage.status);
  const migTone: Tone = !migration.enabled
    ? 'unknown'
    : migration.tampered > 0
      ? 'crit'
      : toneOf(migration.status);

  const heapPct = Math.round(proc.heapRatio * 100);
  const heapLimitPct = Math.round(settings.heapLimitRatio * 100);

  const queueItems = queue.queues ?? [];
  const totalWaiting = queueItems.reduce((sum, q) => sum + q.waiting + q.delayed, 0);
  const totalFailed = queueItems.reduce((sum, q) => sum + q.failed, 0);
  const totalWorkers = queueItems.reduce((sum, q) => sum + q.workers, 0);
  const problemQueues = queueItems.filter(
    (q) =>
      q.failed > 0 ||
      q.paused ||
      q.waiting + q.delayed >= settings.queueBacklogWarnThreshold ||
      (q.waiting > 0 && q.workers === 0),
  );

  const migBadgeLabel = !migration.enabled
    ? t('mon.health.deps.migration.disabledStatus')
    : migration.tampered > 0
      ? t('mon.health.deps.migration.tamperedStatus')
      : migration.pending > 0
        ? t('mon.health.deps.migration.pendingStatus')
        : t('mon.health.deps.migration.upToDate');

  const cardClass = (tone: Tone) =>
    cn(
      'flex min-w-0 cursor-pointer flex-col justify-between gap-3 rounded-xl border border-border border-l-[3px] bg-panel-2/60 p-3.5 text-left shadow-sm transition-all hover:border-border-strong hover:bg-panel-2 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
      LEFT_ACCENT[tone],
    );

  const handleCardKeyDown = (e: React.KeyboardEvent, page: MonitoringPageId) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onNavigate(page);
    }
  };

  return (
    <Panel
      title={t('mon.health.deps.title')}
      icon={<Activity className="size-4" />}
      hint={t('mon.health.deps.hint')}
      actions={
        <Badge tone="unknown" size="xs">
          {t('mon.health.common.readOnly')}
        </Badge>
      }
    >
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* 1. Process & Event Loop */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('runtimes')}
          onKeyDown={(e) => handleCardKeyDown(e, 'runtimes')}
          className={cardClass(procTone)}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <StatusDot tone={procTone} size="sm" />
              <Cpu className="size-3.5 shrink-0 text-muted" />
              <span className="truncate text-sm font-semibold text-fg">
                {t('mon.health.deps.process.title')}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="font-mono text-xs font-medium tabular-nums text-fg-2">
                {formatMs(proc.eventLoopLagMs)}
              </span>
              <Badge tone={procTone} size="xs">
                {t(statusLabelKey(proc.status))}
              </Badge>
            </div>
          </div>

          <div className="flex flex-col gap-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">{t('mon.health.deps.process.eventLoop')}</span>
              <span className="tabular-nums text-fg-2">
                <span className="font-mono font-medium">{formatMs(proc.eventLoopLagMs)}</span>
                <span className="ml-1.5 text-2xs text-faint">
                  {t('mon.health.deps.process.warnAt', { ms: settings.eventLoopLagWarnMs })}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-20 shrink-0 text-muted">{t('mon.health.deps.process.heap')}</span>
              <UsageBar
                percent={heapPct}
                thresholds={{ warn: Math.round(heapLimitPct * 0.8), crit: heapLimitPct }}
                className="flex-1"
              />
              <span className="shrink-0 font-mono text-2xs tabular-nums text-muted">
                {`${Math.round(proc.heapUsedMb)}/${Math.round(proc.heapLimitMb)} MB`}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">{t('mon.health.deps.process.inFlight')}</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-medium tabular-nums text-fg">
                  {proc.inFlightRequests}
                </span>
                {proc.draining && (
                  <Badge tone="warn" size="xs">
                    {t('mon.health.deps.process.draining')}
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. Database */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('database')}
          onKeyDown={(e) => handleCardKeyDown(e, 'database')}
          className={cardClass(dbTone)}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <StatusDot tone={dbTone} size="sm" />
              <Database className="size-3.5 shrink-0 text-muted" />
              <span className="truncate text-sm font-semibold text-fg">
                {t('mon.health.deps.database.title')}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="font-mono text-xs font-medium tabular-nums text-fg-2">
                {formatMs(database.latencyMs)}
              </span>
              <Badge tone={dbTone} size="xs">
                {t(statusLabelKey(database.status))}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.database.state')}</div>
              <div className="mt-0.5 truncate font-mono font-medium text-fg">
                {database.state ?? NO_VALUE}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.database.latency')}</div>
              <div className="mt-0.5 font-mono font-medium tabular-nums text-fg">
                {formatMs(database.latencyMs)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.database.timeout')}</div>
              <div className="mt-0.5 font-mono font-medium tabular-nums text-fg-2">
                {formatMs(database.timeoutMs ?? settings.dbTimeoutMs)}
              </div>
            </div>
          </div>

          {database.error && (
            <div className="rounded-lg border border-crit-border/50 bg-crit-bg/50 px-2.5 py-1.5 text-2xs text-crit-fg">
              {database.error}
            </div>
          )}
        </div>

        {/* 3. Redis */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('cache')}
          onKeyDown={(e) => handleCardKeyDown(e, 'cache')}
          className={cardClass(redisTone)}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <StatusDot tone={redisTone} size="sm" />
              <Zap className="size-3.5 shrink-0 text-muted" />
              <span className="truncate text-sm font-semibold text-fg">
                {t('mon.health.deps.redis.title')}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="font-mono text-xs font-medium tabular-nums text-fg-2">
                {formatMs(redis.latencyMs)}
              </span>
              <Badge tone={redisTone} size="xs">
                {t(statusLabelKey(redis.status))}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.redis.state')}</div>
              <div className="mt-0.5 truncate font-mono font-medium text-fg">
                {redis.state ?? NO_VALUE}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.redis.latency')}</div>
              <div className="mt-0.5 font-mono font-medium tabular-nums text-fg">
                {formatMs(redis.latencyMs)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.redis.degradedAt')}</div>
              <div className="mt-0.5 font-mono font-medium tabular-nums text-fg-2">
                {formatMs(settings.redisDegradedLatencyMs)}
              </div>
            </div>
          </div>

          {(redis.error || (redis.warnings && redis.warnings.length > 0)) && (
            <div
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-2xs',
                redis.error
                  ? 'border-crit-border/50 bg-crit-bg/50 text-crit-fg'
                  : 'border-warn-border/50 bg-warn-bg/50 text-warn-fg',
              )}
            >
              {redis.error ?? redis.warnings?.join('; ')}
            </div>
          )}
        </div>

        {/* 4. Queues */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('workers')}
          onKeyDown={(e) => handleCardKeyDown(e, 'workers')}
          className={cardClass(queueTone)}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <StatusDot tone={queueTone} size="sm" />
              <Boxes className="size-3.5 shrink-0 text-muted" />
              <span className="truncate text-sm font-semibold text-fg">
                {t('mon.health.deps.queue.title')}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-xs tabular-nums text-muted">
                {t('mon.health.deps.queue.queueCount', { count: queueItems.length })}
              </span>
              <Badge tone={queueTone} size="xs">
                {t(statusLabelKey(queue.status))}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.queue.waiting')}</div>
              <div
                className={cn(
                  'mt-0.5 font-mono font-medium tabular-nums',
                  totalWaiting >= settings.queueBacklogWarnThreshold ? 'text-warn-fg' : 'text-fg',
                )}
              >
                {totalWaiting}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.queue.failed')}</div>
              <div
                className={cn(
                  'mt-0.5 font-mono font-medium tabular-nums',
                  totalFailed > 0 ? 'text-crit-fg' : 'text-fg',
                )}
              >
                {totalFailed}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.queue.workers')}</div>
              <div className="mt-0.5 font-mono font-medium tabular-nums text-fg">{totalWorkers}</div>
            </div>
          </div>

          {problemQueues.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {problemQueues.slice(0, 3).map((q) => (
                <Badge
                  key={q.name}
                  tone={q.failed > 0 ? 'crit' : 'warn'}
                  size="xs"
                  className="font-mono tabular-nums"
                >
                  {`${q.name} (${q.failed > 0 ? `${q.failed}F` : `${q.waiting + q.delayed}W`})`}
                </Badge>
              ))}
              {problemQueues.length > 3 && (
                <span className="text-2xs tabular-nums text-muted">
                  {t('mon.health.deps.queue.moreQueues', { count: problemQueues.length - 3 })}
                </span>
              )}
            </div>
          )}

          {queue.error && (
            <div className="rounded-lg border border-crit-border/50 bg-crit-bg/50 px-2.5 py-1.5 text-2xs text-crit-fg">
              {queue.error}
            </div>
          )}
        </div>

        {/* 5. Storage */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('storage')}
          onKeyDown={(e) => handleCardKeyDown(e, 'storage')}
          className={cardClass(storageTone)}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <StatusDot tone={storageTone} size="sm" />
              <HardDrive className="size-3.5 shrink-0 text-muted" />
              <span className="truncate text-sm font-semibold text-fg">
                {t('mon.health.deps.storage.title')}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="font-mono text-xs font-medium tabular-nums text-fg-2">
                {formatMs(storage.latencyMs)}
              </span>
              <Badge tone={storageTone} size="xs">
                {t(statusLabelKey(storage.status))}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.storage.driver')}</div>
              <div className="mt-0.5 truncate font-mono font-medium uppercase text-fg">
                {storage.driver || NO_VALUE}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.storage.writeProbe')}</div>
              <div className="mt-0.5">
                <Badge tone={storage.writeProbeEnabled ? 'info' : 'unknown'} size="xs">
                  {t(storage.writeProbeEnabled ? 'mon.health.common.on' : 'mon.health.common.off')}
                </Badge>
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.storage.timeout')}</div>
              <div className="mt-0.5 font-mono font-medium tabular-nums text-fg-2">
                {formatMs(storage.timeoutMs ?? settings.storageTimeoutMs)}
              </div>
            </div>
          </div>

          {storage.error && (
            <div className="rounded-lg border border-crit-border/50 bg-crit-bg/50 px-2.5 py-1.5 text-2xs text-crit-fg">
              {storage.error}
            </div>
          )}
        </div>

        {/* 6. Migrations */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('database')}
          onKeyDown={(e) => handleCardKeyDown(e, 'database')}
          className={cardClass(migTone)}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <StatusDot tone={migTone} size="sm" />
              <GitCommitHorizontal className="size-3.5 shrink-0 text-muted" />
              <span className="truncate text-sm font-semibold text-fg">
                {t('mon.health.deps.migration.title')}
              </span>
            </div>
            <Badge tone={migTone} size="xs" className="shrink-0">
              {migBadgeLabel}
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.migration.applied')}</div>
              <div className="mt-0.5 font-mono font-medium tabular-nums text-fg">
                {`${migration.applied}/${migration.total}`}
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-2xs text-muted">
                <span>{t('mon.health.deps.migration.pending')}</span>
                {migration.pendingNames.length > 0 && (
                  <Hint
                    content={`${t('mon.health.deps.migration.pendingNamesHint')} ${migration.pendingNames.join(', ')}`}
                  >
                    <span
                      className="inline-flex cursor-help text-warn-fg"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <CircleAlert className="size-3" />
                    </span>
                  </Hint>
                )}
              </div>
              <div
                className={cn(
                  'mt-0.5 font-mono font-medium tabular-nums',
                  migration.pending > 0 ? 'text-warn-fg' : 'text-fg',
                )}
              >
                {migration.pending}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-2xs text-muted">{t('mon.health.deps.migration.tampered')}</div>
              <div
                className={cn(
                  'mt-0.5 font-mono font-medium tabular-nums',
                  migration.tampered > 0 ? 'text-crit-fg' : 'text-fg',
                )}
              >
                {migration.tampered}
              </div>
            </div>
          </div>

          {(migration.tampered > 0 || migration.tamperedNames.length > 0) && (
            <div
              className="flex flex-col gap-2 rounded-lg border border-crit-border/60 bg-crit-bg/60 p-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-2xs font-semibold text-crit-fg">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  <span>{t('mon.health.deps.migration.tamperedAlert')}</span>
                </span>
                <Button
                  size="xs"
                  variant="destructive-outline"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('database');
                  }}
                >
                  <span>{t('mon.health.deps.migration.openMigrations')}</span>
                  <ArrowUpRight className="size-3" />
                </Button>
              </div>
              {migration.tamperedNames.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {migration.tamperedNames.map((name) => (
                    <Badge key={name} tone="crit" size="xs" className="font-mono">
                      {name}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}

          {migration.error && (
            <div className="rounded-lg border border-crit-border/50 bg-crit-bg/50 px-2.5 py-1.5 text-2xs text-crit-fg">
              {migration.error}
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
};
