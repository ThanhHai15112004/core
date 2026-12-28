import React, { useDeferredValue, useMemo, useState } from 'react';
import { AlertTriangle, Check, KeyRound, Minus, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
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
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminRolesApi } from '../../services/admin-roles.api';

const ALL_MODULES = '__all__';

export const PermissionsMatrixTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManageRoles = hasPermission('roles.manage');
  const canSyncPerms = hasPermission('permissions.manage') || canManageRoles;

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [moduleFilter, setModuleFilter] = useState('');
  const [orphansOnly, setOrphansOnly] = useState(false);

  const { data: matrix, isFetching, refetch } = useLiveQuery(
    ['admin', 'roles', 'matrix'],
    () => adminRolesApi.getPermissionMatrix(),
  );

  const { data: orphans, refetch: refetchOrphans } = useLiveQuery(
    ['admin', 'roles', 'orphans'],
    () => adminRolesApi.listOrphanedPermissions(),
  );

  const { mutate: runSync, isPending: syncing } = useAppMutation({
    mutationFn: () => adminRolesApi.syncPermissions(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.roles.toast.permsSynced', {
          total: res.totalDeclared,
          created: res.createdCount,
          updated: res.updatedCount,
        }),
      );
      void refetch();
      void refetchOrphans();
    },
  });

  const { mutate: toggleRolePerm, isPending: updatingPerm } = useAppMutation({
    mutationFn: ({ roleId, permissions }: { roleId: number; permissions: string[] }) =>
      adminRolesApi.setRolePermissions(roleId, permissions),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.permsUpdated'));
      void refetch();
    },
  });

  const rows = useMemo(() => {
    const allRows = matrix?.rows ?? [];
    const q = deferredSearch.trim().toLowerCase();
    return allRows.filter((row) => {
      if (moduleFilter && row.module !== moduleFilter) return false;
      if (orphansOnly && !row.isOrphaned) return false;
      if (q) {
        return (
          row.code.toLowerCase().includes(q) ||
          row.name.toLowerCase().includes(q) ||
          row.module.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [matrix?.rows, deferredSearch, moduleFilter, orphansOnly]);

  const handleCellToggle = (roleId: number, permCode: string, currentlyGranted: boolean) => {
    if (!matrix || !canManageRoles || updatingPerm) return;
    const currentCodes = matrix.rows
      .filter((r) => r.grantedRoleIds.includes(roleId))
      .map((r) => r.code);
    const nextCodes = currentlyGranted
      ? currentCodes.filter((c) => c !== permCode)
      : [...currentCodes, permCode];
    toggleRolePerm({ roleId, permissions: nextCodes });
  };

  const rolesList = matrix?.roles ?? [];
  const modulesList = matrix?.modules ?? [];
  const orphanItems = orphans ?? [];

  return (
    <div className="space-y-4">
      {/* KPI Bento Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.matrix.kpiRoles')}</span>
            <ShieldCheck className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(matrix?.summary.totalRoles ?? 0, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.matrix.kpiPermissions')}</span>
            <KeyRound className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(matrix?.summary.totalPermissions ?? 0, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.matrix.kpiOrphans')}</span>
            <AlertTriangle className="size-4 text-warn-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(matrix?.summary.totalOrphanedPermissions ?? orphanItems.length, locale)}
          </div>
        </div>
      </div>

      {/* Orphan Warning Banner */}
      {orphanItems.length > 0 && (
        <div className="rounded-2xl border border-warn-border bg-warn-bg p-4 text-xs text-warn-fg">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-4 shrink-0" />
            <span>{t('admin.roles.matrix.orphanTitle', { count: orphanItems.length })}</span>
          </div>
          <p className="mt-1 opacity-90">{t('admin.roles.matrix.orphanDesc')}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {orphanItems.slice(0, 8).map((o) => (
              <span
                key={o.id}
                className="rounded-md bg-panel px-2 py-0.5 font-mono text-2xs text-fg"
              >
                {o.code}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Matrix Card */}
      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.roles.matrix.searchPlaceholder')}
              className="h-8 w-52 text-xs sm:w-64"
            />

            <Select
              value={moduleFilter || ALL_MODULES}
              onValueChange={(v) => setModuleFilter(v === ALL_MODULES ? '' : v)}
            >
              <SelectTrigger
                size="sm"
                className="w-44 text-xs [&>span]:truncate"
                aria-label={t('admin.roles.matrix.allModules')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_MODULES}>{t('admin.roles.matrix.allModules')}</SelectItem>
                {modulesList.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant={orphansOnly ? 'default' : 'outline'}
              size="sm"
              className="h-8 text-xs"
              onClick={() => setOrphansOnly((prev) => !prev)}
            >
              {t('admin.roles.matrix.orphansOnly')}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Hint content={t('admin.roles.actions.refresh')}>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => void refetch()}
                aria-label={t('admin.roles.actions.refresh')}
              >
                <RefreshCw className={cn(isFetching && 'animate-spin')} />
              </Button>
            </Hint>

            {canSyncPerms && (
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={syncing}
                onClick={() => runSync(undefined)}
              >
                <Sparkles />
                <span>
                  {syncing ? t('admin.roles.matrix.syncing') : t('admin.roles.matrix.syncBtn')}
                </span>
              </Button>
            )}
          </div>
        </div>

        <div className="max-h-[600px] overflow-auto">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader className="sticky top-0 z-20 bg-bg">
              <TableRow className="border-b border-border text-muted">
                <TableHead className="sticky left-0 z-30 min-w-64 border-r border-border bg-bg px-3 py-2.5 font-semibold">
                  {t('admin.roles.matrix.permissionCol')}
                </TableHead>
                {rolesList.map((role) => (
                  <TableHead
                    key={role.id}
                    className="min-w-24 px-2 py-2.5 text-center font-medium whitespace-nowrap"
                  >
                    <Hint content={role.code}>
                      <div className="mx-auto max-w-24 truncate text-fg">{role.name}</div>
                    </Hint>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={Math.max(rolesList.length + 1, 2)}
                    className="py-12 text-center text-xs text-muted"
                  >
                    {t('admin.roles.matrix.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.permissionId} className="hover:bg-panel-2/60">
                    <TableCell className="sticky left-0 z-10 border-r border-border bg-panel px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-2xs font-medium text-fg">{row.code}</span>
                        {row.isOrphaned && (
                          <span className="rounded bg-warn-bg px-1.5 py-0.5 text-2xs font-medium text-warn-fg">
                            {t('admin.roles.matrix.orphanBadge')}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-2xs text-muted">
                        {`${row.module} · ${row.name}`}
                      </div>
                    </TableCell>
                    {rolesList.map((role) => {
                      const granted = row.grantedRoleIds.includes(role.id);
                      return (
                        <TableCell key={role.id} className="px-2 py-2 text-center">
                          <button
                            type="button"
                            disabled={!canManageRoles || updatingPerm}
                            onClick={() => handleCellToggle(role.id, row.code, granted)}
                            aria-label={t('admin.roles.matrix.toggleGrant', {
                              perm: row.code,
                              role: role.name,
                            })}
                            className={cn(
                              'mx-auto flex size-6 items-center justify-center rounded-md border transition-colors',
                              granted
                                ? 'border-primary/40 bg-accent-soft text-primary'
                                : 'border-border bg-bg text-muted hover:border-border-strong',
                              (!canManageRoles || updatingPerm) && 'cursor-not-allowed opacity-60',
                            )}
                          >
                            {granted ? <Check className="size-3.5" /> : <Minus className="size-3" />}
                          </button>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
};
