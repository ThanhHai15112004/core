import React from 'react';
import { ArrowUpRight, Filter, RotateCw, Zap } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  DetailSection,
  DetailSheet,
  PanelState,
  RelativeTime,
} from '@core/ui/blocks';
import { TimeSeriesChart, type TimeSeries } from '@core/ui/charts';
import { useMonitoring } from '../../context/monitoring-context';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type { LogsRange } from '../../types/logs-ops.types';
import { dependencyToPageId, formatLogClockMs, toUiLogLevel } from './logs-format';
import { LevelBadge } from '@core/ui/blocks';

interface ErrorGroupDetailDrawerProps {
  fingerprint: string | null;
  range: LogsRange;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFilterInStream: (fingerprint: string) => void;
}

export const ErrorGroupDetailDrawer: React.FC<ErrorGroupDetailDrawerProps> = ({
  fingerprint,
  range,
  open,
  onOpenChange,
  onFilterInStream,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const detailQuery = useLiveQuery(
    LOGS_OPS_KEYS.errorGroup(fingerprint ?? '', range),
    () => logsOpsApi.getErrorGroup(fingerprint!, range),
    { enabled: Boolean(open && fingerprint) },
  );

  const d = detailQuery.data;

  const series: TimeSeries[] = d
    ? [
        {
          id: 'occurrences',
          label: t('mon.logs.errors.drawer.chartTitle'),
          color: d.spiking ? 'crit' : 'warn',
          area: true,
          points: d.series.map((p) => ({ t: Date.parse(p.t), v: p.count })),
        },
      ]
    : [];

  const depPageId = d ? dependencyToPageId(d.dependency) : null;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={d?.errorType ?? t('mon.logs.errors.drawer.title')}
      subtitle={
        fingerprint ? t('mon.logs.errors.drawer.subtitle', { fp: fingerprint }) : undefined
      }
      status={
        d
          ? {
              tone: d.spiking ? 'crit' : d.isNew ? 'info' : 'warn',
              label: d.spiking
                ? t('mon.logs.errors.badgeSpiking')
                : d.isNew
                  ? t('mon.logs.errors.badgeNew')
                  : `${f.number(d.count)} / ${f.number(d.total)}`,
            }
          : undefined
      }
      actions={
        d ? (
          <>
            <Button
              size="xs"
              variant="primary"
              onClick={() => {
                onOpenChange(false);
                onFilterInStream(d.fingerprint);
              }}
            >
              <Filter className="size-3.5" />
              <span>{t('mon.logs.errors.viewInStreamBtn')}</span>
            </Button>
            {depPageId && d.dependency && (
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  onOpenChange(false);
                  navigate(depPageId);
                }}
              >
                <span>{t(`mon.logs.expand.dependencyBtn.${d.dependency}`)}</span>
                <ArrowUpRight className="size-3.5" />
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      {detailQuery.isPending && !d ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.isError && !d ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : d ? (
        <div className="flex flex-col gap-5">
          <div className="rounded-lg border border-border bg-panel-2/60 p-3 font-mono text-xs text-fg">
            {d.template}
          </div>

          {d.nearestStart && (
            <div className="flex items-start gap-2 rounded-lg border border-warn-border bg-warn-bg px-3.5 py-2.5 text-xs text-warn-fg">
              <RotateCw className="mt-0.5 size-4 shrink-0" />
              <span>
                {t('mon.logs.errors.drawer.nearestStartAlert', {
                  runtime: d.nearestStart.runtime,
                  minutes: d.nearestStart.minutesBefore,
                })}
              </span>
            </div>
          )}

          <DetailSection
            title={t('mon.logs.errors.drawer.chartTitle')}
            actions={
              d.baselinePerMin !== null ? (
                <Badge size="xs">
                  <Zap className="size-3" />
                  <span className="font-mono">
                    {t('mon.logs.errors.drawer.baselineRate', {
                      rate: f.number(d.baselinePerMin),
                    })}
                  </span>
                </Badge>
              ) : undefined
            }
          >
            <TimeSeriesChart
              series={series}
              kind="bar"
              height={140}
              format={(v) => f.number(v)}
              ariaLabel={t('mon.logs.errors.drawer.chartTitle')}
            />
          </DetailSection>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <DetailSection title={t('mon.logs.errors.drawer.affectedRuntimes')}>
              <div className="flex flex-col gap-1 text-xs">
                {d.affected.runtimes.length === 0 ? (
                  <span className="text-faint">{NO_VALUE}</span>
                ) : (
                  d.affected.runtimes.map((item) => (
                    <div key={item.name} className="flex justify-between font-mono">
                      <span className="text-fg-2">{item.name}</span>
                      <span className="text-muted">{f.number(item.count)}</span>
                    </div>
                  ))
                )}
              </div>
            </DetailSection>

            <DetailSection title={t('mon.logs.errors.drawer.affectedRoutes')}>
              <div className="flex flex-col gap-1 text-xs">
                {d.affected.routes.length === 0 ? (
                  <span className="text-faint">{NO_VALUE}</span>
                ) : (
                  d.affected.routes.slice(0, 6).map((item) => (
                    <div key={item.name} className="flex justify-between gap-2 font-mono">
                      <span className="truncate text-fg-2">{item.name}</span>
                      <span className="shrink-0 text-muted">{f.number(item.count)}</span>
                    </div>
                  ))
                )}
              </div>
            </DetailSection>

            <DetailSection title={t('mon.logs.errors.drawer.affectedJobTypes')}>
              <div className="flex flex-col gap-1 text-xs">
                {d.affected.jobTypes.length === 0 ? (
                  <span className="text-faint">{NO_VALUE}</span>
                ) : (
                  d.affected.jobTypes.slice(0, 6).map((item) => (
                    <div key={item.name} className="flex justify-between gap-2 font-mono">
                      <span className="truncate text-fg-2">{item.name}</span>
                      <span className="shrink-0 text-muted">{f.number(item.count)}</span>
                    </div>
                  ))
                )}
              </div>
            </DetailSection>
          </div>

          <DetailSection
            title={t('mon.logs.errors.drawer.samplesTitle', { count: d.samples.length })}
          >
            <div className="flex flex-col divide-y divide-border rounded-lg border border-border bg-panel-2/40">
              {d.samples.map((s) => (
                <div key={s.id} className="flex flex-col gap-1 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-2xs text-muted">
                        {formatLogClockMs(s.at)}
                      </span>
                      <LevelBadge level={toUiLogLevel(s.level)} />
                      {s.runtime && (
                        <Badge size="xs">
                          <span className="font-mono">{s.runtime}</span>
                        </Badge>
                      )}
                      {s.module && (
                        <span className="font-mono text-2xs text-info-fg">{s.module}</span>
                      )}
                    </div>
                    <RelativeTime value={s.at} className="text-2xs text-faint" />
                  </div>
                  <div className="break-words font-mono text-fg-2">{s.message}</div>
                </div>
              ))}
            </div>
          </DetailSection>
        </div>
      ) : null}
    </DetailSheet>
  );
};
