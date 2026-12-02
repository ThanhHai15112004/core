import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArchiveRestore,
  Database,
  HardDrive,
  Lock,
  Network,
  Rocket,
  Search,
  Settings2,
} from 'lucide-react';
import { toast } from 'sonner';
import { OVERVIEW_RANGES } from '../../constants/navigation';
import { useAppMutation, useLiveQuery, useTimeRange } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { toneOf } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import { PageTabs, PanelState, RelativeTime, StatusDot, type PageTab } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';
import { DatabaseConfigDrawer } from './DatabaseConfigDrawer';
import { DatabaseConnectionsTab } from './DatabaseConnectionsTab';
import { DatabaseErrorsTab } from './DatabaseErrorsTab';
import { DatabaseMigrationsTab } from './DatabaseMigrationsTab';
import { DatabaseOverviewTab, type DbTabId } from './DatabaseOverviewTab';
import { DatabaseQueriesTab } from './DatabaseQueriesTab';
import { DatabaseStorageTab } from './DatabaseStorageTab';
import { QueryDigestDrawer } from './QueryDigestDrawer';
import { SessionDetailDrawer } from './SessionDetailDrawer';
import { TableDetailDrawer } from './TableDetailDrawer';

export const DatabasePage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();
  const range = useTimeRange(OVERVIEW_RANGES);

  const [tab, setTab] = useState<DbTabId>('overview');
  const [selectedDigest, setSelectedDigest] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(false);

  const overviewQuery = useLiveQuery(
    DATABASE_OPS_KEYS.overview(range),
    () => databaseOpsApi.getOverview(range),
    { tier: 'live' },
  );

  const migrationsSummaryQuery = useLiveQuery(
    DATABASE_OPS_KEYS.migrations,
    databaseOpsApi.getMigrations,
    { tier: 'slow' },
  );

  const pingMut = useAppMutation({
    mutationFn: databaseOpsApi.ping,
    invalidate: [DATABASE_OPS_KEYS.overview(range)],
    success: false,
    error: t('mon.database.common.pingFail', {
      message: t('mon.database.status.unavailable'),
    }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(t('mon.database.common.pingOk', { ms: f.duration(res.latencyMs) }));
      } else {
        toast.error(
          t('mon.database.common.pingFail', {
            message: res.error?.message ?? res.state,
          }),
        );
      }
    },
  });

  const handleOpenTrace = useCallback(
    (traceId?: string | null, requestId?: string | null, sql?: string) => {
      const q = traceId || requestId || (sql ? sql.slice(0, 80) : '');
      navigate('traces', q ? { q } : undefined);
    },
    [navigate],
  );

  const handleOpenLogs = useCallback(
    (correlationId?: string | null, sql?: string) => {
      const q = correlationId || (sql ? sql.slice(0, 80) : '');
      navigate('logs', q ? { q } : undefined);
    },
    [navigate],
  );

  const overview = overviewQuery.data;
  const migrations = migrationsSummaryQuery.data;
  const healthStatus = overview?.health.status ?? 'unknown';
  const healthTone = toneOf(healthStatus);

  const slowAlertCount = overview?.alerts.filter((a) => a.tab === 'queries').length ?? 0;
  const lockBadgeCount = (overview?.kpis.lockWaits ?? 0) + (overview?.kpis.deadlocks24h ?? 0);
  const pendingMigrations = migrations?.pending ?? 0;
  const failedQueriesCount = overview?.kpis.failedQueries ?? 0;

  const tabs: PageTab<DbTabId>[] = useMemo(
    () => [
      {
        id: 'overview',
        label: t('mon.database.tabs.overview'),
        icon: Database,
      },
      {
        id: 'queries',
        label: t('mon.database.tabs.queries'),
        icon: Search,
        count: slowAlertCount || null,
        countTone: 'warn',
      },
      {
        id: 'connections',
        label: t('mon.database.tabs.connections'),
        icon: Network,
        count: lockBadgeCount || null,
        countTone: (overview?.kpis.deadlocks24h ?? 0) > 0 ? 'crit' : 'warn',
      },
      {
        id: 'storage',
        label: t('mon.database.tabs.storage'),
        icon: HardDrive,
      },
      {
        id: 'migrations',
        label: t('mon.database.tabs.migrations'),
        icon: Rocket,
        count: pendingMigrations || null,
        countTone: 'warn',
      },
      {
        id: 'errors',
        label: t('mon.database.tabs.errors'),
        icon: AlertTriangle,
        count: failedQueriesCount || null,
        countTone: 'crit',
      },
    ],
    [
      t,
      slowAlertCount,
      lockBadgeCount,
      overview?.kpis.deadlocks24h,
      pendingMigrations,
      failedQueriesCount,
    ],
  );

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* 1. Top Status Banner (1 crisp row) */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-panel px-4 py-3 shadow-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Badge tone={healthTone} size="sm">
            <StatusDot tone={healthTone} size="xs" />
            <span>{t(`mon.database.status.${healthStatus}`)}</span>
          </Badge>

          {overview && (
            <span className="font-mono text-xs font-semibold text-fg">
              {`${overview.driver} · ${overview.database} · ${overview.environment}`}
            </span>
          )}

          {overview?.health.pingMs !== null && overview?.health.pingMs !== undefined && (
            <Badge tone="unknown" size="xs" className="font-mono tabular-nums">
              {t('mon.database.banner.pingValue', { ms: f.duration(overview.health.pingMs) })}
            </Badge>
          )}

          {overview?.health.lastSuccessAt && (
            <span className="hidden items-center gap-1 text-2xs text-muted md:inline-flex">
              <span>{t('mon.database.banner.lastSuccess')}</span>
              <RelativeTime value={overview.health.lastSuccessAt} className="font-medium text-fg-2" />
            </span>
          )}

          {overview && !overview.settings.actionsEnabled && (
            <Badge tone="warn" size="xs">
              <Lock className="size-3" />
              <span>{t('mon.database.banner.actionsDisabled')}</span>
            </Badge>
          )}

          {overview?.health.reasons[0] && (
            <span className="truncate text-xs text-warn-fg">
              {overview.health.reasons[0].message}
            </span>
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
              {t(pingMut.isPending ? 'mon.database.common.pinging' : 'mon.database.common.pingDb')}
            </span>
          </Button>
          <Button size="xs" variant="secondary" onClick={() => navigate('backups')}>
            <ArchiveRestore className="size-3.5" />
            <span>{t('mon.database.common.backupsBtn')}</span>
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setConfigOpen(true)}>
            <Settings2 className="size-3.5" />
            <span>{t('mon.database.common.configBtn')}</span>
          </Button>
        </div>
      </div>

      {/* 2. 6 Flat Horizontal Tabs (Zero Nested Sub-Tabs) */}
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
            <DatabaseOverviewTab
              range={range}
              overview={overview}
              loading={overviewQuery.isPending && !overview}
              onSelectTab={setTab}
              onPing={() => pingMut.mutate()}
              pingLoading={pingMut.isPending}
              onOpenTrace={handleOpenTrace}
              onOpenBackups={() => navigate('backups')}
            />
          )}

          {tab === 'queries' && (
            <DatabaseQueriesTab
              range={range}
              active={tab === 'queries'}
              driver={overview?.driver}
              onSelectDigest={setSelectedDigest}
              onSelectSession={setSelectedSessionId}
              onOpenTrace={handleOpenTrace}
              onOpenLogs={handleOpenLogs}
            />
          )}

          {tab === 'connections' && (
            <DatabaseConnectionsTab
              active={tab === 'connections'}
              driver={overview?.driver}
              onSelectSession={setSelectedSessionId}
            />
          )}

          {tab === 'storage' && (
            <DatabaseStorageTab
              active={tab === 'storage'}
              driver={overview?.driver}
              onSelectTable={setSelectedTable}
            />
          )}

          {tab === 'migrations' && (
            <DatabaseMigrationsTab active={tab === 'migrations'} />
          )}

          {tab === 'errors' && (
            <DatabaseErrorsTab
              range={range}
              active={tab === 'errors'}
              onOpenLogs={handleOpenLogs}
            />
          )}
        </>
      )}

      {/* 4. Slide-over Drawers */}
      <QueryDigestDrawer
        digestId={selectedDigest}
        open={Boolean(selectedDigest)}
        onOpenChange={(o) => {
          if (!o) setSelectedDigest(null);
        }}
      />

      <SessionDetailDrawer
        sessionId={selectedSessionId}
        open={Boolean(selectedSessionId)}
        onOpenChange={(o) => {
          if (!o) setSelectedSessionId(null);
        }}
      />

      <TableDetailDrawer
        tableName={selectedTable}
        open={Boolean(selectedTable)}
        onOpenChange={(o) => {
          if (!o) setSelectedTable(null);
        }}
      />

      <DatabaseConfigDrawer
        open={configOpen}
        onOpenChange={setConfigOpen}
        environment={overview?.environment}
      />
    </div>
  );
};
