import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  FolderTree,
  HardDrive,
  Settings2,
  UploadCloud,
} from 'lucide-react';
import { toast } from 'sonner';
import { OVERVIEW_RANGES } from '../../constants/navigation';
import { useAppMutation, useLiveQuery, useTimeRange } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { toneOf } from '@core/theme';
import { Badge, Button, Hint } from '@core/ui/primitives';
import { PageTabs, PanelState, StatusDot, type PageTab } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { STORAGE_OPS_KEYS, storageOpsApi } from '../../services/storage-ops.api';
import { ObjectDetailDrawer } from './ObjectDetailDrawer';
import { StorageConfigDrawer } from './StorageConfigDrawer';
import { StorageErrorsTab } from './StorageErrorsTab';
import { StorageExplorerTab } from './StorageExplorerTab';
import { StorageOverviewTab, type StorageTabId } from './StorageOverviewTab';
import { StorageUploadsTab } from './StorageUploadsTab';

export const StoragePage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();
  const range = useTimeRange(OVERVIEW_RANGES);

  const [tab, setTab] = useState<StorageTabId>('overview');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(false);

  const overviewQuery = useLiveQuery(
    STORAGE_OPS_KEYS.overview(range),
    () => storageOpsApi.getOverview(range),
    { tier: 'live' },
  );

  const testMut = useAppMutation({
    mutationFn: storageOpsApi.testConnection,
    invalidate: [STORAGE_OPS_KEYS.overview(range)],
    success: false,
    error: t('mon.storage.common.testFail', { step: 'connect' }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(t('mon.storage.common.testOk', { ms: f.duration(res.totalMs) }));
      } else {
        toast.error(
          t('mon.storage.common.testFail', { step: res.failedStep ?? 'connect' }),
        );
      }
    },
  });

  const handleOpenLogs = useCallback(
    (correlationId?: string | null) => {
      navigate('logs', correlationId ? { q: correlationId } : undefined);
    },
    [navigate],
  );

  const overview = overviewQuery.data;
  const healthStatus = overview?.health.status ?? 'unknown';
  const healthTone = toneOf(healthStatus);
  const staleUploads = overview?.uploads.stale ?? 0;
  const failedOps = overview?.kpis.failedOps ?? 0;

  const tabs: PageTab<StorageTabId>[] = useMemo(
    () => [
      {
        id: 'overview',
        label: t('mon.storage.tabs.overview'),
        icon: HardDrive,
      },
      {
        id: 'explorer',
        label: t('mon.storage.tabs.explorer'),
        icon: FolderTree,
        count: overview?.kpis.containers,
        countTone: 'neutral',
      },
      {
        id: 'uploads',
        label: t('mon.storage.tabs.uploads'),
        icon: UploadCloud,
        count: staleUploads || null,
        countTone: staleUploads > 0 ? 'warn' : 'neutral',
      },
      {
        id: 'errors',
        label: t('mon.storage.tabs.errors'),
        icon: AlertTriangle,
        count: failedOps || null,
        countTone: failedOps > 0 ? 'crit' : 'neutral',
      },
    ],
    [t, overview?.kpis.containers, staleUploads, failedOps],
  );

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* 1. Header Strip */}
      <div className="mb-4 flex min-h-[54px] flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-panel px-4 py-3 shadow-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Badge tone={healthTone} size="sm">
            <StatusDot tone={healthTone} size="xs" />
            <span>{t(`mon.storage.status.${healthStatus}`)}</span>
          </Badge>

          {overview && (
            <>
              <Badge tone="info" size="xs" className="font-mono uppercase">
                {overview.provider.product}
              </Badge>
              <span className="max-w-[260px] truncate font-mono text-xs font-medium text-fg-2">
                {overview.provider.location}
              </span>
            </>
          )}

          {overview?.health.pingMs !== null && overview?.health.pingMs !== undefined && (
            <Badge tone="unknown" size="xs" className="font-mono tabular-nums">
              {f.duration(overview.health.pingMs)}
            </Badge>
          )}

          {overview?.usageTruncated && (
            <Hint content={t('mon.storage.common.truncatedHint')}>
              <Badge tone="warn" size="xs">
                {t('mon.storage.common.truncatedBadge')}
              </Badge>
            </Hint>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            size="xs"
            variant="secondary"
            disabled={testMut.isPending}
            onClick={() => testMut.mutate()}
          >
            <Activity className="size-3.5" />
            <span>
              {t(testMut.isPending ? 'mon.storage.common.testing' : 'mon.storage.common.testBtn')}
            </span>
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setConfigOpen(true)}>
            <Settings2 className="size-3.5" />
            <span>{t('mon.storage.common.configBtn')}</span>
          </Button>
        </div>
      </div>

      {/* 2. 4 Flat Tabs */}
      <PageTabs tabs={tabs} value={tab} onChange={setTab} />

      {/* 3. Tab Views */}
      {overviewQuery.error && !overview && tab === 'overview' ? (
        <div className="rounded-xl border border-border bg-panel p-4">
          <PanelState
            status="error"
            error={overviewQuery.error}
            onRetry={() => void overviewQuery.refetch()}
          />
        </div>
      ) : (
        <>
          {tab === 'overview' && (
            <StorageOverviewTab
              overview={overview}
              loading={overviewQuery.isPending && !overview}
              onSelectTab={setTab}
              onSelectObject={setSelectedKey}
            />
          )}

          {tab === 'explorer' && (
            <StorageExplorerTab
              range={range}
              active={tab === 'explorer'}
              driver={overview?.provider.product}
              onSelectObject={setSelectedKey}
            />
          )}

          {tab === 'uploads' && (
            <StorageUploadsTab
              range={range}
              active={tab === 'uploads'}
              driver={overview?.provider.product}
            />
          )}

          {tab === 'errors' && (
            <StorageErrorsTab
              range={range}
              active={tab === 'errors'}
              onOpenLogs={handleOpenLogs}
            />
          )}
        </>
      )}

      {/* 4. Drawers */}
      <ObjectDetailDrawer
        objectKey={selectedKey}
        open={Boolean(selectedKey)}
        onOpenChange={(o) => {
          if (!o) setSelectedKey(null);
        }}
      />

      <StorageConfigDrawer open={configOpen} onOpenChange={setConfigOpen} />
    </div>
  );
};
