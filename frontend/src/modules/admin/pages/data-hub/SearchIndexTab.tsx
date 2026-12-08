import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  HelpCircle,
  Layers,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminDataHubApi,
  type SearchQueryResult,
} from '../../services/admin-data-hub.api';
import { ALL_FILTER, jobStatusTone, operationTone } from './data-hub-helpers';

export const SearchIndexTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canSync = isSuperAdmin || hasPermission('search.sync') || hasPermission('users.update');
  const canRebuild = isSuperAdmin || hasPermission('search.rebuild') || hasPermission('users.update');
  const canManage = isSuperAdmin || hasPermission('search.manage') || hasPermission('users.update');

  const [keyword, setKeyword] = useState('');
  const [entityFilter, setEntityFilter] = useState(ALL_FILTER);
  const [searchResult, setSearchResult] = useState<SearchQueryResult | null>(null);
  const [rebuildConfirmOpen, setRebuildConfirmOpen] = useState(false);

  const { data: entitiesData } = useLiveQuery(['admin', 'data-hub', 'search-entities'], () =>
    adminDataHubApi.listSearchEntities(),
  );
  const { data: lagReport, refetch: refetchLag } = useLiveQuery(
    ['admin', 'data-hub', 'search-lag'],
    () => adminDataHubApi.getSearchLag(),
  );
  const { data: zeroResultsData, refetch: refetchZero } = useLiveQuery(
    ['admin', 'data-hub', 'search-zero-results'],
    () => adminDataHubApi.listZeroResults(),
  );
  const {
    data: syncHistoriesData,
    isFetching,
    refetch: refetchHistories,
  } = useLiveQuery(['admin', 'data-hub', 'search-histories'], () =>
    adminDataHubApi.listSearchHistories(),
  );

  const entities = useMemo(() => entitiesData ?? [], [entitiesData]);
  const zeroResults = useMemo(() => zeroResultsData ?? [], [zeroResultsData]);
  const syncHistories = useMemo(() => syncHistoriesData ?? [], [syncHistoriesData]);

  const refreshAll = () => {
    void refetchLag();
    void refetchZero();
    void refetchHistories();
  };

  const { mutate: runSearch, isPending: isSearching } = useAppMutation({
    mutationFn: () =>
      adminDataHubApi.searchGlobal({
        keyword: keyword.trim(),
        ...(entityFilter !== ALL_FILTER ? { entityCode: entityFilter } : {}),
      }),
    success: false,
    onSuccess: (res) => {
      setSearchResult(res);
      void refetchZero();
    },
  });

  const { mutate: runSync, isPending: isSyncing } = useAppMutation({
    mutationFn: () =>
      adminDataHubApi.syncSearchIndex(
        entityFilter !== ALL_FILTER ? { entityCode: entityFilter } : {},
      ),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.search.toast.synced'));
      refreshAll();
    },
  });

  const { mutate: runRebuild, isPending: isRebuilding } = useAppMutation({
    mutationFn: () =>
      adminDataHubApi.rebuildSearchIndex(
        entityFilter !== ALL_FILTER ? { entityCode: entityFilter } : {},
      ),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.search.toast.rebuilt'));
      setRebuildConfirmOpen(false);
      refreshAll();
    },
  });

  const { mutate: runDeleteZero } = useAppMutation({
    mutationFn: (kw: string) => adminDataHubApi.deleteZeroResult(kw),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.search.toast.keywordDeleted'));
      void refetchZero();
    },
  });

  const { mutate: runDeleteHistory } = useAppMutation({
    mutationFn: (id: number) => adminDataHubApi.deleteSearchHistory(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.search.toast.historyDeleted'));
      void refetchHistories();
    },
  });

  const kpiCards = [
    {
      label: t('admin.dataHub.search.kpi.entities'),
      value: entities.length,
      icon: Layers,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.dataHub.search.kpi.indexedDocs'),
      value: lagReport?.totalIndexedDocuments ?? 0,
      icon: Database,
      toneClass: 'text-info',
    },
    {
      label: t('admin.dataHub.search.kpi.staleDocs'),
      value: lagReport?.staleDocumentCount ?? 0,
      icon: AlertTriangle,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.dataHub.search.kpi.zeroKeywords'),
      value: zeroResults.length,
      icon: HelpCircle,
      toneClass: 'text-crit',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-border bg-surface p-3.5 shadow-xs"
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{card.label}</span>
                <Icon className={`size-4 ${card.toneClass}`} />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">
                {formatNumber(card.value, locale)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-muted">{t('admin.dataHub.search.driverLabel')}</span>
          <Badge variant="soft" tone="info">
            {lagReport?.driverUsed ?? 'DATABASE'}
          </Badge>
          <span className="font-mono text-muted">
            {t('admin.dataHub.search.maxLag', {
              ms: formatNumber(lagReport?.maxLagMs ?? 0, locale),
            })}
          </span>
          <span className="font-mono text-muted">
            {t('admin.dataHub.search.avgLag', {
              ms: formatNumber(lagReport?.averageLagMs ?? 0, locale),
            })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={refreshAll}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            {t('admin.dataHub.common.refresh')}
          </Button>
          {canSync && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSyncing}
              onClick={() => runSync()}
            >
              <RefreshCw className="mr-1.5 size-3.5" />
              {isSyncing ? t('admin.dataHub.search.syncing') : t('admin.dataHub.search.syncNow')}
            </Button>
          )}
          {canRebuild && (
            <Button
              type="button"
              size="sm"
              disabled={isRebuilding}
              onClick={() => setRebuildConfirmOpen(true)}
            >
              <RotateCcw className="mr-1.5 size-3.5" />
              {isRebuilding
                ? t('admin.dataHub.search.rebuilding')
                : t('admin.dataHub.search.rebuildAll')}
            </Button>
          )}
        </div>
      </div>

      <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
        <div className="text-xs font-semibold text-fg">{t('admin.dataHub.search.searchTitle')}</div>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!isSearching) runSearch();
          }}
        >
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={t('admin.dataHub.search.keywordPlaceholder')}
              className="pl-8"
            />
          </div>

          <Select value={entityFilter} onValueChange={setEntityFilter}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.dataHub.search.allEntities')}</SelectItem>
              {entities.map((ent) => (
                <SelectItem key={ent.code} value={ent.code}>
                  {ent.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button type="submit" size="sm" disabled={isSearching}>
            {isSearching ? t('admin.dataHub.search.searching') : t('admin.dataHub.search.runSearch')}
          </Button>
        </form>

        {searchResult && (
          <div className="space-y-2 border-t border-border pt-3 text-xs">
            <div className="font-medium text-muted">
              {t('admin.dataHub.search.hitsCount', {
                count: formatNumber(searchResult.total, locale),
              })}
            </div>
            {searchResult.hits.length === 0 ? (
              <p className="text-muted">{t('admin.dataHub.search.noHits')}</p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {searchResult.hits.slice(0, 10).map((hit) => (
                  <div
                    key={hit.documentKey}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-fg">{hit.title}</div>
                      {hit.subtitle && (
                        <div className="truncate text-[11px] text-muted">{hit.subtitle}</div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge variant="outline" tone="unknown">
                        {hit.entityCode}
                      </Badge>
                      {hit.isStale && (
                        <Badge variant="soft" tone="warn">
                          {t('admin.dataHub.search.staleBadge')}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <div>
            <div className="mb-2 text-xs font-semibold text-fg">
              {t('admin.dataHub.search.entitiesTitle')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {entities.map((ent) => (
                <Badge key={ent.code} variant="soft" tone="info">
                  {`${ent.name} (${ent.code})`}
                </Badge>
              ))}
            </div>
          </div>

          <div className="border-t border-border pt-3">
            <div className="mb-2 text-xs font-semibold text-fg">
              {t('admin.dataHub.search.syncHistoriesTitle')}
            </div>
            {syncHistories.length === 0 ? (
              <p className="text-xs text-muted">{t('admin.dataHub.search.emptyHistories')}</p>
            ) : (
              <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border text-xs">
                {syncHistories.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="soft" tone={operationTone(h.operation)}>
                          {t(`admin.dataHub.operations.${h.operation}`)}
                        </Badge>
                        <Badge variant="soft" tone={jobStatusTone(h.status)}>
                          {t(`admin.dataHub.statuses.${h.status}`)}
                        </Badge>
                        <span className="font-mono text-[11px] text-fg">
                          {h.entityCode ?? ALL_FILTER}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted">
                        {formatDateTime(h.startedAt, locale)}
                      </div>
                    </div>
                    {canManage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        title={t('admin.dataHub.common.delete')}
                        aria-label={t('admin.dataHub.common.delete')}
                        onClick={() => runDeleteHistory(h.id)}
                      >
                        <Trash2 className="size-3.5 text-crit" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="space-y-2 rounded-xl border border-border bg-surface p-4">
          <div className="text-xs font-semibold text-fg">
            {t('admin.dataHub.search.zeroResultsTitle')}
          </div>
          {zeroResults.length === 0 ? (
            <p className="text-xs text-muted">{t('admin.dataHub.search.emptyZeroResults')}</p>
          ) : (
            <div className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border text-xs">
              {zeroResults.map((kw) => (
                <div
                  key={kw.normalizedKeyword}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-fg">{kw.sampleKeyword}</div>
                    <div className="text-[11px] text-muted">
                      {t('admin.dataHub.search.zeroSearchCount', {
                        count: formatNumber(kw.searchCount, locale),
                      })}
                    </div>
                  </div>
                  {canManage && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      title={t('admin.dataHub.common.delete')}
                      aria-label={t('admin.dataHub.common.delete')}
                      onClick={() => runDeleteZero(kw.normalizedKeyword)}
                    >
                      <Trash2 className="size-3.5 text-crit" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={rebuildConfirmOpen}
        onOpenChange={setRebuildConfirmOpen}
        title={t('admin.dataHub.search.confirmRebuildTitle')}
        description={t('admin.dataHub.search.confirmRebuildDesc')}
        confirmLabel={t('admin.dataHub.search.confirmRebuildBtn')}
        tone="danger"
        loading={isRebuilding}
        onConfirm={() => runRebuild()}
      />
    </div>
  );
};
