import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  History,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import { Panel, PanelState, RelativeTime, SearchInput } from '@core/ui/blocks';
import type { PerfEventDto } from '../../types/performance.types';

type SeverityFilter = 'all' | PerfEventDto['severity'];
type SourceFilter = 'all' | PerfEventDto['source'];

interface PerformanceEventsTabProps {
  events: PerfEventDto[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  onNavigate: (target: string) => void;
}

function eventIcon(severity: PerfEventDto['severity']) {
  switch (severity) {
    case 'critical':
      return <ShieldAlert className="size-4 shrink-0 text-crit-fg" />;
    case 'warning':
      return <AlertTriangle className="size-4 shrink-0 text-warn-fg" />;
    case 'success':
      return <CheckCircle2 className="size-4 shrink-0 text-ok-fg" />;
    default:
      return <Info className="size-4 shrink-0 text-info-fg" />;
  }
}

function borderAccentClass(tone: Tone): string {
  switch (tone) {
    case 'crit':
      return 'border-l-crit';
    case 'warn':
      return 'border-l-warn';
    case 'ok':
      return 'border-l-ok';
    default:
      return 'border-l-info';
  }
}

export const PerformanceEventsTab: React.FC<PerformanceEventsTabProps> = ({
  events,
  loading,
  error,
  onRetry,
  onNavigate,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  const list = useMemo(() => events ?? [], [events]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return list.filter((e) => {
      if (severityFilter !== 'all' && e.severity !== severityFilter) return false;
      if (sourceFilter !== 'all' && e.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.message.toLowerCase().includes(q) ||
        (e.target?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [list, severityFilter, sourceFilter, deferredSearch]);

  const severityOptions: Array<{ id: SeverityFilter; label: string }> = useMemo(
    () => [
      { id: 'all', label: t('mon.performance.events.filterAll') },
      { id: 'critical', label: t('mon.performance.events.severityCritical') },
      { id: 'warning', label: t('mon.performance.events.severityWarning') },
      { id: 'success', label: t('mon.performance.events.severitySuccess') },
      { id: 'info', label: t('mon.performance.events.severityInfo') },
    ],
    [t],
  );

  const sourceOptions: Array<{ id: SourceFilter; label: string }> = useMemo(
    () => [
      { id: 'all', label: t('mon.performance.events.sourceAll') },
      { id: 'performance', label: t('mon.performance.events.sourcePerformance') },
      { id: 'runtime', label: t('mon.performance.events.sourceRuntime') },
    ],
    [t],
  );

  return (
    <Panel
      title={t('mon.performance.events.title')}
      icon={<History className="size-4" />}
      hint={t('mon.performance.events.hint')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="unknown" size="xs" className="tabular-nums">
            {t('mon.performance.events.countLabel', {
              shown: filtered.length,
              total: list.length,
            })}
          </Badge>
        </div>
      }
    >
      {/* Filter Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border/70 bg-panel-2/60 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-panel p-0.5">
            {severityOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSeverityFilter(opt.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  severityFilter === opt.id
                    ? 'bg-primary text-primary-fg shadow-sm'
                    : 'text-muted hover:text-fg',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-panel p-0.5">
            {sourceOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  sourceFilter === opt.id
                    ? 'bg-primary text-primary-fg shadow-sm'
                    : 'text-muted hover:text-fg',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={t('mon.performance.events.searchPlaceholder')}
          className="w-64"
        />
      </div>

      {loading && !events ? (
        <PanelState status="loading" skeleton="rows" />
      ) : error && !events ? (
        <PanelState status="error" error={error} onRetry={onRetry} />
      ) : filtered.length === 0 ? (
        <PanelState status="empty" message={t('mon.performance.events.empty')} />
      ) : (
        <div className="flex flex-col gap-2.5">
          {filtered.map((ev) => {
            const tone = toneOf(ev.severity);
            return (
              <div
                key={ev.id}
                className={cn(
                  'flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border border-l-[3px] bg-panel-2 p-3.5 transition-colors hover:border-border-strong',
                  borderAccentClass(tone),
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-panel">
                    {eventIcon(ev.severity)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={tone} size="xs">
                        {t(`mon.performance.status.${ev.severity}`)}
                      </Badge>
                      <Badge tone={ev.source === 'performance' ? 'info' : 'unknown'} size="xs">
                        {t(
                          ev.source === 'performance'
                            ? 'mon.performance.events.sourcePerformance'
                            : 'mon.performance.events.sourceRuntime',
                        )}
                      </Badge>
                      <span className="font-mono text-2xs tabular-nums text-muted">
                        {f.dateTime(ev.at, true)}
                      </span>
                      <RelativeTime value={ev.at} className="text-2xs text-faint" />
                    </div>
                    <h4 className={cn('mt-1 text-xs font-semibold', TONE_CLASS[tone].fg)}>
                      {ev.title}
                    </h4>
                    <p className="mt-0.5 text-xs leading-relaxed text-fg-2">{ev.message}</p>
                  </div>
                </div>

                {ev.target && (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => onNavigate(ev.target!)}
                  >
                    <span>{t('mon.performance.common.openModule')}</span>
                    <ArrowUpRight className="size-3.5" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
};
