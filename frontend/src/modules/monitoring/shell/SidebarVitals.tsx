import React from 'react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDuration, NO_VALUE } from '@core/lib/format';
import { API_LATENCY_THRESHOLD_MS } from '@core/constants/ui.constants';
import { cn } from '@core/lib/cn';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { StatusDot } from '@core/ui/blocks';
import { MONITORING_KEYS, useMonitoring } from '../context/monitoring-context';
import { monitoringApi } from '../services/monitoring.api';

/** Thẻ trạng thái hệ thống gọn ở đáy Sidebar — tự theo dõi độ trễ API để không kéo re-render toàn shell. */
export const SidebarVitals: React.FC = React.memo(() => {
  const { t } = useLocale();
  const { overview, overviewError, runtimes, isOffline, isOverviewOff } = useMonitoring();
  const pingQuery = useLiveQuery(MONITORING_KEYS.healthPing, monitoringApi.pingLiveness);
  const latencyMs = pingQuery.data?.latencyMs ?? null;

  const cpuPercent = runtimes?.summary.totalCpuPercent ?? null;
  const memMb = runtimes?.summary.totalMemoryMb ?? null;
  const memLimit = runtimes?.summary.totalMemoryLimitMb ?? null;
  const memPercent =
    memMb !== null && memLimit !== null && memLimit > 0 ? Math.min(100, (memMb / memLimit) * 100) : null;

  const overallStatus = overview?.overallHealth.status ?? (overviewError ? 'degraded' : 'healthy');
  const statusTone: Tone = isOffline ? 'crit' : isOverviewOff ? 'unknown' : toneOf(overallStatus);
  const statusLabel = isOffline
    ? t('mon.vitals.offline')
    : isOverviewOff
      ? t('mon.vitals.moduleOff')
      : statusTone === 'ok'
        ? t('mon.vitals.online')
        : t('mon.vitals.degraded');

  const pingTone: Tone = isOffline
    ? 'crit'
    : latencyMs === null
      ? 'unknown'
      : latencyMs >= API_LATENCY_THRESHOLD_MS.crit
        ? 'crit'
        : latencyMs >= API_LATENCY_THRESHOLD_MS.warn
          ? 'warn'
          : 'ok';

  return (
    <div className="mb-2.5 flex flex-col gap-2 rounded-xl border border-sidebar-border bg-sidebar-surface p-3">
      <div className="flex items-center gap-2 text-xs font-medium text-sidebar-fg">
        <StatusDot tone={statusTone} size="xs" pulse={statusTone === 'ok'} />
        <span className="truncate">{statusLabel}</span>
      </div>

      <div className="flex items-center justify-between gap-2 text-2xs tabular-nums text-sidebar-muted">
        <span>
          {t('mon.vitals.cpu')}{' '}
          <strong className="font-semibold text-sidebar-fg">
            {cpuPercent !== null ? `${cpuPercent.toFixed(0)}%` : NO_VALUE}
          </strong>
        </span>
        <span>
          {t('mon.vitals.memory')}{' '}
          <strong className="font-semibold text-sidebar-fg">
            {memPercent !== null ? `${Math.round(memPercent)}%` : NO_VALUE}
          </strong>
        </span>
        <span className={cn('font-medium', pingTone === 'ok' ? 'text-ok-fg' : TONE_CLASS[pingTone].fg)}>
          {isOffline ? t('mon.topbar.offline') : latencyMs !== null ? formatDuration(latencyMs) : NO_VALUE}
        </span>
      </div>
    </div>
  );
});
