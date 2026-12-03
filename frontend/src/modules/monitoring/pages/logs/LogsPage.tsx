import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  FileText,
  Pause,
  Play,
  RotateCcw,
  Settings2,
} from 'lucide-react';
import { useAppMutation, useLiveQuery, useTimeRange } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { useSearchParams } from '@core/router';
import { Badge, Button } from '@core/ui/primitives';
import {
  PageTabs,
  PanelState,
  StatusBanner,
  StatusDot,
  type PageTab,
} from '@core/ui/blocks';
import { LOGS_RANGES } from '../../constants/navigation';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type { LogsRange } from '../../types/logs-ops.types';
import { ErrorGroupDetailDrawer } from './ErrorGroupDetailDrawer';
import { LogExportMenu } from './LogExportMenu';
import { LogLevelOverridePopover } from './LogLevelOverridePopover';
import { LogsErrorGroupsTab } from './LogsErrorGroupsTab';
import { LogsPipelineConfigTab } from './LogsPipelineConfigTab';
import { LogsStreamTab } from './LogsStreamTab';
import {
  EMPTY_LOGS_FILTERS,
  logsOverviewStatusTone,
  parseLogsUrlFilters,
  remainingMinutesUntil,
  toLogSearchParams,
  type LogsStreamFilters,
} from './logs-format';

type LogsTabId = 'stream' | 'errors' | 'config';

