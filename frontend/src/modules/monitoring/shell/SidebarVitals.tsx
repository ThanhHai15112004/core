import React from 'react';
import { useLocale } from '@core/i18n/index';
import { formatDuration, NO_VALUE } from '@core/lib/format';
import { API_LATENCY_THRESHOLD_MS } from '@core/constants/ui.constants';
import { cn } from '@core/lib/cn';
import { TONE_CLASS, type Tone } from '@core/theme';
import { StatusDot } from '@core/ui/blocks';
import { useMonitoring } from '../context/monitoring-context';

function barTone(percent: number | null, warn: number, crit: number): Tone {
  if (percent === null) return 'unknown';
  if (percent >= crit) return 'crit';
  if (percent >= warn) return 'warn';
  return 'ok';
}

/** Thanh nhịp tim siêu gọn ở đáy Sidebar: CPU · RAM nằm ngang + API Ping 1 dòng. */
export const SidebarVitals: React.FC = () => {
  const { t } = useLocale();
  const { runtimes, latencyMs, isOffline } = useMonitoring();

  const cpuPercent = runtimes?.summary.totalCpuPercent ?? null;
  const memMb = runtimes?.summary.totalMemoryMb ?? null;
  const memLimit = runtimes?.summary.totalMemoryLimitMb ?? null;
  const memPercent =
    memMb !== null && memLimit !== null && memLimit > 0 ? Math.min(100, (memMb / memLimit) * 100) : null;

  const cpuTone = barTone(cpuPercent, 70, 90);
  const memTone = barTone(memPercent, 75, 90);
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
    <div className="mb-2 flex flex-col gap-2 rounded-md bg-panel px-2.5 py-2">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-2xs">
            <span className="text-muted">{t('mon.vitals.cpu')}</span>
            <span className={cn('font-mono tabular-nums', cpuTone === 'ok' ? 'text-fg' : TONE_CLASS[cpuTone].fg)}>
              {cpuPercent !== null ? `${cpuPercent.toFixed(1)}%` : NO_VALUE}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-panel-3">
            <div
              className={cn('h-full rounded-full transition-[width] duration-300', TONE_CLASS[cpuTone].bg)}
              style={{ width: `${Math.min(100, Math.max(0, cpuPercent ?? 0))}%` }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-1 text-2xs">
            <span className="text-muted">{t('mon.vitals.memory')}</span>
            <span
              className={cn('truncate font-mono tabular-nums', memTone === 'ok' ? 'text-fg' : TONE_CLASS[memTone].fg)}
              title={memMb !== null && memLimit !== null ? `${Math.round(memMb)} / ${Math.round(memLimit)} MB` : undefined}
            >
              {memMb !== null && memLimit !== null
                ? `${Math.round(memMb)}/${Math.round(memLimit)}M`
                : memPercent !== null
                  ? `${Math.round(memPercent)}%`
                  : NO_VALUE}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-panel-3">
            <div
              className={cn('h-full rounded-full transition-[width] duration-300', TONE_CLASS[memTone].bg)}
              style={{ width: `${Math.min(100, Math.max(0, memPercent ?? 0))}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border pt-1.5 text-2xs">
        <span className="flex items-center gap-1.5 text-muted">
          <StatusDot tone={pingTone} size="xs" pulse={pingTone === 'ok'} />
          <span>{t('mon.vitals.apiPing')}</span>
        </span>
        <span className={cn('font-mono tabular-nums', pingTone === 'ok' ? 'text-fg-2' : TONE_CLASS[pingTone].fg)}>
          {isOffline ? t('mon.topbar.offline') : latencyMs !== null ? formatDuration(latencyMs) : NO_VALUE}
        </span>
      </div>
    </div>
  );
};
