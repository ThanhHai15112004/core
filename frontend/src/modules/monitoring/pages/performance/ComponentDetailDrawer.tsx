import React from 'react';
import { AlertTriangle, ArrowUpRight, Flame } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { TONE_CLASS, toneOf } from '@core/theme';
import {
  Badge,
  Button,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { DetailSection, DetailSheet, PanelState, RelativeTime } from '@core/ui/blocks';
import { PERFORMANCE_KEYS, performanceApi } from '../../services/performance.api';
import type { ComponentId } from '../../types/performance.types';
import { computeDeltaPercent, formatUnitValue } from './performance-format';

interface ComponentDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  componentId: ComponentId | null;
  range: string;
  onNavigate: (target: string) => void;
}

export const ComponentDetailDrawer: React.FC<ComponentDetailDrawerProps> = ({
  open,
  onOpenChange,
  componentId,
  range,
  onNavigate,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    PERFORMANCE_KEYS.componentDetail(componentId ?? '', range),
    () => performanceApi.getComponentDetail(componentId!, range),
    { enabled: open && Boolean(componentId), tier: 'live' },
  );

  const detail = detailQuery.data;
  const statusTone = detail ? toneOf(detail.status) : 'unknown';

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={
        componentId
          ? t(`mon.performance.components.names.${componentId}`)
          : t('mon.performance.components.title')
      }
      subtitle={t('mon.performance.drawer.subtitle', { range })}
      status={
        detail
          ? { tone: statusTone, label: t(`mon.performance.status.${detail.status}`) }
          : undefined
      }
      actions={
        detail && (
          <Button
            size="xs"
            variant="default"
            onClick={() => {
              onOpenChange(false);
              onNavigate(detail.target);
            }}
          >
            <span>{t('mon.performance.drawer.openTarget', { target: detail.target })}</span>
            <ArrowUpRight className="size-3.5" />
          </Button>
        )
      }
    >
      {detailQuery.isPending && !detail ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.error && !detail ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detail ? (
        <div className="flex flex-col gap-5">
          {detail.note && (
            <div className="flex items-start gap-2 rounded-xl border border-border border-l-[3px] border-l-info bg-panel-2 p-3 text-xs text-fg-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-info-fg" />
              <span>{detail.note}</span>
            </div>
          )}

          {/* Metrics vs Baseline */}
          <DetailSection
            title={t('mon.performance.drawer.metricsTitle')}
            hint={t('mon.performance.drawer.metricsHint')}
          >
            <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
              <Table className="w-full text-left text-xs">
                <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                  <TableRow>
                    <TableHead className="px-3.5 py-2 font-semibold">
                      {t('mon.performance.drawer.colMetric')}
                    </TableHead>
                    <TableHead className="px-3.5 py-2 text-right font-semibold">
                      {t('mon.performance.drawer.colCurrent')}
                    </TableHead>
                    <TableHead className="px-3.5 py-2 text-right font-semibold">
                      {t('mon.performance.drawer.colBaseline')}
                    </TableHead>
                    <TableHead className="px-3.5 py-2 text-right font-semibold">
                      {t('mon.performance.drawer.colDelta')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/60">
                  {detail.metrics.map((m) => {
                    const delta = computeDeltaPercent(m.value, m.baseline);
                    const deltaTone =
                      delta === null || delta === 0
                        ? 'unknown'
                        : m.key === 'requestsPerSec' || m.key === 'queriesPerSec' || m.key === 'opsPerSec' || m.key === 'hitRate' || m.key === 'jobsPerMin' || m.key === 'publishedPerMin'
                          ? delta > 0
                            ? 'ok'
                            : 'warn'
                          : delta > 15
                            ? 'crit'
                            : delta > 0
                              ? 'warn'
                              : 'ok';

                    return (
                      <TableRow key={m.key} className="hover:bg-panel/70">
                        <TableCell className="px-3.5 py-2.5 font-medium text-fg">{m.label}</TableCell>
                        <TableCell className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-fg">
                          {formatUnitValue(m.value, m.unit, f)}
                        </TableCell>
                        <TableCell className="px-3.5 py-2.5 text-right font-mono tabular-nums text-muted">
                          {formatUnitValue(m.baseline, m.unit, f)}
                        </TableCell>
                        <TableCell className="px-3.5 py-2.5 text-right">
                          {delta === null ? (
                            <span className="font-mono text-2xs text-faint">—</span>
                          ) : (
                            <Badge tone={deltaTone} size="xs" className="font-mono tabular-nums">
                              {`${delta > 0 ? '+' : ''}${delta}%`}
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </DetailSection>

          {/* Component Bottlenecks */}
          {detail.bottlenecks.length > 0 && (
            <DetailSection title={t('mon.performance.drawer.bottlenecksTitle')}>
              <div className="flex flex-col gap-2.5">
                {detail.bottlenecks.map((b) => {
                  const isCrit = b.severity === 'critical';
                  const bTone = isCrit ? 'crit' : 'warn';
                  return (
                    <div
                      key={b.id}
                      className={cn(
                        'rounded-xl border border-border border-l-[3px] bg-panel-2 p-3 text-xs',
                        isCrit ? 'border-l-crit' : 'border-l-warn',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Flame className={cn('size-3.5', TONE_CLASS[bTone].fg)} />
                          <span className={cn('font-semibold', TONE_CLASS[bTone].fg)}>
                            {b.title}
                          </span>
                        </div>
                        {b.since && <RelativeTime value={b.since} className="text-2xs text-faint" />}
                      </div>
                      <p className="mt-1 text-fg-2">{b.message}</p>
                      <div className="mt-2 flex flex-wrap gap-3 font-mono text-2xs tabular-nums text-muted">
                        <span>
                          {`${t('mon.performance.bottlenecks.current')}: ${formatUnitValue(b.value, b.unit, f)}`}
                        </span>
                        <span>
                          {`${t('mon.performance.bottlenecks.threshold')}: ${formatUnitValue(b.threshold, b.unit, f)}`}
                        </span>
                        <span>
                          {`${t('mon.performance.bottlenecks.baseline')}: ${formatUnitValue(b.baseline, b.unit, f)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </DetailSection>
          )}

          {/* Top Slow Endpoints (for API component) */}
          {componentId === 'api' && (
            <DetailSection title={t('mon.performance.drawer.endpointsTitle')}>
              {detail.endpoints.length === 0 ? (
                <PanelState
                  status="empty"
                  compact
                  message={t('mon.performance.drawer.endpointsEmpty')}
                />
              ) : (
                <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
                  <Table className="w-full text-left text-xs">
                    <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                      <TableRow>
                        <TableHead className="px-3 py-2 font-semibold">
                          {t('mon.performance.drawer.colMethod')}
                        </TableHead>
                        <TableHead className="px-3 py-2 font-semibold">
                          {t('mon.performance.drawer.colRoute')}
                        </TableHead>
                        <TableHead className="px-3 py-2 text-right font-semibold">
                          {t('mon.performance.drawer.colRequests')}
                        </TableHead>
                        <TableHead className="px-3 py-2 text-right font-semibold">
                          {t('mon.performance.drawer.colP95')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-border/60">
                      {detail.endpoints.map((ep) => (
                        <TableRow
                          key={ep.routeId}
                          onClick={() => {
                            onOpenChange(false);
                            onNavigate('traffic');
                          }}
                          className="cursor-pointer transition-colors hover:bg-panel"
                        >
                          <TableCell className="px-3 py-2">
                            <Badge tone="info" size="xs" className="font-mono font-semibold">
                              {ep.method}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-[260px] truncate px-3 py-2 font-mono text-fg" title={ep.route}>
                            {ep.route}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right font-mono tabular-nums text-fg-2">
                            {f.compact(ep.requests)}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-warn-fg">
                            {f.duration(ep.p95Ms)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </DetailSection>
          )}
        </div>
      ) : null}
    </DetailSheet>
  );
};
