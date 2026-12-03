import React, { useMemo } from 'react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge } from '@core/ui/primitives';
import {
  ComparisonTable,
  DataTable,
  KeyValueGrid,
  Panel,
  PanelGrid,
  QueryView,
  RelativeTime,
  StatusDot,
  UsageBar,
  type ColumnDef,
  type ComparisonRow,
} from '@core/ui/blocks';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type { LevelStateDto, LogsConfigDto } from '../../types/logs-ops.types';

interface LogsPipelineConfigTabProps {
  config: LogsConfigDto | undefined;
}

export const LogsPipelineConfigTab: React.FC<LogsPipelineConfigTabProps> = ({
  config: prefetchedConfig,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const reportQuery = useLiveQuery(LOGS_OPS_KEYS.report, logsOpsApi.getReport);
  const configQuery = useLiveQuery(LOGS_OPS_KEYS.config, logsOpsApi.getConfig);

  const cfg = configQuery.data ?? prefetchedConfig;

  const comparisonRows = useMemo<ComparisonRow[]>(() => {
    const rep = reportQuery.data;
    if (!rep) return [];
    const { current, previous } = rep;
    return [
      {
        id: 'logs',
        label: t('mon.logs.configTab.reportMetrics.logs'),
        current: current.logs,
        previous: previous.logs,
        format: (v) => f.number(v),
        higherIsWorse: null,
      },
      {
        id: 'errors',
        label: t('mon.logs.configTab.reportMetrics.errors'),
        current: current.errors,
        previous: previous.errors,
        format: (v) => f.number(v),
        higherIsWorse: true,
      },
      {
        id: 'warnings',
        label: t('mon.logs.configTab.reportMetrics.warnings'),
        current: current.warnings,
        previous: previous.warnings,
        format: (v) => f.number(v),
        higherIsWorse: true,
      },
      {
        id: 'fatal',
        label: t('mon.logs.configTab.reportMetrics.fatal'),
        current: current.fatal,
        previous: previous.fatal,
        format: (v) => f.number(v),
        higherIsWorse: true,
      },
      {
        id: 'uniqueErrors',
        label: t('mon.logs.configTab.reportMetrics.uniqueErrors'),
        current: current.uniqueErrors,
        previous: previous.uniqueErrors,
        format: (v) => f.number(v),
        higherIsWorse: true,
      },
      {
        id: 'peakPerMin',
        label: t('mon.logs.configTab.reportMetrics.peakPerMin'),
        current: current.peakPerMin,
        previous: previous.peakPerMin,
        format: (v) => f.number(v),
        higherIsWorse: null,
      },
    ];
  }, [f, reportQuery.data, t]);

  const runtimeColumns = useMemo<ColumnDef<LevelStateDto>[]>(
    () => [
      {
        accessorKey: 'runtime',
        header: t('mon.logs.configTab.runtimeCols.runtime'),
        meta: { mono: true },
      },
      {
        accessorKey: 'running',
        header: t('mon.logs.configTab.runtimeCols.status'),
        cell: ({ row }) => (
          <Badge tone={row.original.running ? 'ok' : 'crit'} size="xs">
            <StatusDot tone={row.original.running ? 'ok' : 'crit'} size="xs" />
            <span>
              {row.original.running
                ? t('mon.logs.override.runtimeRunning')
                : t('mon.logs.override.runtimeStopped')}
            </span>
          </Badge>
        ),
      },
      {
        id: 'instances',
        header: t('mon.logs.configTab.runtimeCols.instances'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.number(row.original.instances.length),
      },
      {
        id: 'level',
        header: t('mon.logs.configTab.runtimeCols.level'),
        meta: { mono: true },
        cell: ({ row }) =>
          row.original.override?.level ??
          row.original.instances[0]?.level ??
          row.original.instances[0]?.baseLevel ??
          NO_VALUE,
      },
      {
        id: 'writtenDropped',
        header: t('mon.logs.configTab.runtimeCols.writtenDropped'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const written = row.original.instances.reduce((s, i) => s + i.written, 0);
          const dropped = row.original.instances.reduce((s, i) => s + i.dropped, 0);
          return `${f.compact(written)} / ${f.compact(dropped)}`;
        },
      },
      {
        id: 'override',
        header: t('mon.logs.configTab.runtimeCols.override'),
        cell: ({ row }) => {
          const ov = row.original.override;
          if (!ov) return <span className="text-faint">{NO_VALUE}</span>;
          return (
            <Badge tone="warn" size="xs">
              <span className="font-mono">
                {ov.previous} → {ov.level}
              </span>
            </Badge>
          );
        },
      },
    ],
    [f, t],
  );

  return (
    <div className="flex flex-col gap-4">
      <PanelGrid layout={2} className="mb-0">
        <Panel title={t('mon.logs.configTab.reportTitle')}>
          <QueryView query={reportQuery} skeleton="rows">
            {() => (
              <ComparisonTable
                rows={comparisonRows}
                labels={{
                  current: t('mon.logs.configTab.todayLabel'),
                  previous: t('mon.logs.configTab.yesterdayLabel'),
                }}
              />
            )}
          </QueryView>
        </Panel>

        <Panel title={t('mon.logs.configTab.coverageTitle')}>
          {cfg ? (
            <div className="flex flex-col gap-3">
              {cfg.buffers.map((b) => {
                const pct =
                  b.capacity > 0 ? Math.min(100, Math.round((b.entries / b.capacity) * 100)) : 0;
                return (
                  <div key={b.runtime} className="flex flex-col gap-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-fg">{b.runtime}</span>
                      <span className="font-mono text-muted">
                        {t('mon.logs.configTab.coverageEntries', {
                          entries: f.number(b.entries),
                          capacity: f.number(b.capacity),
                        })}
                      </span>
                    </div>
                    <UsageBar percent={pct} />
                    {b.oldestAt && (
                      <div className="flex justify-end text-2xs text-faint">
                        <RelativeTime value={b.oldestAt} />
                      </div>
                    )}
                  </div>
                );
              })}

              {cfg.retention.length > 0 && (
                <div className="border-t border-border pt-2.5">
                  <KeyValueGrid
                    columns={3}
                    items={cfg.retention.map((r) => ({
                      label: r.key,
                      value: typeof r.value === 'number' ? f.number(r.value) : String(r.value),
                      mono: true,
                    }))}
                  />
                </div>
              )}
            </div>
          ) : null}
        </Panel>
      </PanelGrid>

      {cfg && (
        <>
          <Panel title={t('mon.logs.configTab.runtimesTitle')}>
            <DataTable
              data={cfg.runtimes}
              columns={runtimeColumns}
              getRowId={(r) => r.runtime}
            />
          </Panel>

          <Panel title={t('mon.logs.configTab.envSectionTitle')}>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.logs.configTab.fields.serviceName'),
                  value: cfg.serviceName,
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.consoleFormat'),
                  value: cfg.backend.consoleFormat,
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.bufferSize'),
                  value: f.number(cfg.backend.bufferSize),
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.slowRequestMs'),
                  value: f.duration(cfg.slowRequestMs),
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.redactionKeys'),
                  value: cfg.redaction.keys.join(', ') || NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.requestBody'),
                  value: cfg.requestBody.enabled
                    ? `${t('mon.logs.configTab.enabled')} (${f.bytes(cfg.requestBody.maxBytes)})`
                    : t('mon.logs.configTab.disabled'),
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.sinkDriver'),
                  value: cfg.sink.enabled
                    ? `${cfg.sink.driver} (${cfg.sink.endpoint ?? NO_VALUE})`
                    : t('mon.logs.configTab.disabled'),
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.sinkStats'),
                  value: `${f.number(cfg.sink.sent)} / ${f.number(cfg.sink.dropped)}`,
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.tracingStatus'),
                  value: cfg.tracing?.enabled
                    ? `${cfg.tracing.exporter} (${cfg.tracing.bufferedSpans}/${cfg.tracing.consoleBufferMax})`
                    : t('mon.logs.configTab.disabled'),
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.tracingSampling'),
                  value: cfg.tracing
                    ? `${cfg.tracing.sampler} (${cfg.tracing.samplingRatio})`
                    : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.logs.configTab.fields.permissions'),
                  value: `level=${String(cfg.permissions.levelChange)} · permanent=${String(
                    cfg.permissions.levelPermanent,
                  )} · export=${String(cfg.permissions.export)} (${cfg.permissions.exportMax}) · details=${String(
                    cfg.permissions.details,
                  )} · audit=${String(cfg.permissions.audit)}`,
                  mono: true,
                },
              ]}
            />
          </Panel>
        </>
      )}
    </div>
  );
};
