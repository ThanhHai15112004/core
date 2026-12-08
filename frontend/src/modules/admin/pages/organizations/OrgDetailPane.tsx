import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  GitBranch,
  Lock,
  LockOpen,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { ConfirmDialog, RelativeTime } from '@core/ui/blocks';
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import { ORG_UNIT_STATUS } from '../../../organizations/enum/organizations.enum';
import type { OrganizationTreeNode } from '../../../organizations/types/organizations.types';
import type { UserItem } from '../../../users/types/users.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminOrganizationsApi } from '../../services/admin-organizations.api';
import { OrgStatusPill, OrgTypePill } from './org-badges';
import { ORG_STATUS_META, ORG_TYPE_META } from './org-helpers';

const NO_MANAGER = '__none__';

interface OrgDetailPaneProps {
  unit: OrganizationTreeNode | null;
  users: readonly UserItem[];
  onAddChild: (parentId: number) => void;
  onMoveClick: (unit: OrganizationTreeNode) => void;
  onChanged: () => void;
}

export const OrgDetailPane: React.FC<OrgDetailPaneProps> = ({
  unit,
  users,
  onAddChild,
  onMoveClick,
  onChanged,
}) => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission('organizations.manage');
  const canReadOrgMembers = hasPermission('organization-members.read');

  const [tab, setTab] = useState<'info' | 'members'>('info');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<number>(3);
  const [managerId, setManagerId] = useState<string>(NO_MANAGER);
  const [status, setStatus] = useState<1 | 2 | 3>(1);
  const [description, setDescription] = useState('');

  const [confirmLockOpen, setConfirmLockOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!unit) return;
    setCode(unit.code);
    setName(unit.name);
    setType(unit.type);
    setManagerId(unit.managerId ? String(unit.managerId) : NO_MANAGER);
    setStatus(unit.status);
    setDescription(unit.description ?? '');
  }, [unit]);

  const { data: orgMembers } = useLiveQuery(
    ['admin', 'organizations', 'unit-members', unit?.id ?? 0],
    () => adminOrganizationsApi.listMembers({ organizationUnitId: unit!.id, limit: 100 }),
    { enabled: unit !== null && tab === 'members' && canReadOrgMembers, keepPrevious: false },
  );

  const { data: fallbackUsersRes } = useLiveQuery(
    ['admin', 'organizations', 'unit-users-fallback', unit?.id ?? 0],
    () => adminOrganizationsApi.listUsersForOrg({ organizationUnitId: unit!.id, limit: 100 }),
    { enabled: unit !== null && tab === 'members' && !canReadOrgMembers, keepPrevious: false },
  );

  const displayMembers = useMemo(() => {
    if (canReadOrgMembers) {
      return (orgMembers ?? []).map((m) => {
        const match = m.organizationUnits.find((ou) => ou.organizationUnitId === unit?.id);
        return {
          id: m.id,
          fullName: m.fullName || m.username,
          email: m.email ?? '',
          positionTitle: match?.positionTitle ?? null,
          isPrimary: match?.isPrimary ?? m.primaryOrganizationUnitId === unit?.id,
        };
      });
    }
    return (fallbackUsersRes?.data ?? []).map((u) => {
      const match = u.organizationUnits.find((ou) => ou.organizationUnitId === unit?.id);
      return {
        id: u.id,
        fullName: u.fullName || u.username,
        email: u.email,
        positionTitle: match?.positionTitle ?? null,
        isPrimary: match?.isPrimary ?? u.primaryOrganizationUnitId === unit?.id,
      };
    });
  }, [canReadOrgMembers, orgMembers, fallbackUsersRes, unit?.id]);

  const { mutate: saveUnit, isPending: saving } = useAppMutation({
    mutationFn: () =>
      adminOrganizationsApi.update(unit!.id, {
        code: code.trim(),
        name: name.trim(),
        type,
        managerId: managerId === NO_MANAGER ? null : Number(managerId),
        status,
        description: description.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.organizations.toast.updated'));
      onChanged();
    },
  });

  const { mutate: toggleLock, isPending: togglingLock } = useAppMutation({
    mutationFn: () =>
      unit!.status === ORG_UNIT_STATUS.ACTIVE
        ? adminOrganizationsApi.lockUnit(unit!.id)
        : adminOrganizationsApi.unlockUnit(unit!.id),
    success: false,
    onSuccess: () => {
      toast.success(
        t(
          unit?.status === ORG_UNIT_STATUS.ACTIVE
            ? 'admin.organizations.toast.locked'
            : 'admin.organizations.toast.unlocked',
        ),
      );
      setConfirmLockOpen(false);
      onChanged();
    },
  });

  const { mutate: deleteUnit, isPending: deleting } = useAppMutation({
    mutationFn: () => adminOrganizationsApi.remove(unit!.id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.organizations.toast.deleted'));
      setConfirmDeleteOpen(false);
      onChanged();
    },
  });

  if (!unit) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-panel p-8 text-center text-xs text-muted">
        <Building2 className="size-8 text-muted" />
        <span>{t('admin.organizations.detail.selectPrompt')}</span>
      </div>
    );
  }

  const isLocked = unit.status !== ORG_UNIT_STATUS.ACTIVE;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-panel">
      {/* Header */}
      <div className="border-b border-border px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-fg">{unit.name}</h2>
              <OrgTypePill type={unit.type} />
              <OrgStatusPill status={unit.status} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-2xs text-muted">
              <span>{unit.code}</span>
              <span>{'·'}</span>
              <span className="truncate">{unit.path}</span>
            </div>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button type="button" variant="outline" size="sm" onClick={() => onAddChild(unit.id)}>
                <Plus />
                <span>{t('admin.organizations.tree.addChild')}</span>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => onMoveClick(unit)}>
                <ArrowRightLeft />
                <span>{t('admin.organizations.actions.move')}</span>
              </Button>
              {isLocked ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={togglingLock}
                  onClick={() => toggleLock(undefined)}
                >
                  <LockOpen />
                  <span>{t('admin.organizations.actions.unlock')}</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmLockOpen(true)}
                >
                  <Lock />
                  <span>{t('admin.organizations.actions.lock')}</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-crit-fg"
                disabled={unit.childrenCount > 0}
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 />
                <span>{t('admin.organizations.actions.delete')}</span>
              </Button>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center gap-5 border-b border-border/70">
          {(
            [
              { id: 'info', label: t('admin.organizations.detail.tabInfo') },
              { id: 'members', label: t('admin.organizations.detail.tabMembers') },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'border-b-2 pb-2 text-xs font-medium transition-colors',
                tab === item.id
                  ? 'border-primary font-semibold text-fg'
                  : 'border-transparent text-muted hover:text-fg',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="p-5">
        {tab === 'info' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-border bg-bg p-3">
                <div className="text-2xs text-muted">
                  {t('admin.organizations.detail.depthLabel')}
                </div>
                <div className="mt-1 text-sm font-semibold text-fg tabular-nums">
                  {formatNumber(unit.depth, locale)}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-bg p-3">
                <div className="text-2xs text-muted">
                  {t('admin.organizations.detail.directChildren')}
                </div>
                <div className="mt-1 text-sm font-semibold text-fg tabular-nums">
                  {formatNumber(unit.childrenCount, locale)}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-bg p-3">
                <div className="text-2xs text-muted">
                  {t('admin.organizations.detail.totalDescendants')}
                </div>
                <div className="mt-1 text-sm font-semibold text-fg tabular-nums">
                  {formatNumber(unit.descendantCount, locale)}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-bg p-3">
                <div className="text-2xs text-muted">
                  {t('admin.organizations.detail.updatedAt')}
                </div>
                <div className="mt-1 text-xs font-medium text-fg">
                  <RelativeTime value={unit.updatedAt} />
                </div>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!code.trim() || !name.trim()) return;
                saveUnit(undefined);
              }}
              className="space-y-3.5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.organizations.detail.code')}
                  </label>
                  <Input
                    required
                    disabled={!canManage}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.organizations.detail.name')}
                  </label>
                  <Input
                    required
                    disabled={!canManage}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.organizations.detail.type')}
                  </label>
                  <Select
                    disabled={!canManage}
                    value={String(type)}
                    onValueChange={(v) => setType(Number(v))}
                  >
                    <SelectTrigger className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ORG_TYPE_META.map((opt) => (
                        <SelectItem key={opt.code} value={String(opt.code)}>
                          {t(`admin.organizations.types.${opt.i18nKey}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.organizations.detail.status')}
                  </label>
                  <Select
                    disabled={!canManage}
                    value={String(status)}
                    onValueChange={(v) => setStatus(Number(v) as 1 | 2 | 3)}
                  >
                    <SelectTrigger className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ORG_STATUS_META.map((opt) => (
                        <SelectItem key={opt.code} value={String(opt.code)}>
                          {t(`admin.organizations.statuses.${opt.i18nKey}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.organizations.detail.manager')}
                  </label>
                  <Select
                    disabled={!canManage}
                    value={managerId}
                    onValueChange={setManagerId}
                  >
                    <SelectTrigger className="w-full text-xs [&>span]:truncate">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_MANAGER}>
                        {t('admin.organizations.detail.noManager')}
                      </SelectItem>
                      {users.map((u) => (
                        <SelectItem key={u.id} value={String(u.id)}>
                          {u.fullName || u.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.organizations.detail.description')}
                </label>
                <Input
                  disabled={!canManage}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('admin.organizations.detail.descriptionPlaceholder')}
                />
              </div>

              {canManage && (
                <div className="flex justify-end pt-1">
                  <Button type="submit" variant="primary" disabled={saving}>
                    <GitBranch className="size-3.5" />
                    <span>{t('admin.organizations.actions.save')}</span>
                  </Button>
                </div>
              )}
            </form>
          </div>
        )}

        {tab === 'members' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>
                {t('admin.organizations.detail.unitMembersCount', { count: displayMembers.length })}
              </span>
            </div>

            {displayMembers.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-12 text-xs text-muted">
                <Users className="size-6 text-muted" />
                <span>{t('admin.organizations.detail.emptyMembers')}</span>
              </div>
            ) : (
              <div className="space-y-2">
                {displayMembers.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-fg">{m.fullName}</div>
                      <div className="truncate text-2xs text-muted">{m.email}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {m.positionTitle && (
                        <span className="rounded-md bg-panel px-2 py-0.5 text-2xs text-fg-2">
                          {m.positionTitle}
                        </span>
                      )}
                      {m.isPrimary && (
                        <span className="rounded-full bg-pastel-mint-bg px-2 py-0.5 text-2xs font-medium text-pastel-mint-fg">
                          {t('admin.organizations.detail.primaryBadge')}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmLockOpen}
        onOpenChange={setConfirmLockOpen}
        title={t('admin.organizations.confirm.lockTitle', { name: unit.name })}
        description={t('admin.organizations.confirm.lockDesc')}
        confirmLabel={t('admin.organizations.actions.lock')}
        tone="danger"
        loading={togglingLock}
        onConfirm={() => toggleLock(undefined)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title={t('admin.organizations.confirm.deleteTitle', { name: unit.name })}
        description={t('admin.organizations.confirm.deleteDesc')}
        confirmLabel={t('admin.organizations.actions.delete')}
        tone="danger"
        loading={deleting}
        onConfirm={() => deleteUnit(undefined)}
      />
    </div>
  );
};
