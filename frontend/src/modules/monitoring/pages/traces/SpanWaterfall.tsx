import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, FileSearch, X } from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { Badge, Button } from '@core/ui/primitives';
import {
  CopyButton,
  JsonView,
  KeyValueGrid,
  Panel,
  StatusBanner,
  StatusDot,
  Timeline,
  Truncate,
  type TimelineItem,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import type { TraceDto } from '../../types/logs-ops.types';
import {
  buildSpanWaterfall,
  formatLogClockMs,
  spanCategoryTone,
  spanStatusTone,
  traceStatusTone,
} from '../logs/logs-format';

interface SpanWaterfallProps {
  trace: TraceDto;
  onClose?: () => void;
}

export const SpanWaterfall: React.FC<SpanWaterfallProps> = ({ trace, onClose }) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);

  const waterfall = useMemo(() => buildSpanWaterfall(trace.spans), [trace.spans]);
  const selectedSpan = useMemo(
    () => trace.spans.find((s) => s.spanId === selectedSpanId) ?? null,
    [selectedSpanId, trace.spans],
  );

  const timelineItems = useMemo<TimelineItem[]>(() => {
    return trace.events.map((ev, idx) => ({
      id: `${ev.at}-${ev.logId ?? idx}-${idx}`,
      tone: ev.level === 'error' ? 'crit' : ev.level === 'warn' ? 'warn' : 'info',
      time: formatLogClockMs(ev.at),
      title: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Badge size="xs">
            <span className="font-mono">{ev.component}</span>
          </Badge>
          {ev.module && (
            <span className="font-mono text-xs text-info-fg">{ev.module}</span>
          )}
          <span className="text-sm">{ev.label}</span>
        </span>
      ),
      detail: (
        <div className="flex flex-col gap-1">
          {ev.detail && <span className="font-mono text-xs text-muted">{ev.detail}</span>}
          {ev.link?.kind === 'job' && (
            <div>
              <Button
                size="xs"
                variant="ghost"
                onClick={() =>
                  navigate('jobs', {
                    jobId: ev.link!.id,
                    ...(ev.link!.queue ? { queue: ev.link!.queue } : {}),
                  })
                }
              >
                <span>{t('mon.traces.waterfall.openJobBtn')}</span>
                <ArrowUpRight className="size-3" />
              </Button>
            </div>
          )}
          {ev.link?.kind === 'execution' && (
            <div>
              <Button size="xs" variant="ghost" onClick={() => navigate('scheduler')}>
                <span>{t('mon.traces.waterfall.openExecutionBtn')}</span>
                <ArrowUpRight className="size-3" />
              </Button>
            </div>
          )}
        </div>
      ),
    }));
  }, [navigate, t, trace.events]);

  const statusTone = traceStatusTone(trace.status);
  const logLookupParams = trace.correlationId
    ? { correlationId: trace.correlationId }
    : trace.traceId
      ? { traceId: trace.traceId }
      : { q: trace.id };

  return (
    <div className="flex flex-col gap-4">
      {/* Header Summary Panel */}
      <Panel
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="font-mono">
              {t('mon.traces.waterfall.title', { id: trace.traceId ?? trace.id })}
            </span>
            <Badge tone={statusTone} size="xs">
              <StatusDot tone={statusTone} size="xs" />
              <span>{t(`mon.traces.waterfall.status.${trace.status}`)}</span>
            </Badge>
            <Badge size="xs">
              <span className="font-mono">{f.duration(trace.durationMs)}</span>
            </Badge>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="xs"
              variant="secondary"
              onClick={() => navigate('logs', logLookupParams)}
            >
              <FileSearch className="size-3.5" />
              <span>{t('mon.traces.waterfall.openLogsBtn')}</span>
            </Button>
            {onClose && (
              <Button size="xs" variant="ghost" onClick={onClose}>
                <X className="size-3.5" />
                <span>{t('mon.traces.lookup.clearBtn')}</span>
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
          <span>
            {t('mon.traces.waterfall.countsSummary', {
              logs: f.number(trace.counts.logs),
              errors: f.number(trace.counts.errors),
              jobs: f.number(trace.counts.jobs),
              requests: f.number(trace.counts.requests),
            })}
          </span>
          {trace.traceId && (
            <span className="inline-flex items-center gap-1 font-mono">
              <span>trace:{trace.traceId}</span>
              <CopyButton value={trace.traceId} size="xs" />
            </span>
          )}
          {trace.correlationId && (
            <span className="inline-flex items-center gap-1 font-mono">
              <span>corr:{trace.correlationId}</span>
              <CopyButton value={trace.correlationId} size="xs" />
            </span>
          )}
        </div>
      </Panel>

      {trace.truncated && (
        <StatusBanner
          tone="warn"
          className="mb-0"
          title={t('mon.traces.waterfall.truncatedBanner')}
        />
      )}

      {/* First Failure Point Banner */}
      {trace.failurePoint && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.traces.waterfall.failurePointTitle', {
            component: trace.failurePoint.component,
            label: trace.failurePoint.label,
          })}
          description={
            trace.failurePoint.errorType
              ? t('mon.traces.waterfall.failurePointError', {
                  error: trace.failurePoint.errorType,
                })
              : undefined
          }
          actions={
            trace.failurePoint.logId ? (
              <Button
                size="xs"
                variant="destructive"
                onClick={() => navigate('logs', { q: trace.failurePoint!.logId })}
              >
                <span>{t('mon.traces.waterfall.viewFailureLogBtn')}</span>
                <ArrowUpRight className="size-3.5" />
              </Button>
            ) : undefined
          }
        />
      )}

      {/* Service Flow Strip */}
      {trace.flow.length > 0 && (
        <Panel title={t('mon.traces.waterfall.flowTitle', { count: trace.flow.length })}>
          <div className="flex flex-wrap items-center gap-2">
            {trace.flow.map((node, idx) => (
              <React.Fragment key={`${node.component}-${node.firstAt}`}>
                {idx > 0 && <ArrowRight className="size-3.5 shrink-0 text-faint" />}
                <div
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs',
                    node.status === 'error'
                      ? 'border-crit-border bg-crit-bg text-crit-fg'
                      : 'border-border bg-panel-2 text-fg',
                  )}
                >
                  <StatusDot tone={node.status === 'error' ? 'crit' : 'ok'} size="xs" />
                  <span className="font-mono font-semibold">{node.label}</span>
                  <Badge size="xs">
                    <span className="font-mono">{node.events}</span>
                  </Badge>
                </div>
              </React.Fragment>
            ))}
          </div>
        </Panel>
      )}

      {/* Span Waterfall */}
      <Panel
        title={t('mon.traces.waterfall.spansTitle', {
          count: trace.spans.length,
          total: f.duration(waterfall.totalMs),
        })}
      >
        {waterfall.rows.length === 0 ? (
          <div className="text-xs text-muted">{t('mon.traces.waterfall.spansEmpty')}</div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="divide-y divide-border overflow-x-auto rounded-lg border border-border">
              <div className="grid min-w-[640px] grid-cols-[minmax(220px,1.2fr)_minmax(240px,2fr)_88px] items-center gap-3 bg-panel-2 px-3 py-2 text-2xs font-semibold uppercase tracking-wide text-muted">
                <span>{t('mon.traces.waterfall.spanCols.operation')}</span>
                <span>{t('mon.traces.waterfall.spanCols.timeline')}</span>
                <span className="text-right">{t('mon.traces.waterfall.spanCols.duration')}</span>
              </div>

              {waterfall.rows.map((row) => {
                const { span, depth, offsetPct, widthPct } = row;
                const isSelected = selectedSpanId === span.spanId;
                const isErr = span.status === 'error';
                const barToneClass = isErr
                  ? 'bg-crit'
                  : span.category === 'db'
                    ? 'bg-warn'
                    : span.category === 'http'
                      ? 'bg-ok'
                      : 'bg-info';
                return (
                  <button
                    key={span.spanId}
                    type="button"
                    onClick={() =>
                      setSelectedSpanId((curr) => (curr === span.spanId ? null : span.spanId))
                    }
                    className={cn(
                      'grid w-full min-w-[640px] grid-cols-[minmax(220px,1.2fr)_minmax(240px,2fr)_88px] items-center gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-panel-2/60',
                      isSelected && 'bg-primary-bg/10',
                    )}
                  >
                    <div
                      className="flex min-w-0 items-center gap-1.5"
                      style={{ paddingLeft: `${depth * 14}px` }}
                    >
                      <Badge tone={spanCategoryTone(span.category)} size="xs">
                        <span className="font-mono">{span.category}</span>
                      </Badge>
                      <Truncate
                        text={span.name}
                        lines={1}
                        mono
                        className={cn(isErr ? 'text-crit-fg font-semibold' : 'text-fg')}
                      />
                    </div>

                    <div className="relative h-4 rounded bg-panel-3/70">
                      <div
                        className={cn('absolute top-0.5 bottom-0.5 rounded-sm', barToneClass)}
                        style={{
                          left: `${offsetPct}%`,
                          width: `${widthPct}%`,
                        }}
                      />
                    </div>

                    <span className="text-right font-mono text-2xs tabular-nums text-fg-2">
                      {f.duration(span.durationMs)}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedSpan && (
              <div className="flex flex-col gap-2.5 rounded-lg border border-border-strong bg-panel-2/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-fg">
                    {t('mon.traces.waterfall.spanDetailTitle', { name: selectedSpan.name })}
                  </span>
                  <Badge tone={spanStatusTone(selectedSpan.status)} size="xs">
                    <span className="font-mono">{selectedSpan.status}</span>
                  </Badge>
                </div>
                <KeyValueGrid
                  columns={3}
                  items={[
                    { label: 'spanId', value: selectedSpan.spanId, mono: true },
                    { label: 'parentSpanId', value: selectedSpan.parentSpanId ?? NO_VALUE, mono: true },
                    { label: 'runtime', value: `${selectedSpan.runtime} (${selectedSpan.service})`, mono: true },
                    { label: 'kind', value: selectedSpan.kind, mono: true },
                    { label: 'duration', value: f.duration(selectedSpan.durationMs), mono: true },
                    { label: 'statusMessage', value: selectedSpan.statusMessage ?? NO_VALUE, mono: true },
                  ]}
                />
                {Object.keys(selectedSpan.attributes).length > 0 && (
                  <JsonView value={selectedSpan.attributes} maxHeight={200} />
                )}
              </div>
            )}
          </div>
        )}
      </Panel>

      {/* Correlated Log Timeline */}
      <Panel title={t('mon.traces.waterfall.eventsTitle', { count: trace.events.length })}>
        <Timeline
          items={timelineItems}
          emptyMessage={t('mon.traces.waterfall.eventsEmpty')}
        />
      </Panel>
    </div>
  );
};
