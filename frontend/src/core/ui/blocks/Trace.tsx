import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  GitCommitHorizontal,
} from 'lucide-react';
import { cn } from '../../lib/cn';
import { formatDuration } from '../../lib/format';
import { useLocale } from '../../i18n/index';
import { Badge } from '../primitives/badge';
import { Button } from '../primitives/button';
import { Spinner } from '../primitives/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../primitives/tabs';
import { JsonView } from './JsonView';

export type TraceStatus = 'ok' | 'error' | 'running' | 'pending';

export interface TraceSpan {
  id: string;
  name: string;
  kind?: string;
  status: TraceStatus;
  /** Thời điểm bắt đầu (ms) tính từ đầu trace (mặc định 0). */
  startOffsetMs?: number;
  /** Thời lượng thực thi (ms). */
  durationMs?: number;
  input?: unknown;
  output?: unknown;
  metadata?: Record<string, unknown>;
  children?: readonly TraceSpan[];
}

export interface TraceProps {
  title?: string;
  spans: readonly TraceSpan[];
  totalDurationMs?: number;
  defaultExpandedIds?: readonly string[];
  className?: string;
}

function collectIds(spans: readonly TraceSpan[], acc: string[] = []): string[] {
  for (const s of spans) {
    acc.push(s.id);
    if (s.children?.length) collectIds(s.children, acc);
  }
  return acc;
}

function computeTotalDuration(spans: readonly TraceSpan[]): number {
  let max = 0;
  const walk = (list: readonly TraceSpan[]) => {
    for (const s of list) {
      const end = (s.startOffsetMs ?? 0) + (s.durationMs ?? 0);
      if (end > max) max = end;
      if (s.children?.length) walk(s.children);
    }
  };
  walk(spans);
  return max;
}

const STATUS_STYLE: Record<TraceStatus, { iconClass: string; barClass: string; tone: 'ok' | 'crit' | 'info' | 'unknown' }> = {
  ok: { iconClass: 'text-ok-fg', barClass: 'bg-ok', tone: 'ok' },
  error: { iconClass: 'text-crit-fg', barClass: 'bg-crit', tone: 'crit' },
  running: { iconClass: 'text-info-fg', barClass: 'bg-info', tone: 'info' },
  pending: { iconClass: 'text-muted', barClass: 'bg-panel-3', tone: 'unknown' },
};

function StatusIcon({ status }: { status: TraceStatus }) {
  const cls = cn('size-3.5 shrink-0', STATUS_STYLE[status].iconClass);
  if (status === 'ok') return <CheckCircle2 className={cls} />;
  if (status === 'error') return <AlertCircle className={cls} />;
  if (status === 'running') return <Spinner size="xs" className={cls} />;
  return <Clock className={cls} />;
}

interface TraceSpanRowProps {
  span: TraceSpan;
  depth: number;
  totalDurationMs: number;
  expanded: Set<string>;
  selectedId: string | null;
  onToggleExpand: (id: string) => void;
  onSelect: (id: string) => void;
}