export const LogsPage: React.FC = () => {
  const { t } = useLocale();
  const range = useTimeRange(LOGS_RANGES) as LogsRange;
  const [search] = useSearchParams();
  const searchString = search.toString();

  const [activeTab, setActiveTab] = useState<LogsTabId>('stream');
  const [liveTail, setLiveTail] = useState(false);
  const [selectedFingerprint, setSelectedFingerprint] = useState<string | null>(null);
  const [filters, setFilters] = useState<LogsStreamFilters>(() => ({
    ...EMPTY_LOGS_FILTERS,
    ...parseLogsUrlFilters(search),
  }));

  useEffect(() => {
    if (!searchString) return;
    const parsed = parseLogsUrlFilters(new URLSearchParams(searchString));
    if (Object.keys(parsed).length > 0) {
      setFilters({ ...EMPTY_LOGS_FILTERS, ...parsed });
      setActiveTab('stream');
    }
  }, [searchString]);

  const overviewQuery = useLiveQuery(LOGS_OPS_KEYS.overview(range), () =>
    logsOpsApi.getOverview(range),
  );
  const configQuery = useLiveQuery(LOGS_OPS_KEYS.config, logsOpsApi.getConfig, {
    tier: 'slow',
  });

  const revertMut = useAppMutation({
    mutationFn: (runtime: string) => logsOpsApi.revertLevel(runtime),
    invalidate: [LOGS_OPS_KEYS.all],
    success: (_res, runtime) => t('mon.logs.override.revertSuccess', { runtime }),
    error: t('mon.logs.override.revertError'),
  });

  const handleFilterFingerprintInStream = useCallback((fp: string) => {
    setFilters({ ...EMPTY_LOGS_FILTERS, fingerprint: fp });
    setActiveTab('stream');
  }, []);

  const overview = overviewQuery.data;
  const cfg = configQuery.data;
  const uniqueErrors = overview?.kpis.uniqueErrors ?? 0;
  const showStatusAlert =
    overview && (overview.status === 'degraded' || overview.status === 'unavailable');

  const tabs = useMemo<PageTab<LogsTabId>[]>(
    () => [
      {
        id: 'stream',
        label: t('mon.logs.tabs.stream'),
        icon: FileText,
      },
      {
        id: 'errors',
        label: t('mon.logs.tabs.errors'),
        icon: AlertOctagon,
        count: uniqueErrors > 0 ? uniqueErrors : undefined,
        countTone: 'crit',
      },
      {
        id: 'config',
        label: t('mon.logs.tabs.config'),
        icon: Settings2,
      },
    ],
    [t, uniqueErrors],
  );

  const exportParams = useMemo(
    () => toLogSearchParams({ ...filters, window: filters.window || range }, 100),
    [filters, range],
  );
  const activeOverrides = useMemo(
    () => (cfg?.runtimes ?? []).filter((r) => Boolean(r.override)),
    [cfg?.runtimes],
  );

  const runtimeOptions = useMemo(() => {
    const set = new Set<string>(['api', 'worker', 'scheduler']);
    for (const r of cfg?.runtimes ?? []) set.add(r.runtime);
    return [...set];
  }, [cfg?.runtimes]);

  if (overviewQuery.isError && !overview) {
    return (
      <PanelState
        status="error"
        error={overviewQuery.error}
        onRetry={() => void overviewQuery.refetch()}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3">
      {/* 1 thanh điều khiển duy nhất: Tabs trái + Live Tail / Tools phải */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PageTabs
            tabs={tabs}
            value={activeTab}
            onChange={setActiveTab}
            className="mb-0"
          />
          {showStatusAlert && overview && (
            <Badge tone={logsOverviewStatusTone(overview.status)} size="xs">
              <StatusDot tone={logsOverviewStatusTone(overview.status)} size="xs" />
              <span>{t(`mon.logs.status.${overview.status}`)}</span>
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={liveTail ? 'primary' : 'secondary'}
            onClick={() => setLiveTail((v) => !v)}
          >
            {liveTail ? (
              <StatusDot tone="ok" pulse size="xs" />
            ) : (
              <Play className="size-3.5" />
            )}
            <span>
              {liveTail ? t('mon.logs.toolbar.liveTailOn') : t('mon.logs.toolbar.liveTailOff')}
            </span>
            {liveTail && <Pause className="size-3 opacity-80" />}
          </Button>

          <LogLevelOverridePopover config={cfg} />

          <LogExportMenu
            searchParams={exportParams}
            exportEnabled={cfg?.permissions.export ?? false}
            exportMax={cfg?.permissions.exportMax ?? 10000}
          />
        </div>
      </div>

      {overview?.status === 'unavailable' && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.logs.stream.unavailableTitle')}
          description={t('mon.logs.stream.unavailableDesc')}
        />
      )}

      {/* Banner cảnh báo chỉ hiện khi có runtime đang bật Debug/Verbose Override */}
      {activeOverrides.map((item) => {
        const ov = item.override!;
        const mins = remainingMinutesUntil(ov.until);
        return (
          <StatusBanner
            key={item.runtime}
            tone="warn"
            className="mb-0"
            title={t('mon.logs.override.bannerTitle', {
              runtime: item.runtime,
              level: ov.level,
            })}
            description={
              <span className="inline-flex flex-wrap items-center gap-2">
                <span>
                  {mins === null
                    ? t('mon.logs.override.bannerPermanent')
                    : t('mon.logs.override.bannerCountdown', {
                        previous: ov.previous,
                        min: mins,
                      })}
                </span>
                {ov.modules.length > 0 && (
                  <Badge size="xs">
                    <span className="font-mono">
                      {t('mon.logs.override.bannerModules', {
                        modules: ov.modules.join(', '),
                      })}
                    </span>
                  </Badge>
                )}
              </span>
            }
            actions={
              <Button
                size="xs"
                variant="secondary"
                disabled={revertMut.isPending}
                onClick={() => revertMut.mutate(item.runtime)}
              >
                <RotateCcw className="size-3.5" />
                <span>{t('mon.logs.override.revertBtn')}</span>
              </Button>
            }
          />
        );
      })}

      {activeTab === 'stream' && (
        <LogsStreamTab
          range={range}
          overview={overview}
          overviewLoading={overviewQuery.isPending && !overview}
          filters={filters}
          onFiltersChange={setFilters}
          onClearFilters={() => setFilters(EMPTY_LOGS_FILTERS)}
          liveTail={liveTail}
          runtimes={runtimeOptions}
          modules={cfg?.modules ?? []}
          onInspectErrorGroup={setSelectedFingerprint}
          onOpenErrorsTab={() => setActiveTab('errors')}
        />
      )}

      {activeTab === 'errors' && (
        <LogsErrorGroupsTab
          range={range}
          selectedFingerprint={selectedFingerprint}
          onSelectFingerprint={setSelectedFingerprint}
          onFilterInStream={handleFilterFingerprintInStream}
        />
      )}

      {activeTab === 'config' && <LogsPipelineConfigTab config={cfg} />}

      <ErrorGroupDetailDrawer
        fingerprint={selectedFingerprint}
        range={range}
        open={Boolean(selectedFingerprint)}
        onOpenChange={(o) => {
          if (!o) setSelectedFingerprint(null);
        }}
        onFilterInStream={handleFilterFingerprintInStream}
      />
    </div>
  );
};
