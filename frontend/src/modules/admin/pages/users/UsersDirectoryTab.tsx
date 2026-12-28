import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Users,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { RelativeTime } from '@core/ui/blocks';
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
import { USER_STATUS } from '../../../users/enum/users.enum';
import type {
  OrganizationOptionSummary,
  RoleOptionSummary,
  UserItem,
} from '../../../users/types/users.types';
import { adminUsersApi } from '../../services/admin-users.api';
import { CreateUserDialog } from './CreateUserDialog';
import { UserDetailDrawer } from './UserDetailDrawer';
import { getUserInitials } from './user-helpers';
import { UserStatusPill } from './user-status-badge';

type StatusFilterKey = 'all' | 'active' | 'inactive' | 'locked' | 'archived';

const ALL_FILTER = '__all__';

function downloadBase64File(base64: string, fileName: string, mimeType: string): void {
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export const UsersDirectoryTab: React.FC = () => {
  const { t, locale } = useLocale();
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [searchText, setSearchText] = useState('');
  const deferredSearch = useDeferredValue(searchText);
  const [roleId, setRoleId] = useState<string>('');
  const [orgUnitId, setOrgUnitId] = useState<string>('');
  const [mfaFilter, setMfaFilter] = useState<'' | 'true' | 'false'>('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);

  const statusCode: number | '' =
    statusFilter === 'active'
      ? USER_STATUS.ACTIVE
      : statusFilter === 'inactive'
        ? USER_STATUS.INACTIVE
        : statusFilter === 'locked'
          ? USER_STATUS.LOCKED
          : '';

  const { data: usersRes, isFetching, refetch } = useLiveQuery(
    [
      'admin',
      'users',
      'list',
      statusFilter,
      deferredSearch,
      roleId,
      orgUnitId,
      mfaFilter,
      page,
    ],
    () =>
      adminUsersApi.listUsers({
        q: deferredSearch.trim() || undefined,
        status: statusCode,
        roleId: roleId ? Number(roleId) : '',
        organizationUnitId: orgUnitId ? Number(orgUnitId) : '',
        includeArchived: statusFilter === 'archived',
        mfaEnabled: mfaFilter,
        page,
        limit: 15,
      }),
  );

  const { data: roles = [] } = useLiveQuery<RoleOptionSummary[]>(
    ['admin', 'users', 'role-options'],
    adminUsersApi.listRoleOptions,
    { tier: 'static' },
  );

  const { data: organizations = [] } = useLiveQuery<OrganizationOptionSummary[]>(
    ['admin', 'users', 'org-options'],
    adminUsersApi.listOrganizationOptions,
    { tier: 'static' },
  );

  const { mutate: runExport, isPending: exporting } = useAppMutation({
    mutationFn: () =>
      adminUsersApi.exportUsers({
        q: deferredSearch.trim() || undefined,
        status: statusCode,
        roleId: roleId ? Number(roleId) : '',
        organizationUnitId: orgUnitId ? Number(orgUnitId) : '',
        includeArchived: statusFilter === 'archived',
        mfaEnabled: mfaFilter,
      }),
    success: false,
    onSuccess: (res) => {
      if (res.xlsxBase64) {
        downloadBase64File(res.xlsxBase64, res.fileName, res.contentType);
      }
      toast.success(t('admin.users.toast.exported'));
    },
  });

  const rows: readonly UserItem[] = useMemo(() => usersRes?.data ?? [], [usersRes]);
  const total = usersRes?.meta?.total ?? rows.length;
  const totalPages = Math.max(1, usersRes?.meta?.totalPages ?? Math.ceil(total / 15));

  const pageStats = useMemo(() => {
    let active = 0;
    let locked = 0;
    let mfa = 0;
    for (const u of rows) {
      if (u.status === USER_STATUS.ACTIVE) active += 1;
      if (u.status === USER_STATUS.LOCKED) locked += 1;
      if (u.mfaEnabled) mfa += 1;
    }
    return { active, locked, mfa };
  }, [rows]);

  const statusTabs: ReadonlyArray<{ key: StatusFilterKey; label: string }> = [
    { key: 'all', label: t('admin.users.filters.all') },
    { key: 'active', label: t('admin.users.filters.active') },
    { key: 'inactive', label: t('admin.users.filters.inactive') },
    { key: 'locked', label: t('admin.users.filters.locked') },
    { key: 'archived', label: t('admin.users.filters.archived') },
  ];

  return (
    <div className="space-y-4">
      {/* Compact 4-Tile KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-bento border border-border bg-panel p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.users.kpi.total')}</span>
            <Users className="size-4 text-muted" />
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-fg">
            {formatNumber(total, locale)}
          </div>
        </div>
        <div className="rounded-bento border border-border bg-panel p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.users.kpi.active')}</span>
            <span className="size-2 rounded-full bg-ok" />
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-pastel-mint-fg">
            {formatNumber(pageStats.active, locale)}
          </div>
        </div>
        <div className="rounded-bento border border-border bg-panel p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.users.kpi.locked')}</span>
            <Lock className="size-3.5 text-pastel-rose-fg" />
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-pastel-rose-fg">
            {formatNumber(pageStats.locked, locale)}
          </div>
        </div>
        <div className="rounded-bento border border-border bg-panel p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.users.kpi.mfa')}</span>
            <ShieldCheck className="size-3.5 text-pastel-sky-fg" />
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-fg">
            {formatNumber(pageStats.mfa, locale)}
          </div>
        </div>
      </div>

      {/* Main Bento Table Card */}
      <div className="overflow-hidden rounded-bento border border-border bg-panel shadow-sm">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border p-3.5">
          <div className="inline-flex overflow-x-auto rounded-lg border border-border bg-bg p-0.5 text-xs">
            {statusTabs.map((item) => {
              const active = statusFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(item.key);
                    setPage(1);
                  }}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors',
                    active ? 'bg-panel text-fg shadow-sm' : 'text-muted hover:text-fg',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(1);
              }}
              placeholder={t('admin.users.filters.searchPlaceholder')}
              className="h-8 w-44 text-xs sm:w-52"
            />

            <Select
              value={roleId || ALL_FILTER}
              onValueChange={(value) => {
                setRoleId(value === ALL_FILTER ? '' : value);
                setPage(1);
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-36 text-xs [&>span]:truncate"
                aria-label={t('admin.users.filters.allRoles')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>{t('admin.users.filters.allRoles')}</SelectItem>
                {roles.map((r) => (
                  <SelectItem key={r.id} value={String(r.id)}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={orgUnitId || ALL_FILTER}
              onValueChange={(value) => {
                setOrgUnitId(value === ALL_FILTER ? '' : value);
                setPage(1);
              }}
            >
              <SelectTrigger
                size="sm"
                className="hidden w-40 text-xs lg:inline-flex [&>span]:truncate"
                aria-label={t('admin.users.filters.allUnits')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>{t('admin.users.filters.allUnits')}</SelectItem>
                {organizations.map((org) => (
                  <SelectItem key={org.id} value={String(org.id)}>
                    {org.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={mfaFilter || ALL_FILTER}
              onValueChange={(value) => {
                setMfaFilter(value === ALL_FILTER ? '' : (value as 'true' | 'false'));
                setPage(1);
              }}
            >
              <SelectTrigger
                size="sm"
                className="hidden w-28 text-xs sm:inline-flex [&>span]:truncate"
                aria-label={t('admin.users.filters.allMfa')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>{t('admin.users.filters.allMfa')}</SelectItem>
                <SelectItem value="true">{t('admin.users.filters.mfaOn')}</SelectItem>
                <SelectItem value="false">{t('admin.users.filters.mfaOff')}</SelectItem>
              </SelectContent>
            </Select>

            <Hint content={t('admin.users.actions.refresh')}>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => void refetch()}
                aria-label={t('admin.users.actions.refresh')}
              >
                <RefreshCw className={cn(isFetching && 'animate-spin')} />
              </Button>
            </Hint>

            <Hint content={t('admin.users.actions.export')}>
              <Button
                variant="outline"
                size="icon-sm"
                disabled={exporting}
                onClick={() => runExport(undefined)}
                aria-label={t('admin.users.actions.export')}
              >
                <Download />
              </Button>
            </Hint>

            <Button variant="default" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus />
              <span>{t('admin.users.actions.create')}</span>
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-xs font-medium text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.users.table.user')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.users.table.unit')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.users.table.roles')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.users.table.status')}</TableHead>
                <TableHead className="px-3 py-2.5 text-center">{t('admin.users.table.mfa')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.users.table.lastLogin')}</TableHead>
                <TableHead className="px-3 py-2.5 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border text-xs">
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-12 text-center text-xs text-muted">
                    {t('admin.users.table.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((u) => {
                  const primaryOrg =
                    u.organizationUnits.find((o) => o.isPrimary) ?? u.organizationUnits[0];
                  const firstRole = u.roles[0];
                  const extraRoles = u.roles.length > 1 ? ` +${u.roles.length - 1}` : '';
                  const activeRow = selectedUserId === u.id;
                  return (
                    <TableRow
                      key={u.id}
                      onClick={() => setSelectedUserId(u.id)}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-panel-2',
                        activeRow && 'bg-accent-soft',
                      )}
                    >
                      <TableCell className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-panel-2 text-2xs font-semibold text-fg">
                            {getUserInitials(u.fullName || u.username)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-fg">
                              {u.fullName || u.username}
                            </div>
                            <div className="truncate text-2xs text-muted">{u.email}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-44 truncate px-3 py-3 text-fg-2">
                        {primaryOrg?.name ?? '-'}
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap">
                        {firstRole ? (
                          <Hint content={u.roles.map((r) => r.name).join(', ')}>
                            <span className="inline-block max-w-28 truncate rounded-md border border-border bg-bg px-2 py-0.5 text-2xs font-medium text-fg-2">
                              {`${firstRole.name}${extraRoles}`}
                            </span>
                          </Hint>
                        ) : (
                          <span className="text-muted">-</span>
                        )}
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap">
                        <UserStatusPill status={u.status} statusName={u.statusName} />
                      </TableCell>
                      <TableCell className="px-3 py-3 text-center">
                        <Hint
                          content={
                            u.mfaEnabled ? t('admin.overview.mfaOn') : t('admin.overview.mfaOff')
                          }
                        >
                          <span
                            className={cn(
                              'inline-flex',
                              u.mfaEnabled ? 'text-pastel-mint-fg' : 'text-muted',
                            )}
                          >
                            {u.mfaEnabled ? (
                              <ShieldCheck className="size-4" />
                            ) : (
                              <ShieldOff className="size-4" />
                            )}
                          </span>
                        </Hint>
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-muted">
                        {u.lastLoginAt ? <RelativeTime value={u.lastLoginAt} /> : '-'}
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right whitespace-nowrap">
                        <Hint content={t('admin.users.actions.detail')}>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedUserId(u.id);
                            }}
                            aria-label={t('admin.users.actions.detail')}
                          >
                            <Pencil />
                          </Button>
                        </Hint>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted tabular-nums">
          <span>
            {t('admin.users.table.showing', {
              shown: formatNumber(rows.length, locale),
              total: formatNumber(total, locale),
            })}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon-xs"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label={t('ui.action.showLess')}
            >
              <ChevronLeft />
            </Button>
            <span className="px-2 font-medium text-fg">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon-xs"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label={t('ui.action.showMore')}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </div>

      <CreateUserDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        roles={roles}
        organizations={organizations}
        onCreated={() => void refetch()}
      />

      <UserDetailDrawer
        userId={selectedUserId}
        open={selectedUserId !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedUserId(null);
        }}
        roles={roles}
        organizations={organizations}
        onUpdated={() => void refetch()}
      />
    </div>
  );
};
