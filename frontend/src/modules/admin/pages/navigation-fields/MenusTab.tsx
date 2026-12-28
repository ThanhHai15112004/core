import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FolderTree,
  LayoutGrid,
  List,
  Navigation,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { ConfirmDialog, CopyButton } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Hint,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminNavigationFieldsApi,
  type MenuSummary,
} from '../../services/admin-navigation-fields.api';
import { MenuFormSheet } from './MenuDialogs';
import { ALL_FILTER, MENU_POSITIONS, MENU_TYPES, flattenTreeNodes } from './nav-fields-helpers';

export const MenusTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage =
    isSuperAdmin || hasPermission('navigation.manage') || hasPermission('settings.manage');

  const [viewMode, setViewMode] = useState<'list' | 'tree'>('list');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [positionFilter, setPositionFilter] = useState<string>(ALL_FILTER);
  const [moduleFilter, setModuleFilter] = useState<string>(ALL_FILTER);
  const [typeFilter, setTypeFilter] = useState<string>(ALL_FILTER);
  const [treePosition, setTreePosition] = useState<string>('SIDEBAR');

  const [sheetMode, setSheetMode] = useState<'create' | 'edit' | null>(null);
  const [selectedMenu, setSelectedMenu] = useState<MenuSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MenuSummary | null>(null);
  const [togglingCode, setTogglingCode] = useState<string | null>(null);

  const {
    data: menusData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'nav', 'menus'], () => adminNavigationFieldsApi.listMenus());

  const {
    data: treeData,
    isFetching: isTreeFetching,
    refetch: refetchTree,
  } = useLiveQuery(
    ['admin', 'nav', 'tree', treePosition],
    () =>
      adminNavigationFieldsApi.getMenuTree({
        position: treePosition,
        includeInactive: true,
      }),
    { enabled: viewMode === 'tree' },
  );

  const menus = useMemo(() => menusData ?? [], [menusData]);

  const modules = useMemo(() => {
    const set = new Set<string>();
    for (const item of menus) {
      set.add(item.module);
    }
    return Array.from(set).sort();
  }, [menus]);

  const kpi = useMemo(() => {
    let active = 0;
    let groups = 0;
    const positions = new Set<string>();
    for (const item of menus) {
      if (item.status === 1) active += 1;
      if (item.type === 1) groups += 1;
      positions.add(item.position);
    }
    return {
      total: menus.length,
      active,
      groups,
      positions: positions.size,
    };
  }, [menus]);

  const filteredMenus = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return menus.filter((item) => {
      if (positionFilter !== ALL_FILTER && item.position !== positionFilter) return false;
      if (moduleFilter !== ALL_FILTER && item.module !== moduleFilter) return false;
      if (typeFilter !== ALL_FILTER && String(item.type) !== typeFilter) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.module.toLowerCase().includes(q) ||
        (item.link ?? '').toLowerCase().includes(q) ||
        (item.key ?? '').toLowerCase().includes(q)
      );
    });
  }, [menus, deferredSearch, positionFilter, moduleFilter, typeFilter]);

  const flattenedTree = useMemo(
    () => flattenTreeNodes(treeData?.items ?? []),
    [treeData],
  );

  const { mutate: syncMenus, isPending: isSyncing } = useAppMutation({
    mutationFn: () => adminNavigationFieldsApi.syncMenus(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.navigationFields.toast.menusSynced', {
          count: formatNumber(res.totalMenus, locale),
        }),
      );
      void refetch();
      if (viewMode === 'tree') void refetchTree();
    },
  });

  const { mutate: clearCache, isPending: isClearing } = useAppMutation({
    mutationFn: () => adminNavigationFieldsApi.invalidateMenuCache(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.navigationFields.toast.menuCacheCleared', {
          version: res.cacheVersion,
        }),
      );
      if (viewMode === 'tree') void refetchTree();
    },
  });

  const { mutate: toggleMenu } = useAppMutation({
    mutationFn: async ({ code, nextStatus }: { code: string; nextStatus: number }) => {
      setTogglingCode(code);
      try {
        return await adminNavigationFieldsApi.toggleMenu(code, { status: nextStatus });
      } finally {
        setTogglingCode(null);
      }
    },
    success: false,
    onSuccess: (updated) => {
      toast.success(t('admin.navigationFields.toast.menuUpdated', { code: updated.code }));
      void refetch();
      if (viewMode === 'tree') void refetchTree();
    },
  });

  const { mutate: removeMenu, isPending: isDeleting } = useAppMutation({
    mutationFn: (code: string) => adminNavigationFieldsApi.deleteMenu(code),
    success: false,
    onSuccess: (res) => {
      toast.success(t('admin.navigationFields.toast.menuDeleted', { code: res.code }));
      setDeleteTarget(null);
      void refetch();
      if (viewMode === 'tree') void refetchTree();
    },
  });

  const kpiCards = [
    {
      label: t('admin.navigationFields.kpi.totalMenus'),
      value: kpi.total,
      icon: Navigation,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.navigationFields.kpi.activeMenus'),
      value: kpi.active,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.navigationFields.kpi.groupMenus'),
      value: kpi.groups,
      icon: FolderTree,
      toneClass: 'text-info',
    },
    {
      label: t('admin.navigationFields.kpi.positionsCount'),
      value: kpi.positions,
      icon: LayoutGrid,
      toneClass: 'text-warn',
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
              className="flex items-start justify-between rounded-2xl border border-border bg-panel p-4"
            >
              <div className="space-y-1">
                <span className="text-xs text-muted">{card.label}</span>
                <div className="text-xl font-bold tracking-tight text-fg tabular-nums">
                  {formatNumber(card.value, locale)}
                </div>
              </div>
              <Icon className={cn('size-4', card.toneClass)} />
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel p-3">
        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'list' ? (
            <>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('admin.navigationFields.filters.searchMenus')}
                className="h-8 w-52 text-xs"
              />
              <Select value={positionFilter} onValueChange={setPositionFilter}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>
                    {t('admin.navigationFields.filters.allPositions')}
                  </SelectItem>
                  {MENU_POSITIONS.map((pos) => (
                    <SelectItem key={pos} value={pos}>
                      {t(`admin.navigationFields.menus.positions.${pos}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={moduleFilter} onValueChange={setModuleFilter}>
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>
                    {t('admin.navigationFields.filters.allModules')}
                  </SelectItem>
                  {modules.map((mod) => (
                    <SelectItem key={mod} value={mod}>
                      {mod}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>
                    {t('admin.navigationFields.filters.allTypes')}
                  </SelectItem>
                  {MENU_TYPES.map((mt) => (
                    <SelectItem key={mt.code} value={String(mt.code)}>
                      {t(`admin.navigationFields.menus.types.${mt.name}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          ) : (
            <Select value={treePosition} onValueChange={setTreePosition}>
              <SelectTrigger className="h-8 w-48 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MENU_POSITIONS.map((pos) => (
                  <SelectItem key={pos} value={pos}>
                    {t(`admin.navigationFields.menus.positions.${pos}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-bg p-0.5">
            <Button
              type="button"
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              size="xs"
              onClick={() => setViewMode('list')}
            >
              <List />
              <span>{t('admin.navigationFields.actions.viewList')}</span>
            </Button>
            <Button
              type="button"
              variant={viewMode === 'tree' ? 'default' : 'ghost'}
              size="xs"
              onClick={() => setViewMode('tree')}
            >
              <FolderTree />
              <span>{t('admin.navigationFields.actions.viewTree')}</span>
            </Button>
          </div>

          <Hint content={t('admin.navigationFields.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => {
                void refetch();
                if (viewMode === 'tree') void refetchTree();
              }}
              aria-label={t('admin.navigationFields.actions.refresh')}
            >
              <RefreshCw className={cn((isFetching || isTreeFetching) && 'animate-spin')} />
            </Button>
          </Hint>

          {canManage && (
            <>
              <Hint content={t('admin.navigationFields.actions.invalidateCache')}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isClearing}
                  onClick={() => clearCache(undefined)}
                >
                  <RotateCcw />
                  <span>{t('admin.navigationFields.actions.invalidateCache')}</span>
                </Button>
              </Hint>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSyncing}
                onClick={() => syncMenus(undefined)}
              >
                <Sparkles />
                <span>{t('admin.navigationFields.actions.syncMenus')}</span>
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => {
                  setSelectedMenu(null);
                  setSheetMode('create');
                }}
              >
                <Plus />
                <span>{t('admin.navigationFields.actions.createMenu')}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-panel">
          <div className="overflow-x-auto">
            <Table className="w-full table-fixed border-collapse text-left text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-bg text-muted">
                  <TableHead className="w-80 px-4 py-2.5">
                    {t('admin.navigationFields.menus.colMenu')}
                  </TableHead>
                  <TableHead className="px-3 py-2.5">
                    {t('admin.navigationFields.menus.colRouteKey')}
                  </TableHead>
                  <TableHead className="w-44 px-3 py-2.5">
                    {t('admin.navigationFields.menus.colTypePosition')}
                  </TableHead>
                  <TableHead className="w-20 px-3 py-2.5">
                    {t('admin.navigationFields.menus.colOrder')}
                  </TableHead>
                  <TableHead className="w-20 px-3 py-2.5">
                    {t('admin.navigationFields.menus.colStatus')}
                  </TableHead>
                  <TableHead className="w-24 px-3 py-2.5 text-right">
                    {t('admin.navigationFields.menus.colActions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {filteredMenus.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-xs text-muted">
                      {t('admin.navigationFields.menus.empty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredMenus.map((menu) => (
                    <TableRow key={menu.code} className="hover:bg-panel-2">
                      <TableCell className="px-4 py-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-medium text-fg">{menu.name}</span>
                            <Badge size="xs">{menu.module}</Badge>
                          </div>
                          <div className="flex items-center gap-1 font-mono text-2xs text-muted">
                            <span className="truncate">{menu.code}</span>
                            <CopyButton value={menu.code} />
                          </div>
                          {menu.parentCode && (
                            <div className="truncate font-mono text-2xs text-muted">
                              {t('admin.navigationFields.menus.parentPrefix', {
                                parent: menu.parentCode,
                              })}
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-3">
                        <div className="space-y-0.5 font-mono text-2xs">
                          <div className="truncate text-fg-2">{menu.link || '—'}</div>
                          {menu.key && <div className="truncate text-muted">{menu.key}</div>}
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge size="xs" tone={menu.type === 1 ? 'info' : undefined}>
                            {t(`admin.navigationFields.menus.types.${menu.typeName}`)}
                          </Badge>
                          <Badge size="xs">{menu.position}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-3 font-mono text-fg-2 tabular-nums">
                        {formatNumber(menu.numOrder, locale)}
                      </TableCell>
                      <TableCell className="px-3 py-3">
                        <Switch
                          checked={menu.status === 1}
                          disabled={!canManage || togglingCode === menu.code}
                          aria-label={t('admin.navigationFields.menus.toggleAria', {
                            code: menu.code,
                          })}
                          onCheckedChange={(checked) =>
                            toggleMenu({ code: menu.code, nextStatus: checked ? 1 : 0 })
                          }
                        />
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right">
                        {canManage && (
                          <div className="inline-flex items-center gap-1">
                            <Hint content={t('admin.navigationFields.actions.edit')}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={t('admin.navigationFields.actions.edit')}
                                onClick={() => {
                                  setSelectedMenu(menu);
                                  setSheetMode('edit');
                                }}
                              >
                                <Pencil />
                              </Button>
                            </Hint>
                            <Hint content={t('admin.navigationFields.actions.delete')}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={t('admin.navigationFields.actions.delete')}
                                onClick={() => setDeleteTarget(menu)}
                              >
                                <Trash2 />
                              </Button>
                            </Hint>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-xs text-muted">
            <span className="font-medium text-fg">
              {t(`admin.navigationFields.menus.positions.${treePosition}`)}
            </span>
            {treeData && (
              <span className="font-mono text-2xs">
                {t('admin.navigationFields.menus.treeMeta', {
                  version: treeData.cacheVersion,
                  nodes: formatNumber(treeData.totalNodes, locale),
                  source: treeData.fromCache
                    ? t('admin.navigationFields.menus.cacheSourceHit')
                    : t('admin.navigationFields.menus.cacheSourceDb'),
                })}
              </span>
            )}
          </div>

          {flattenedTree.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted">
              {t('admin.navigationFields.menus.treeEmpty')}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {flattenedTree.map(({ node, depth }) => (
                <div
                  key={node.code}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-panel-2"
                  style={{ paddingLeft: `${16 + depth * 22}px` }}
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-medium text-fg">{node.name}</span>
                    <span className="font-mono text-2xs text-muted">{node.code}</span>
                    <Badge size="xs" tone={node.type === 1 ? 'info' : undefined}>
                      {t(`admin.navigationFields.menus.types.${node.typeName}`)}
                    </Badge>
                    {node.status === 0 && (
                      <Badge size="xs" tone="warn">
                        {t('admin.navigationFields.menus.inactiveBadge')}
                      </Badge>
                    )}
                    {node.link && (
                      <span className="font-mono text-2xs text-muted">{node.link}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-2xs text-muted tabular-nums">
                      {`#${node.numOrder}`}
                    </span>
                    {canManage && (
                      <Hint content={t('admin.navigationFields.actions.edit')}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={t('admin.navigationFields.actions.edit')}
                          onClick={() => {
                            setSelectedMenu(node);
                            setSheetMode('edit');
                          }}
                        >
                          <Pencil />
                        </Button>
                      </Hint>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <MenuFormSheet
        menu={selectedMenu}
        mode={sheetMode}
        allMenus={menus}
        onClose={() => {
          setSheetMode(null);
          setSelectedMenu(null);
        }}
        onSaved={() => {
          void refetch();
          if (viewMode === 'tree') void refetchTree();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        tone="danger"
        loading={isDeleting}
        title={t('admin.navigationFields.menus.deleteTitle')}
        description={
          deleteTarget
            ? t('admin.navigationFields.menus.deleteDesc', {
                name: deleteTarget.name,
                code: deleteTarget.code,
              })
            : undefined
        }
        confirmLabel={t('admin.navigationFields.menus.confirmDelete')}
        onConfirm={() => {
          if (deleteTarget) removeMenu(deleteTarget.code);
        }}
      />
    </div>
  );
};
