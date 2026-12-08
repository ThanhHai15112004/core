import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Building2, Download, Layers, Plus, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import {
  Button,
  Hint,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import type { OrganizationTreeNode } from '../../../organizations/types/organizations.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminOrganizationsApi } from '../../services/admin-organizations.api';
import { OrgDetailPane } from './OrgDetailPane';
import { OrgFormDialog } from './OrgFormDialog';
import { OrgImportDialog } from './OrgImportDialog';
import { OrgMoveDialog } from './OrgMoveDialog';
import { OrgTreePane } from './OrgTreePane';
import {
  ORG_STATUS_META,
  ORG_TYPE_META,
  collectAllNodeIds,
  downloadOrgBase64File,
  findTreeNode,
  flattenOrgTree,
} from './org-helpers';

const ALL_FILTER = '__all__';

export const OrganizationsSplitTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission('organizations.manage');
  const canReadUsers = hasPermission('users.read');

  const [searchInput, setSearchInput] = useState('');
  const deferredSearch = useDeferredValue(searchInput);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [createParentId, setCreateParentId] = useState<number | null>(null);
  const [moveUnitTarget, setMoveUnitTarget] = useState<OrganizationTreeNode | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const queryParams = useMemo(
    () => ({
      ...(deferredSearch.trim() ? { search: deferredSearch.trim() } : {}),
      ...(typeFilter ? { type: Number(typeFilter) } : {}),
      ...(statusFilter ? { status: Number(statusFilter) } : {}),
    }),
    [deferredSearch, typeFilter, statusFilter],
  );

  const { data: stats, refetch: refetchStats } = useLiveQuery(
    ['admin', 'organizations', 'stats'],
    () => adminOrganizationsApi.getStats(),
  );

  const {
    data: treeData,
    isFetching,
    refetch: refetchTree,
  } = useLiveQuery(['admin', 'organizations', 'tree', queryParams], () =>
    adminOrganizationsApi.getTree(queryParams),
  );

  const { data: usersRes } = useLiveQuery(
    ['admin', 'organizations', 'manager-users'],
    () => adminOrganizationsApi.listUsersForOrg({ limit: 100 }),
    { enabled: canReadUsers },
  );

  const tree = useMemo(() => treeData ?? [], [treeData]);
  const flatUnits = useMemo(() => flattenOrgTree(tree), [tree]);
  const selectedUnit = useMemo(() => findTreeNode(tree, selectedId), [tree, selectedId]);

  useEffect(() => {
    if (tree.length === 0) return;
    setExpandedIds((prev) => {
      if (prev.size > 0) return prev;
      return new Set(collectAllNodeIds(tree));
    });
    if (selectedId === null || !findTreeNode(tree, selectedId)) {
      setSelectedId(tree[0].id);
    }
  }, [tree, selectedId]);

  const refreshAll = () => {
    void refetchTree();
    void refetchStats();
  };

  const { mutate: runExport, isPending: exporting } = useAppMutation({
    mutationFn: () =>
      adminOrganizationsApi.exportUnits({
        format: 'xlsx',
        mode: 'tree',
        ...queryParams,
      }),
    success: false,
    onSuccess: (res) => {
      if (res.xlsxBase64) {
        downloadOrgBase64File(res.xlsxBase64, res.fileName, res.contentType);
      }
      toast.success(t('admin.organizations.toast.exported'));
    },
  });

  const handleToggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleOpenCreate = (parentId: number | null) => {
    setCreateParentId(parentId);
    setCreateOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* 4 Bento KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.organizations.kpi.totalUnits')}</span>
            <Building2 className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(stats?.totalUnits ?? flatUnits.length, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.organizations.kpi.activeUnits')}</span>
            <ShieldCheck className="size-4 text-ok-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-ok-fg tabular-nums">
            {formatNumber(stats?.activeUnits ?? 0, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.organizations.kpi.inactiveArchived')}</span>
            <span className="size-2 rounded-full bg-warn" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber((stats?.inactiveUnits ?? 0) + (stats?.archivedUnits ?? 0), locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.organizations.kpi.treeDepth')}</span>
            <Layers className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 text-lg font-bold tracking-tight text-fg tabular-nums">
            {t('admin.organizations.kpi.depthFormat', {
              observed: stats?.maxDepthObserved ?? 0,
              allowed: stats?.maxDepthAllowed ?? 6,
            })}
          </div>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('admin.organizations.filters.searchPlaceholder')}
            className="h-8 w-48 text-xs sm:w-56"
          />

          <Select
            value={typeFilter || ALL_FILTER}
            onValueChange={(v) => setTypeFilter(v === ALL_FILTER ? '' : v)}
          >
            <SelectTrigger
              size="sm"
              className="w-36 text-xs [&>span]:truncate"
              aria-label={t('admin.organizations.filters.allTypes')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.organizations.filters.allTypes')}</SelectItem>
              {ORG_TYPE_META.map((opt) => (
                <SelectItem key={opt.code} value={String(opt.code)}>
                  {t(`admin.organizations.types.${opt.i18nKey}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={statusFilter || ALL_FILTER}
            onValueChange={(v) => setStatusFilter(v === ALL_FILTER ? '' : v)}
          >
            <SelectTrigger
              size="sm"
              className="w-36 text-xs [&>span]:truncate"
              aria-label={t('admin.organizations.filters.allStatuses')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.organizations.filters.allStatuses')}
              </SelectItem>
              {ORG_STATUS_META.map((opt) => (
                <SelectItem key={opt.code} value={String(opt.code)}>
                  {t(`admin.organizations.statuses.${opt.i18nKey}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Hint content={t('admin.organizations.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={refreshAll}
              aria-label={t('admin.organizations.actions.refresh')}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} />
            </Button>
          </Hint>

          <Hint content={t('admin.organizations.actions.exportXlsx')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={exporting}
              onClick={() => runExport(undefined)}
              aria-label={t('admin.organizations.actions.exportXlsx')}
            >
              <Download />
            </Button>
          </Hint>

          {canManage && (
            <>
              <Hint content={t('admin.organizations.actions.import')}>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setImportOpen(true)}
                  aria-label={t('admin.organizations.actions.import')}
                >
                  <Upload />
                </Button>
              </Hint>

              <Button type="button" variant="primary" size="sm" onClick={() => handleOpenCreate(null)}>
                <Plus />
                <span>{t('admin.organizations.actions.create')}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* 2-Column Master–Detail Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <OrgTreePane
            tree={tree}
            selectedId={selectedId}
            expandedIds={expandedIds}
            canManage={canManage}
            onSelect={setSelectedId}
            onToggleExpand={handleToggleExpand}
            onExpandAll={() => setExpandedIds(new Set(collectAllNodeIds(tree)))}
            onCollapseAll={() => setExpandedIds(new Set())}
            onAddChild={(parentId) => handleOpenCreate(parentId)}
          />
        </div>

        <div className="lg:col-span-7">
          <OrgDetailPane
            unit={selectedUnit}
            users={usersRes?.data ?? []}
            onAddChild={(parentId) => handleOpenCreate(parentId)}
            onMoveClick={(unit) => setMoveUnitTarget(unit)}
            onChanged={refreshAll}
          />
        </div>
      </div>

      <OrgFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultParentId={createParentId}
        units={flatUnits}
        users={usersRes?.data ?? []}
        onCreated={(created) => {
          setSelectedId(created.id);
          refreshAll();
        }}
      />

      <OrgMoveDialog
        open={moveUnitTarget !== null}
        onOpenChange={(open) => {
          if (!open) setMoveUnitTarget(null);
        }}
        unit={moveUnitTarget}
        tree={tree}
        onMoved={refreshAll}
      />

      <OrgImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={refreshAll}
      />
    </div>
  );
};
