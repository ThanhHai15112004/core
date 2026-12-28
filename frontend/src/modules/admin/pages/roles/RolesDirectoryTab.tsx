import React, { useDeferredValue, useMemo, useState } from 'react';
import { Copy, Globe, KeyRound, Lock, Pencil, Plus, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { useLiveQuery } from '@core/data';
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
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { DATA_SCOPE, ROLE_STATUS } from '../../../roles/enum/roles.enum';
import type { RoleItem } from '../../../roles/types/roles.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminRolesApi } from '../../services/admin-roles.api';
import { DataScopePill, RoleStatusPill } from './role-badges';
import { DATA_SCOPE_OPTIONS, getRoleInitials } from './role-helpers';
import { RoleDetailDrawer } from './RoleDetailDrawer';
import { RoleFormDialog } from './RoleFormDialog';

type StatusFilter = 'all' | 'active' | 'inactive';

const ALL_SCOPES = '__all__';

export const RolesDirectoryTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManageRoles = hasPermission('roles.manage');

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [scopeFilter, setScopeFilter] = useState<string>('');
  const [searchInput, setSearchInput] = useState('');
  const deferredSearch = useDeferredValue(searchInput);

  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [cloneSource, setCloneSource] = useState<RoleItem | null>(null);

  const { data: roles, isFetching, refetch } = useLiveQuery(
    ['admin', 'roles', 'list'],
    () => adminRolesApi.listRoles(),
  );

  const list = useMemo(() => roles ?? [], [roles]);

  const stats = useMemo(() => {
    const activeCount = list.filter((r) => r.status === ROLE_STATUS.ACTIVE).length;
    const customCount = list.filter((r) => !r.isSystem).length;
    const allScopeCount = list.filter((r) => r.dataScope === DATA_SCOPE.ALL).length;
    return {
      total: list.length,
      activeCount,
      customCount,
      allScopeCount,
    };
  }, [list]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return list.filter((r) => {
      if (statusFilter === 'active' && r.status !== ROLE_STATUS.ACTIVE) return false;
      if (statusFilter === 'inactive' && r.status !== ROLE_STATUS.INACTIVE) return false;
      if (scopeFilter && String(r.dataScope) !== scopeFilter) return false;
      if (q) {
        return (
          r.name.toLowerCase().includes(q) ||
          r.code.toLowerCase().includes(q) ||
          (r.description ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [list, statusFilter, scopeFilter, deferredSearch]);

  const statusTabs: ReadonlyArray<{ id: StatusFilter; label: string }> = [
    { id: 'all', label: t('admin.roles.filters.all') },
    { id: 'active', label: t('admin.roles.filters.active') },
    { id: 'inactive', label: t('admin.roles.filters.inactive') },
  ];

  const openCreateModal = () => {
    setCloneSource(null);
    setFormOpen(true);
  };

  const openCloneModal = (role: RoleItem) => {
    setCloneSource(role);
    setFormOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* 4 Bento KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.kpi.totalRoles')}</span>
            <KeyRound className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(stats.total, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.kpi.activeRoles')}</span>
            <span className="size-2 rounded-full bg-ok" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-ok-fg tabular-nums">
            {formatNumber(stats.activeCount, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.kpi.customRoles')}</span>
            <ShieldCheck className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(stats.customCount, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.kpi.allScopeRoles')}</span>
            <Globe className="size-4 text-crit-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(stats.allScopeCount, locale)}
          </div>
        </div>
      </div>

      {/* Main Directory Table Card */}
      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="inline-flex items-center gap-1 rounded-xl bg-bg p-1">
            {statusTabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStatusFilter(item.id)}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                  statusFilter === item.id
                    ? 'bg-panel text-fg shadow-sm'
                    : 'text-muted hover:text-fg',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t('admin.roles.filters.searchPlaceholder')}
              className="h-8 w-44 text-xs sm:w-52"
            />

            <Select
              value={scopeFilter || ALL_SCOPES}
              onValueChange={(v) => setScopeFilter(v === ALL_SCOPES ? '' : v)}
            >
              <SelectTrigger
                size="sm"
                className="w-44 text-xs [&>span]:truncate"
                aria-label={t('admin.roles.filters.allScopes')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_SCOPES}>{t('admin.roles.filters.allScopes')}</SelectItem>
                {DATA_SCOPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.code} value={String(opt.code)}>
                    {t(`admin.roles.scope.${opt.i18nKey}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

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

            {canManageRoles && (
              <Button type="button" variant="default" size="sm" onClick={openCreateModal}>
                <Plus />
                <span>{t('admin.roles.actions.create')}</span>
              </Button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-xs font-medium text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.roles.table.role')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.table.scope')}</TableHead>
                <TableHead className="px-3 py-2.5 text-center">{t('admin.roles.table.permissions')}</TableHead>
                <TableHead className="px-3 py-2.5 text-center">{t('admin.roles.table.users')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.table.status')}</TableHead>
                <TableHead className="px-3 py-2.5 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border text-xs">
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-xs text-muted">
                    {t('admin.roles.table.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((r) => (
                  <TableRow
                    key={r.id}
                    onClick={() => setSelectedRoleId(r.id)}
                    className={cn(
                      'cursor-pointer transition-colors hover:bg-panel-2',
                      selectedRoleId === r.id && 'bg-accent-soft',
                    )}
                  >
                    <TableCell className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-panel-2 text-2xs font-semibold text-fg">
                          {getRoleInitials(r.name || r.code)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold text-fg">{r.name}</span>
                            {r.isSystem && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-panel-2 px-1.5 py-0.5 text-2xs text-muted">
                                <Lock className="size-2.5" />
                                <span>{t('admin.roles.table.systemBadge')}</span>
                              </span>
                            )}
                          </div>
                          <div className="truncate font-mono text-2xs text-muted">{r.code}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap">
                      <DataScopePill scope={r.dataScope} />
                    </TableCell>
                    <TableCell className="px-3 py-3 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded-md bg-bg px-2 py-0.5 text-2xs font-medium text-fg-2 tabular-nums">
                        <KeyRound className="size-3 text-muted" />
                        <span>{formatNumber(r.permissions.length, locale)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-3 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded-md bg-bg px-2 py-0.5 text-2xs font-medium text-fg-2 tabular-nums">
                        <Users className="size-3 text-muted" />
                        <span>{formatNumber(r.userCount, locale)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap">
                      <RoleStatusPill status={r.status} />
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canManageRoles && (
                          <Hint content={t('admin.roles.actions.clone')}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCloneModal(r);
                              }}
                              aria-label={t('admin.roles.actions.clone')}
                            >
                              <Copy />
                            </Button>
                          </Hint>
                        )}
                        <Hint content={t('admin.roles.actions.detail')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRoleId(r.id);
                            }}
                            aria-label={t('admin.roles.actions.detail')}
                          >
                            <Pencil />
                          </Button>
                        </Hint>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <RoleDetailDrawer
        roleId={selectedRoleId}
        open={selectedRoleId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedRoleId(null);
        }}
        onClone={(role) => openCloneModal(role)}
        onUpdated={() => void refetch()}
      />

      <RoleFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        sourceRole={cloneSource}
        onSaved={(saved) => {
          void refetch();
          setSelectedRoleId(saved.id);
        }}
      />
    </div>
  );
};