function TraceSpanRow({
  span,
  depth,
  totalDurationMs,
  expanded,
  selectedId,
  onToggleExpand,
  onSelect,
}: TraceSpanRowProps) {
  const { t } = useLocale();
  const hasChildren = Boolean(span.children && span.children.length > 0);
  const isExpanded = expanded.has(span.id);
  const isSelected = selectedId === span.id;
  const hasPayload = span.input !== undefined || span.output !== undefined || span.metadata !== undefined;

  const startPct = totalDurationMs > 0 ? Math.min(100, ((span.startOffsetMs ?? 0) / totalDurationMs) * 100) : 0;
  const widthPct =
    totalDurationMs > 0 && span.durationMs !== undefined
      ? Math.max(2, Math.min(100 - startPct, (span.durationMs / totalDurationMs) * 100))
      : 0;

  return (
    <div data-slot="trace-span" className="border-b border-border/60 last:border-b-0">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(isSelected ? '' : span.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(isSelected ? '' : span.id);
          }
        }}
        className={cn(
          'grid cursor-pointer grid-cols-[minmax(0,1.4fr)_minmax(100px,1fr)_auto] items-center gap-3 px-3 py-2 text-xs transition-colors hover:bg-panel-2/70',
          isSelected && 'bg-accent-soft/50',
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5" style={{ paddingLeft: `${depth * 16}px` }}>
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(span.id);
              }}
              aria-label={isExpanded ? t('ui.trace.collapseAll') : t('ui.trace.expandAll')}
              className="flex size-4 shrink-0 items-center justify-center rounded text-muted hover:bg-panel-3 hover:text-fg"
            >
              {isExpanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
            </button>
          ) : (
            <span className="size-4 shrink-0" />
          )}
          <StatusIcon status={span.status} />
          <span className="truncate font-medium text-fg">{span.name}</span>
          {span.kind && (
            <Badge variant="outline" size="xs" className="font-mono">
              {span.kind}
            </Badge>
          )}
        </div>

        <div className="relative h-2 overflow-hidden rounded-full bg-panel-2">
          {widthPct > 0 && (
            <div
              className={cn('absolute top-0 h-full rounded-full transition-transform', STATUS_STYLE[span.status].barClass)}
              style={{ left: `${startPct}%`, width: `${widthPct}%` }}
            />
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-2xs tabular-nums text-muted">
            {span.durationMs !== undefined ? formatDuration(span.durationMs) : '—'}
          </span>
        </div>
      </div>

      {isSelected && hasPayload && (
        <div className="border-t border-border/60 bg-bg/60 px-4 py-3 animate-fade-in">
          <Tabs defaultValue={span.input !== undefined ? 'input' : span.output !== undefined ? 'output' : 'metadata'}>
            <TabsList variant="line">
              {span.input !== undefined && <TabsTrigger value="input">{t('ui.trace.input')}</TabsTrigger>}
              {span.output !== undefined && <TabsTrigger value="output">{t('ui.trace.output')}</TabsTrigger>}
              {span.metadata !== undefined && <TabsTrigger value="metadata">{t('ui.trace.metadata')}</TabsTrigger>}
            </TabsList>
            {span.input !== undefined && (
              <TabsContent value="input" className="pt-2">
                <JsonView value={span.input} />
              </TabsContent>
            )}
            {span.output !== undefined && (
              <TabsContent value="output" className="pt-2">
                <JsonView value={span.output} />
              </TabsContent>
            )}
            {span.metadata !== undefined && (
              <TabsContent value="metadata" className="pt-2">
                <JsonView value={span.metadata} />
              </TabsContent>
            )}
          </Tabs>
        </div>
      )}

      {hasChildren && isExpanded && (
        <div>
          {span.children!.map((child) => (
            <TraceSpanRow
              key={child.id}
              span={child}
              depth={depth + 1}
              totalDurationMs={totalDurationMs}
              expanded={expanded}
              selectedId={selectedId}
              onToggleExpand={onToggleExpand}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Hiển thị chuỗi thực thi phân cấp (AI Agent Tool/Reasoning Trace hoặc Distributed Request Trace)
 * kèm waterfall thanh thời lượng và inspector Input/Output/Metadata.
 */
export function Trace({ title, spans, totalDurationMs, defaultExpandedIds, className }: TraceProps) {
  const { t } = useLocale();
  const allIds = useMemo(() => collectIds(spans), [spans]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(defaultExpandedIds ?? allIds));
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const computedTotal = useMemo(() => totalDurationMs ?? computeTotalDuration(spans), [totalDurationMs, spans]);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allExpanded = allIds.length > 0 && expanded.size >= allIds.length;

  return (
    <div data-slot="trace" className={cn('overflow-hidden rounded-bento border border-border bg-panel shadow-sm', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <GitCommitHorizontal className="size-4 text-primary" />
          <span className="text-sm font-semibold text-fg">{title ?? t('ui.trace.title')}</span>
          <Badge variant="soft" size="xs" className="font-mono tabular-nums">
            {t('ui.trace.spans', { count: allIds.length })}
          </Badge>
          {computedTotal > 0 && (
            <Badge variant="outline" size="xs" className="font-mono tabular-nums">
              {formatDuration(computedTotal)}
            </Badge>
          )}
        </div>

        {allIds.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setExpanded(allExpanded ? new Set() : new Set(allIds))}
          >
            {allExpanded ? t('ui.trace.collapseAll') : t('ui.trace.expandAll')}
          </Button>
        )}
      </div>

      {spans.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-muted">{t('ui.trace.noSpans')}</div>
      ) : (
        <div>
          {spans.map((span) => (
            <TraceSpanRow
              key={span.id}
              span={span}
              depth={0}
              totalDurationMs={computedTotal}
              expanded={expanded}
              selectedId={selectedId}
              onToggleExpand={toggleExpand}
              onSelect={(id) => setSelectedId(id || null)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
