import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  FolderTree,
  KeyRound,
  Network,
  Settings2,
  Trash2,
  Zap,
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
import { CACHE_OPS_KEYS, cacheOpsApi } from '../../services/cache-ops.api';
import { CacheClientsTab } from './CacheClientsTab';
import { CacheConfigDrawer } from './CacheConfigDrawer';
import { CacheKeysTab } from './CacheKeysTab';
import { CacheNamespacesTab } from './CacheNamespacesTab';
import { CacheOverviewTab, type CacheTabId } from './CacheOverviewTab';
import { FlushCacheDialog } from './FlushCacheDialog';
import { KeyDetailDrawer } from './KeyDetailDrawer';
import { NamespaceDetailDrawer } from './NamespaceDetailDrawer';

export const CachePage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();
  const range = useTimeRange(OVERVIEW_RANGES);

  const [tab, setTab] = useState<CacheTabId>('overview');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedNamespace, setSelectedNamespace] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [flushOpen, setFlushOpen] = useState(false);

  const overviewQuery = useLiveQuery(
    CACHE_OPS_KEYS.overview(range),
    () => cacheOpsApi.getOverview(range),
    { tier: 'live' },
  );

  const pingMut = useAppMutation({
    mutationFn: cacheOpsApi.ping,
    invalidate: [CACHE_OPS_KEYS.overview(range)],
    success: false,
    error: t('mon.cache.common.pingFail', {
      message: t('mon.cache.status.unavailable'),
    }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(t('mon.cache.common.pingOk', { ms: f.duration(res.latencyMs) }));
      } else {
        toast.error(t('mon.cache.common.pingFail', { message: res.error ?? res.state }));
      }
    },
  });

  const handleOpenAudit = useCallback(() => {
    navigate('audit', { domain: 'cache' });
  }, [navigate]);

  const handleOpenLogs = useCallback(
    (correlationId?: string | null) => {
      navigate('logs', correlationId ? { q: correlationId } : undefined);
    },
    [navigate],
  );

  const overview = overviewQuery.data;
  const healthStatus = overview?.health.status ?? 'unknown';
  const healthTone = toneOf(healthStatus);
  const flushEnabled = overview?.settings.flushEnabled ?? false;
  const actionsEnabled = overview?.settings.actionsEnabled ?? false;

  const errorCount = overview?.kpis.errors ?? 0;

  const tabs: PageTab<CacheTabId>[] = useMemo(
    () => [
      {
        id: 'overview',
        label: t('mon.cache.tabs.overview'),
        icon: Zap,
      },
      {
        id: 'namespaces',
        label: t('mon.cache.tabs.namespaces'),
        icon: FolderTree,
        count: overview?.topNamespaces.length || null,
        countTone: 'neutral',
      },
      {
        id: 'keys',
        label: t('mon.cache.tabs.keys'),
        icon: KeyRound,
      },
      {
        id: 'clients',
        label: t('mon.cache.tabs.clients'),
        icon: Network,
        count: errorCount || null,
        countTone: errorCount > 0 ? 'crit' : 'neutral',
      },
    ],
    [t, overview?.topNamespaces.length, errorCount],
  );

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* 1. Header Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-panel px-4 py-3 shadow-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Badge tone={healthTone} size="sm">
            <StatusDot tone={healthTone} size="xs" />
            <span>{t(`mon.cache.status.${healthStatus}`)}</span>
          </Badge>

          {overview && (
            <Badge tone="info" size="xs" className="font-mono uppercase">
              {overview.driver}
            </Badge>
          )}

          {overview?.ha && (
            <Badge tone="unknown" size="xs" className="font-mono">
              {t('mon.cache.header.haMode', { mode: overview.ha.mode.toUpperCase() })}
            </Badge>
          )}

          {overview?.ha?.degraded.degraded && (
            <Badge tone="crit" size="xs">
              {t('mon.cache.header.degradedActive')}
            </Badge>
          )}

          {overview?.health.pingMs !== null && overview?.health.pingMs !== undefined && (
            <Badge tone="unknown" size="xs" className="font-mono tabular-nums">
              {t('mon.cache.header.pingValue', { ms: f.duration(overview.health.pingMs) })}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="xs"
            variant="secondary"
            disabled={pingMut.isPending}
            onClick={() => pingMut.mutate()}
          >
            <Activity className="size-3.5" />
            <span>
              {t(pingMut.isPending ? 'mon.cache.common.pinging' : 'mon.cache.common.pingBtn')}
            </span>
          </Button>

          {flushEnabled ? (
            <Button size="xs" variant="danger-outline" onClick={() => setFlushOpen(true)}>
              <Trash2 className="size-3.5" />
              <span>{t('mon.cache.common.flushBtn')}</span>
            </Button>
          ) : (
            <Hint content={t('mon.cache.common.flushDisabledHint')}>
              <span>
                <Button size="xs" variant="danger-outline" disabled>
                  <Trash2 className="size-3.5" />
                  <span>{t('mon.cache.common.flushBtn')}</span>
                </Button>
              </span>
            </Hint>
          )}

          <Button size="xs" variant="ghost" onClick={() => setConfigOpen(true)}>
            <Settings2 className="size-3.5" />
            <span>{t('mon.cache.common.configBtn')}</span>
          </Button>
        </div>
      </div>

      {/* 2. 4 Flat Horizontal Tabs */}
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
            <CacheOverviewTab
              range={range}
              overview={overview}
              loading={overviewQuery.isPending && !overview}
              onSelectTab={setTab}
              onSelectNamespace={setSelectedNamespace}
            />
          )}

          {tab === 'namespaces' && (
            <CacheNamespacesTab
              active={tab === 'namespaces'}
              actionsEnabled={actionsEnabled}
              onSelectNamespace={setSelectedNamespace}
              onSelectKey={setSelectedKey}
            />
          )}

          {tab === 'keys' && (
            <CacheKeysTab
              active={tab === 'keys'}
              driver={overview?.driver}
              onSelectKey={setSelectedKey}
            />
          )}

          {tab === 'clients' && (
            <CacheClientsTab
              range={range}
              active={tab === 'clients'}
              driver={overview?.driver}
              onOpenAudit={handleOpenAudit}
              onOpenLogs={handleOpenLogs}
            />
          )}
        </>
      )}

      {/* 4. Drawers & Flush Impact Modal */}
      <KeyDetailDrawer
        cacheKey={selectedKey}
        open={Boolean(selectedKey)}
        onOpenChange={(o) => {
          if (!o) setSelectedKey(null);
        }}
      />

      <NamespaceDetailDrawer
        namespaceName={selectedNamespace}
        open={Boolean(selectedNamespace)}
        onOpenChange={(o) => {
          if (!o) setSelectedNamespace(null);
        }}
        onSelectKey={setSelectedKey}
      />

      <CacheConfigDrawer open={configOpen} onOpenChange={setConfigOpen} />

      <FlushCacheDialog open={flushOpen} onOpenChange={setFlushOpen} />
    </div>
  );
};
