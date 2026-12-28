import React, { useDeferredValue, useMemo, useState } from 'react';
import { ArrowRightLeft, Eye, Info, RefreshCw, UserCog } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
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
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminOrganizationsApi,
  type OrganizationMemberItem,
} from '../../services/admin-organizations.api';
import {
  OrgMemberDetailDrawer,
  TransferMemberDialog,
  UpdateManagersDialog,
} from './OrgMemberActionsModals';

const ALL_FILTER = '__all__';

export const OrgMembersDirectoryTab: React.FC = () => {
  const { t } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canReadMembers = hasPermission('organization-members.read');
  const canManageMembers = hasPermission('organization-members.manage');

  const [searchInput, setSearchInput] = useState('');
  const deferredSearch = useDeferredValue(searchInput);
  const [unitFilter, setUnitFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [detailUserId, setDetailUserId] = useState<number | null>(null);
  const [transferTarget, setTransferTarget] = useState<OrganizationMemberItem | null>(null);
  const [managersTarget, setManagersTarget] = useState<OrganizationMemberItem | null>(null);

  const { data: unitsData } = useLiveQuery(['admin', 'organizations', 'flat-units'], () =>
    adminOrganizationsApi.list(),
  );

  const queryFilter = useMemo(
    () => ({
      ...(deferredSearch.trim() ? { q: deferredSearch.trim() } : {}),
      ...(unitFilter ? { organizationUnitId: Number(unitFilter) } : {}),
      ...(statusFilter ? { status: Number(statusFilter) } : {}),
      limit: 100,
    }),
    [deferredSearch, unitFilter, statusFilter],
  );

  const {
    data: orgMembers,
    isFetching: fetchingMembers,
    refetch: refetchMembers,
  } = useLiveQuery(
    ['admin', 'organizations', 'members-dir', queryFilter],
    () => adminOrganizationsApi.listMembers(queryFilter),
    { enabled: canReadMembers },
  );

  const {
    data: fallbackUsersRes,
    isFetching: fetchingUsers,
    refetch: refetchUsers,
  } = useLiveQuery(
    ['admin', 'organizations', 'users-fallback', queryFilter],
    () => adminOrganizationsApi.listUsersForOrg(queryFilter),
    { enabled: !canReadMembers },
  );

  const rows: readonly OrganizationMemberItem[] = useMemo(() => {
    if (canReadMembers) return orgMembers ?? [];
    return (fallbackUsersRes?.data ?? []).map((u) => ({
      id: u.id,
      username: u.username,
      email: u.email,
      fullName: u.fullName,
      status: u.status,
      statusName: u.statusName,
      primaryOrganizationUnitId: u.primaryOrganizationUnitId,
      organizationUnits: u.organizationUnits,
      roles: u.roles,
    }));
  }, [canReadMembers, orgMembers, fallbackUsersRes]);

  const units = unitsData ?? [];
  const memberNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of rows) {
      map.set(r.id, r.fullName || r.username);
    }
    return map;
  }, [rows]);

  const refresh = () => {
    if (canReadMembers) void refetchMembers();
    else void refetchUsers();
  };

  return (
    <div className="space-y-4">
      {!canReadMembers && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-info-border bg-info-bg px-4 py-3 text-xs text-info-fg">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>{t('admin.organizations.members.fallbackNotice')}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t('admin.organizations.filters.memberSearchPlaceholder')}
              className="h-8 w-52 text-xs sm:w-64"
            />

            <Select
              value={unitFilter || ALL_FILTER}
              onValueChange={(v) => setUnitFilter(v === ALL_FILTER ? '' : v)}
            >
              <SelectTrigger
                size="sm"
                className="w-44 text-xs [&>span]:truncate"
                aria-label={t('admin.organizations.filters.allUnits')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>
                  {t('admin.organizations.filters.allUnits')}
                </SelectItem>
                {units.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.name}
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
                <SelectItem value="1">{t('admin.organizations.statuses.active')}</SelectItem>
                <SelectItem value="2">{t('admin.organizations.statuses.inactive')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Hint content={t('admin.organizations.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={refresh}
              aria-label={t('admin.organizations.actions.refresh')}
            >
              <RefreshCw className={cn((fetchingMembers || fetchingUsers) && 'animate-spin')} />
            </Button>
          </Hint>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.organizations.members.colMember')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.organizations.members.colUnit')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.organizations.members.colPosition')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.organizations.members.colStatus')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.organizations.members.colManager')}</TableHead>
                <TableHead className="px-3 py-2.5 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-xs text-muted">
                    {t('admin.organizations.members.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((m) => {
                  const primary =
                    m.organizationUnits.find((o) => o.isPrimary) ?? m.organizationUnits[0];
                  const extraUnits = Math.max(0, m.organizationUnits.length - 1);
                  const managerLabel = m.effectiveManagerId
                    ? memberNameMap.get(m.effectiveManagerId) ?? `#${m.effectiveManagerId}`
                    : '—';

                  return (
                    <TableRow key={m.id} className="hover:bg-panel-2">
                      <TableCell className="px-3 py-2.5">
                        <div className="font-semibold text-fg">{m.fullName || m.username}</div>
                        <div className="truncate text-2xs text-muted">{m.email ?? m.username}</div>
                      </TableCell>
                      <TableCell className="max-w-48 truncate px-3 py-2.5 text-fg-2">
                        {primary?.name ?? '—'}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {primary?.positionTitle && (
                            <span className="rounded-md bg-bg px-2 py-0.5 text-2xs text-fg-2">
                              {primary.positionTitle}
                            </span>
                          )}
                          {extraUnits > 0 && (
                            <span className="rounded-md bg-panel-2 px-2 py-0.5 text-2xs text-muted">
                              {t('admin.organizations.members.extraUnits', { count: extraUnits })}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <span className="rounded-full bg-panel-2 px-2.5 py-0.5 text-2xs font-medium text-fg-2">
                          {m.statusName ?? 'ACTIVE'}
                        </span>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-fg-2">{managerLabel}</TableCell>
                      <TableCell className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canReadMembers && (
                            <Hint content={t('admin.organizations.members.viewDetail')}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => setDetailUserId(m.id)}
                                aria-label={t('admin.organizations.members.viewDetail')}
                              >
                                <Eye />
                              </Button>
                            </Hint>
                          )}
                          {canManageMembers && (
                            <>
                              <Hint content={t('admin.organizations.members.transferBtn')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => setTransferTarget(m)}
                                  aria-label={t('admin.organizations.members.transferBtn')}
                                >
                                  <ArrowRightLeft />
                                </Button>
                              </Hint>
                              <Hint content={t('admin.organizations.members.managersBtn')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => setManagersTarget(m)}
                                  aria-label={t('admin.organizations.members.managersBtn')}
                                >
                                  <UserCog />
                                </Button>
                              </Hint>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <OrgMemberDetailDrawer
        userId={detailUserId}
        open={detailUserId !== null}
        onOpenChange={(open) => {
          if (!open) setDetailUserId(null);
        }}
      />

      <TransferMemberDialog
        open={transferTarget !== null}
        onOpenChange={(open) => {
          if (!open) setTransferTarget(null);
        }}
        member={transferTarget}
        units={units}
        onUpdated={refresh}
      />

      <UpdateManagersDialog
        open={managersTarget !== null}
        onOpenChange={(open) => {
          if (!open) setManagersTarget(null);
        }}
        member={managersTarget}
        allMembers={rows}
        onUpdated={refresh}
      />
    </div>
  );
};
