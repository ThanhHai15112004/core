import React, { useEffect, useMemo, useState } from 'react';
import { Copy, KeyRound, Lock, ShieldCheck, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { ConfirmDialog, RelativeTime } from '@core/ui/blocks';
import {
  Button,
  Hint,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Switch,
} from '@core/ui/primitives';
import { type DataScopeCode, ROLE_STATUS } from '../../../roles/enum/roles.enum';
import type { RoleItem } from '../../../roles/types/roles.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminRolesApi } from '../../services/admin-roles.api';
import { DataScopePill, RoleStatusPill } from './role-badges';
import { DATA_SCOPE_OPTIONS, getRoleInitials } from './role-helpers';

type DrawerTabId = 'info' | 'permissions' | 'users';

interface RoleDetailDrawerProps {
  roleId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClone: (role: RoleItem) => void;
  onUpdated: () => void;
}

export const RoleDetailDrawer: React.FC<RoleDetailDrawerProps> = ({
  roleId,
  open,
  onOpenChange,
  onClone,
  onUpdated,
}) => {
  const { t } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManageRoles = hasPermission('roles.manage');
  const [tab, setTab] = useState<DrawerTabId>('info');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dataScope, setDataScope] = useState<DataScopeCode>(4);
  const [active, setActive] = useState(true);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [permQuery, setPermQuery] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const { data: role, refetch: refetchRole } = useLiveQuery(
    ['admin', 'roles', 'detail', roleId],
    () => adminRolesApi.getRoleById(roleId!),
    { enabled: open && roleId !== null, keepPrevious: false },
  );

  const { data: permGroups } = useLiveQuery(
    ['admin', 'roles', 'grouped-perms'],
    () => adminRolesApi.listPermissionsGrouped(),
    { enabled: open && tab === 'permissions' },
  );

  const { data: assignedUsers } = useLiveQuery(
    ['admin', 'roles', 'assigned-users', roleId],
    () => adminRolesApi.listAssignedUsers(roleId!),
    { enabled: open && roleId !== null && tab === 'users', keepPrevious: false },
  );

  useEffect(() => {
    if (!role) return;
    setName(role.name);
    setDescription(role.description ?? '');
    setDataScope(role.dataScope);
    setActive(role.status === ROLE_STATUS.ACTIVE);
    setSelectedPerms([...role.permissions]);
  }, [role]);

  const filteredGroups = useMemo(() => {
    const groups = permGroups ?? [];
    const q = permQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        permissions: g.permissions.filter(
          (p) => p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q),
        ),
      }))
      .filter((g) => g.permissions.length > 0);
  }, [permGroups, permQuery]);

  const { mutate: saveInfo, isPending: savingInfo } = useAppMutation({
    mutationFn: () =>
      adminRolesApi.updateRole(roleId!, {
        name: name.trim(),
        description: description.trim() || null,
        dataScope,
        status: active ? ROLE_STATUS.ACTIVE : ROLE_STATUS.INACTIVE,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.roleUpdated'));
      void refetchRole();
      onUpdated();
    },
  });

  const { mutate: savePermissions, isPending: savingPerms } = useAppMutation({
    mutationFn: () => adminRolesApi.setRolePermissions(roleId!, selectedPerms),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.permsUpdated'));
      void refetchRole();
      onUpdated();
    },
  });

  const { mutate: removeRole, isPending: deletingRole } = useAppMutation({
    mutationFn: () => adminRolesApi.deleteRole(roleId!),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.roleDeleted'));
      setConfirmDeleteOpen(false);
      onOpenChange(false);
      onUpdated();
    },
  });

  const togglePermCode = (code: string) => {
    setSelectedPerms((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  };

  const toggleModuleGroup = (codes: readonly string[]) => {
    const allSelected = codes.every((c) => selectedPerms.includes(c));
    setSelectedPerms((prev) => {
      if (allSelected) {
        return prev.filter((c) => !codes.includes(c));
      }
      const next = new Set(prev);
      for (const c of codes) next.add(c);
      return Array.from(next);
    });
  };

  const deleteReason = role?.isSystem
    ? t('admin.roles.drawer.deleteDisabledSystem')
    : role && role.userCount > 0
      ? t('admin.roles.drawer.deleteDisabledInUse', { count: role.userCount })
      : null;

  const drawerTabs: ReadonlyArray<{ id: DrawerTabId; label: string }> = [
    { id: 'info', label: t('admin.roles.drawer.tabInfo') },
    { id: 'permissions', label: t('admin.roles.drawer.tabPermissions') },
    { id: 'users', label: t('admin.roles.drawer.tabUsers') },
  ];

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[740px]">
          <div className="border-b border-border px-6 py-4 pr-12">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-xs font-semibold text-accent-soft-fg">
                  {getRoleInitials(role?.name ?? role?.code ?? 'RL')}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <SheetTitle className="truncate text-base font-semibold text-fg">
                      {role?.name ?? t('admin.roles.drawer.titleFallback')}
                    </SheetTitle>
                    {role?.isSystem && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-panel-2 px-2 py-0.5 text-2xs font-medium text-muted">
                        <Lock className="size-3" />
                        <span>{t('admin.roles.table.systemBadge')}</span>
                      </span>
                    )}
                    {role && <DataScopePill scope={role.dataScope} />}
                    {role && <RoleStatusPill status={role.status} />}
                  </div>
                  <SheetDescription className="mt-0.5 flex items-center gap-2 font-mono text-xs text-muted">
                    <span>{role?.code ?? ''}</span>
                  </SheetDescription>
                </div>
              </div>

              {role && canManageRoles && (
                <Hint content={t('admin.roles.actions.clone')}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onClone(role)}
                  >
                    <Copy />
                    <span>{t('admin.roles.actions.clone')}</span>
                  </Button>
                </Hint>
              )}
            </div>

            <div className="mt-4 flex items-center gap-4 border-b border-border/70">
              {drawerTabs.map((item) => (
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

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {tab === 'info' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveInfo(undefined);
                }}
                className="space-y-5"
              >
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.form.name')}
                  </label>
                  <Input
                    required
                    disabled={!canManageRoles}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.form.description')}
                  </label>
                  <Input
                    disabled={!canManageRoles}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t('admin.roles.form.descriptionPlaceholder')}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.form.dataScope')}
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {DATA_SCOPE_OPTIONS.map((opt) => {
                      const activeScope = dataScope === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          disabled={!canManageRoles}
                          onClick={() => setDataScope(opt.code)}
                          className={cn(
                            'rounded-xl border p-3 text-left transition-colors',
                            activeScope
                              ? 'border-primary bg-accent-soft/60'
                              : 'border-border bg-bg hover:border-border-strong',
                          )}
                        >
                          <div className="text-xs font-semibold text-fg">
                            {t(`admin.roles.scope.${opt.i18nKey}`)}
                          </div>
                          <div className="mt-1 text-2xs text-muted">
                            {t(`admin.roles.scope.${opt.descKey}`)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-4 py-3">
                  <span className="text-xs font-medium text-fg-2">
                    {t('admin.roles.form.statusActive')}
                  </span>
                  <Switch
                    checked={active}
                    disabled={!canManageRoles || role?.isSystem}
                    onCheckedChange={setActive}
                  />
                </div>

                {canManageRoles && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <Hint content={deleteReason ?? t('admin.roles.actions.delete')}>
                      <span>
                        <Button
                          type="button"
                          variant="outline"
                          className="text-crit-fg"
                          disabled={Boolean(deleteReason)}
                          onClick={() => setConfirmDeleteOpen(true)}
                        >
                          <Trash2 />
                          <span>{t('admin.roles.actions.delete')}</span>
                        </Button>
                      </span>
                    </Hint>

                    <Button type="submit" variant="primary" disabled={savingInfo}>
                      {t('admin.roles.actions.save')}
                    </Button>
                  </div>
                )}
              </form>
            )}

            {tab === 'permissions' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Input
                    value={permQuery}
                    onChange={(e) => setPermQuery(e.target.value)}
                    placeholder={t('admin.roles.drawer.searchPerms')}
                    className="h-8 w-full text-xs sm:w-64"
                  />
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-panel-2 px-2.5 py-1 text-2xs font-medium text-fg">
                      <KeyRound className="size-3" />
                      <span>
                        {t('admin.roles.drawer.selectedPerms', { count: selectedPerms.length })}
                      </span>
                    </span>
                    {canManageRoles && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={savingPerms}
                        onClick={() => savePermissions(undefined)}
                      >
                        {t('admin.roles.drawer.savePerms')}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  {filteredGroups.map((group) => {
                    const codes = group.permissions.map((p) => p.code);
                    const allChecked =
                      codes.length > 0 && codes.every((code) => selectedPerms.includes(code));
                    return (
                      <div
                        key={`${group.module}-${group.featureGroup}`}
                        className="rounded-xl border border-border bg-bg p-3.5"
                      >
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="size-3.5 text-primary" />
                            <span className="text-xs font-semibold text-fg">
                              {group.moduleDisplayName || group.module}
                            </span>
                            <span className="rounded bg-panel-2 px-1.5 py-0.5 font-mono text-2xs text-muted">
                              {group.featureGroup}
                            </span>
                          </div>
                          {canManageRoles && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-2xs"
                              onClick={() => toggleModuleGroup(codes)}
                            >
                              {allChecked
                                ? t('admin.roles.drawer.clearAll')
                                : t('admin.roles.drawer.selectAll')}
                            </Button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {group.permissions.map((perm) => {
                            const checked = selectedPerms.includes(perm.code);
                            return (
                              <label
                                key={perm.id}
                                className={cn(
                                  'flex cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 text-xs transition-colors',
                                  checked
                                    ? 'border-primary/40 bg-accent-soft/40'
                                    : 'border-border bg-panel hover:border-border-strong',
                                )}
                              >
                                <input
                                  type="checkbox"
                                  disabled={!canManageRoles}
                                  checked={checked}
                                  onChange={() => togglePermCode(perm.code)}
                                  className="mt-0.5 size-3.5 accent-primary"
                                />
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-fg">{perm.name}</div>
                                  <div className="truncate font-mono text-2xs text-muted">
                                    {perm.code}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'users' && (
              <div className="space-y-2.5">
                {!assignedUsers || assignedUsers.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-12 text-xs text-muted">
                    <Users className="size-6 text-muted" />
                    <span>{t('admin.roles.drawer.emptyUsers')}</span>
                  </div>
                ) : (
                  assignedUsers.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-fg">
                          {u.fullName || u.username}
                        </div>
                        <div className="truncate text-2xs text-muted">{u.email}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-full bg-panel-2 px-2 py-0.5 text-2xs text-fg-2">
                          {u.statusName}
                        </span>
                        <RelativeTime value={u.assignedAt} className="text-2xs text-muted" />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title={t('admin.roles.drawer.deleteTitle', { name: role?.name ?? '' })}
        description={t('admin.roles.drawer.deleteDesc')}
        confirmLabel={t('admin.roles.actions.delete')}
        tone="danger"
        loading={deletingRole}
        onConfirm={() => removeRole(undefined)}
      />
    </>
  );
};
