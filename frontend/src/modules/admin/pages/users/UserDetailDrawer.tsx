import React, { useEffect, useState } from 'react';
import {
  Archive,
  Building2,
  KeyRound,
  Lock,
  LockOpen,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { ConfirmDialog, CopyButton, RelativeTime } from '@core/ui/blocks';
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
import {
  COMMON_USER_TIMEZONES,
  SUPPORTED_USER_LOCALES,
  USER_STATUS,
} from '../../../users/enum/users.enum';
import type {
  OrganizationOptionSummary,
  RoleOptionSummary,
  UserItem,
  UserOrganizationAssignmentInput,
} from '../../../users/types/users.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminUsersApi } from '../../services/admin-users.api';
import { getUserInitials } from './user-helpers';
import { UserStatusPill } from './user-status-badge';

type DrawerTabId = 'profile' | 'access' | 'credentials' | 'mfa' | 'sessions';

interface UserDetailDrawerProps {
  userId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: readonly RoleOptionSummary[];
  organizations: readonly OrganizationOptionSummary[];
  onUpdated: () => void;
}

export const UserDetailDrawer: React.FC<UserDetailDrawerProps> = ({
  userId,
  open,
  onOpenChange,
  roles,
  organizations,
  onUpdated,
}) => {
  const { t } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canReadOrgMembers = hasPermission('organization-members.read');
  const [tab, setTab] = useState<DrawerTabId>('profile');

  // Profile form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLocale, setPreferredLocale] = useState('vi');
  const [preferredTimezone, setPreferredTimezone] = useState('Asia/Ho_Chi_Minh');

  // Access form state
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [orgAssignments, setOrgAssignments] = useState<UserOrganizationAssignmentInput[]>([]);

  // Credentials & Lock state
  const [useSuggestedPwd, setUseSuggestedPwd] = useState(true);
  const [manualPassword, setManualPassword] = useState('');
  const [revokeOnPwdReset, setRevokeOnPwdReset] = useState(true);
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
  const [lockReason, setLockReason] = useState('');

  // MFA reset state
  const [mfaReason, setMfaReason] = useState('');
  const [mfaRef, setMfaRef] = useState('');
  const [revokeOnMfaReset, setRevokeOnMfaReset] = useState(true);

  // Confirm dialogs
  const [confirmRevokeOpen, setConfirmRevokeOpen] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);

  const { data: user, refetch: refetchDetail } = useLiveQuery(
    ['admin', 'users', 'detail', userId],
    () => adminUsersApi.getUserById(userId!),
    { enabled: open && userId !== null, keepPrevious: false },
  );

  const { data: subordinates } = useLiveQuery(
    ['admin', 'users', 'subordinates', userId],
    () => adminUsersApi.getSubordinates(userId!),
    { enabled: open && userId !== null && tab === 'access' && canReadOrgMembers, keepPrevious: false },
  );

  const { data: orgHistory } = useLiveQuery(
    ['admin', 'users', 'org-history', userId],
    () => adminUsersApi.getOrganizationHistory(userId!),
    { enabled: open && userId !== null && tab === 'access' && canReadOrgMembers, keepPrevious: false },
  );

  const { data: loginHistory } = useLiveQuery(
    ['admin', 'users', 'login-history', userId],
    () => adminUsersApi.getUserLoginHistory(userId!, 30),
    { enabled: open && userId !== null && tab === 'sessions', keepPrevious: false },
  );

  const { data: statusHistory } = useLiveQuery(
    ['admin', 'users', 'status-history', userId],
    () => adminUsersApi.getStatusHistory(userId!),
    { enabled: open && userId !== null && tab === 'sessions', keepPrevious: false },
  );

  useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName ?? '');
    setLastName(user.lastName ?? '');
    setFullName(user.fullName ?? '');
    setEmail(user.email ?? '');
    setPhone(user.phone ?? '');
    setPreferredLocale(user.preferredLocale ?? 'vi');
    setPreferredTimezone(user.preferredTimezone ?? 'Asia/Ho_Chi_Minh');
    setSelectedRoleIds(user.roles.map((r) => r.roleId));
    setOrgAssignments(
      user.organizationUnits.map((u) => ({
        organizationUnitId: u.organizationUnitId,
        isPrimary: u.isPrimary,
        positionTitle: u.positionTitle ?? null,
      })),
    );
    setGeneratedPassword(null);
    setLockReason('');
    setMfaReason('');
    setMfaRef('');
  }, [user]);

  const syncAfterChange = (msgKey: string) => {
    toast.success(t(msgKey));
    void refetchDetail();
    onUpdated();
  };

  const { mutate: saveProfile, isPending: savingProfile } = useAppMutation({
    mutationFn: () =>
      adminUsersApi.updateUser(userId!, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        preferredLocale,
        preferredTimezone,
      }),
    success: false,
    onSuccess: () => syncAfterChange('admin.users.toast.saved'),
  });

  const { mutate: saveRoles, isPending: savingRoles } = useAppMutation({
    mutationFn: () => adminUsersApi.assignRoles(userId!, selectedRoleIds),
    success: false,
    onSuccess: () => syncAfterChange('admin.users.toast.rolesUpdated'),
  });

  const { mutate: saveOrgs, isPending: savingOrgs } = useAppMutation({
    mutationFn: () => adminUsersApi.assignOrganizations(userId!, orgAssignments),
    success: false,
    onSuccess: () => syncAfterChange('admin.users.toast.orgsUpdated'),
  });

  const { mutate: runLifecycle, isPending: togglingLifecycle } = useAppMutation({
    mutationFn: async (action: 'unlock' | 'activate' | 'deactivate' | 'restore') => {
      if (action === 'unlock') return adminUsersApi.unlockUser(userId!);
      if (action === 'activate') return adminUsersApi.activateUser(userId!);
      if (action === 'deactivate') return adminUsersApi.deactivateUser(userId!);
      return adminUsersApi.restoreUser(userId!);
    },
    success: false,
    onSuccess: (_, action) => {
      const map = {
        unlock: 'admin.users.toast.unlocked',
        activate: 'admin.users.toast.activated',
        deactivate: 'admin.users.toast.deactivated',
        restore: 'admin.users.toast.restored',
      } as const;
      syncAfterChange(map[action]);
    },
  });

  const { mutate: lockAccount, isPending: locking } = useAppMutation({
    mutationFn: () => adminUsersApi.lockUser(userId!, { reason: lockReason.trim() }),
    success: false,
    onSuccess: () => {
      setLockReason('');
      syncAfterChange('admin.users.toast.locked');
    },
  });

  const { mutate: archiveAccount, isPending: archiving } = useAppMutation({
    mutationFn: () => adminUsersApi.archiveUser(userId!),
    success: false,
    onSuccess: () => {
      setConfirmArchiveOpen(false);
      syncAfterChange('admin.users.toast.archived');
    },
  });

  const { mutate: resetPassword, isPending: resettingPwd } = useAppMutation({
    mutationFn: () =>
      adminUsersApi.adminResetPassword(userId!, {
        useSuggestedPassword: useSuggestedPwd,
        ...(!useSuggestedPwd && manualPassword ? { newPassword: manualPassword } : {}),
        revokeSessions: revokeOnPwdReset,
      }),
    success: false,
    onSuccess: (res) => {
      setGeneratedPassword(res.generatedPassword ?? null);
      setManualPassword('');
      syncAfterChange('admin.users.toast.passwordReset');
    },
  });

  const { mutate: resetMfa, isPending: resettingMfa } = useAppMutation({
    mutationFn: () =>
      adminUsersApi.adminResetUserMfa(userId!, {
        reason: mfaReason.trim(),
        ...(mfaRef.trim() ? { verificationReference: mfaRef.trim() } : {}),
        revokeSessions: revokeOnMfaReset,
      }),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.users.drawer.mfaResetDone', {
          sessions: res.revokedSessionsCount,
          devices: res.revokedTrustedDevicesCount,
        }),
      );
      setMfaReason('');
      setMfaRef('');
      void refetchDetail();
      onUpdated();
    },
  });

  const { mutate: revokeAllSessions, isPending: revokingSessions } = useAppMutation({
    mutationFn: () => adminUsersApi.revokeAllUserSessions(userId!),
    success: false,
    onSuccess: () => {
      setConfirmRevokeOpen(false);
      syncAfterChange('admin.users.toast.sessionsRevoked');
    },
  });

  const toggleRole = (roleId: number) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  };

  const addOrgAssignment = () => {
    const usedIds = new Set(orgAssignments.map((o) => o.organizationUnitId));
    const candidate = organizations.find((o) => !usedIds.has(o.id));
    if (!candidate) return;
    setOrgAssignments((prev) => [
      ...prev,
      { organizationUnitId: candidate.id, isPrimary: prev.length === 0, positionTitle: null },
    ]);
  };

  const renderHeaderActions = (current: UserItem) => (
    <div className="flex flex-wrap items-center gap-1.5">
      {current.status === USER_STATUS.LOCKED && (
        <Hint content={t('admin.users.actions.unlock')}>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={togglingLifecycle}
            onClick={() => runLifecycle('unlock')}
            aria-label={t('admin.users.actions.unlock')}
          >
            <LockOpen />
          </Button>
        </Hint>
      )}
      {current.status === USER_STATUS.INACTIVE && (
        <Hint content={t('admin.users.actions.activate')}>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={togglingLifecycle}
            onClick={() => runLifecycle('activate')}
            aria-label={t('admin.users.actions.activate')}
          >
            <UserCheck />
          </Button>
        </Hint>
      )}
      {current.status === USER_STATUS.ACTIVE && (
        <Hint content={t('admin.users.actions.deactivate')}>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={togglingLifecycle}
            onClick={() => runLifecycle('deactivate')}
            aria-label={t('admin.users.actions.deactivate')}
          >
            <UserX />
          </Button>
        </Hint>
      )}
      {current.isArchived ? (
        <Hint content={t('admin.users.actions.restore')}>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={togglingLifecycle}
            onClick={() => runLifecycle('restore')}
            aria-label={t('admin.users.actions.restore')}
          >
            <RotateCcw />
          </Button>
        </Hint>
      ) : (
        <Hint content={t('admin.users.actions.archive')}>
          <Button
            variant="danger-outline"
            size="icon-sm"
            onClick={() => setConfirmArchiveOpen(true)}
            aria-label={t('admin.users.actions.archive')}
          >
            <Archive />
          </Button>
        </Hint>
      )}
    </div>
  );

  const tabs: ReadonlyArray<{ id: DrawerTabId; label: string }> = [
    { id: 'profile', label: t('admin.users.drawer.tabs.profile') },
    { id: 'access', label: t('admin.users.drawer.tabs.access') },
    { id: 'credentials', label: t('admin.users.drawer.tabs.credentials') },
    { id: 'mfa', label: t('admin.users.drawer.tabs.mfa') },
    { id: 'sessions', label: t('admin.users.drawer.tabs.sessions') },
  ];

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" width="lg" className="p-0">
          <SheetTitle className="sr-only">{t('admin.users.drawer.title')}</SheetTitle>
          <SheetDescription className="sr-only">{t('admin.users.drawer.title')}</SheetDescription>

          {user && (
            <div className="flex h-full min-h-0 flex-col">
              {/* Drawer Header */}
              <div className="border-b border-border px-5 pt-5 pb-3 pr-11">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent-soft-fg">
                      {getUserInitials(user.fullName || user.username)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-base font-semibold text-fg">
                          {user.fullName || user.username}
                        </span>
                        <UserStatusPill status={user.status} statusName={user.statusName} />
                      </div>
                      <div className="truncate text-xs text-muted">{user.email}</div>
                    </div>
                  </div>
                  {renderHeaderActions(user)}
                </div>

                {/* Inner Drawer Tabs */}
                <div className="mt-4 flex items-center gap-4 overflow-x-auto border-t border-border pt-2.5 text-xs font-medium whitespace-nowrap">
                  {tabs.map((item) => {
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTab(item.id)}
                        className={cn(
                          'border-b-2 pb-1.5 transition-colors',
                          active
                            ? 'border-primary font-semibold text-fg'
                            : 'border-transparent text-muted hover:text-fg',
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Drawer Body */}
              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                {tab === 'profile' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveProfile(undefined);
                    }}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-fg-2">
                          {t('admin.users.drawer.lastName')}
                        </label>
                        <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-fg-2">
                          {t('admin.users.drawer.firstName')}
                        </label>
                        <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-medium text-fg-2">
                        {t('admin.users.drawer.fullName')}
                      </label>
                      <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-fg-2">
                          {t('admin.users.drawer.email')}
                        </label>
                        <Input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-fg-2">
                          {t('admin.users.drawer.phone')}
                        </label>
                        <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-fg-2">
                          {t('admin.users.drawer.locale')}
                        </label>
                        <select
                          value={preferredLocale}
                          onChange={(e) => setPreferredLocale(e.target.value)}
                          className="h-9 w-full rounded-lg border border-border-strong bg-panel-2 px-3 text-sm text-fg outline-none focus:border-focus"
                        >
                          {SUPPORTED_USER_LOCALES.map((loc) => (
                            <option key={loc.code} value={loc.code}>
                              {loc.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-fg-2">
                          {t('admin.users.drawer.timezone')}
                        </label>
                        <select
                          value={preferredTimezone}
                          onChange={(e) => setPreferredTimezone(e.target.value)}
                          className="h-9 w-full rounded-lg border border-border-strong bg-panel-2 px-3 text-sm text-fg outline-none focus:border-focus"
                        >
                          {COMMON_USER_TIMEZONES.map((tz) => (
                            <option key={tz} value={tz}>
                              {tz}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <Button type="submit" variant="primary" disabled={savingProfile}>
                        {t('admin.users.actions.save')}
                      </Button>
                    </div>
                  </form>
                )}

                {tab === 'access' && (
                  <div className="space-y-5">
                    {/* Roles */}
                    <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-fg">
                          {t('admin.users.drawer.rolesTitle')}
                        </span>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={savingRoles}
                          onClick={() => saveRoles(undefined)}
                        >
                          {t('admin.users.drawer.saveRoles')}
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {roles.map((r) => {
                          const active = selectedRoleIds.includes(r.id);
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => toggleRole(r.id)}
                              className={cn(
                                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                                active
                                  ? 'border-primary bg-primary text-primary-fg'
                                  : 'border-border bg-panel text-fg-2 hover:bg-panel-2',
                              )}
                            >
                              {r.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Organizations */}
                    <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                          <Building2 className="size-4 text-muted" />
                          <span>{t('admin.users.drawer.orgsTitle')}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button variant="outline" size="xs" onClick={addOrgAssignment}>
                            <Plus />
                            <span>{t('admin.users.drawer.addUnit')}</span>
                          </Button>
                          <Button
                            variant="primary"
                            size="xs"
                            disabled={savingOrgs}
                            onClick={() => saveOrgs(undefined)}
                          >
                            {t('admin.users.drawer.saveUnits')}
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {orgAssignments.map((item, idx) => (
                          <div
                            key={`${item.organizationUnitId}-${idx}`}
                            className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-panel p-2.5"
                          >
                            <select
                              value={item.organizationUnitId}
                              onChange={(e) => {
                                const nextId = Number(e.target.value);
                                setOrgAssignments((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, organizationUnitId: nextId } : row,
                                  ),
                                );
                              }}
                              className="h-8 min-w-40 flex-1 rounded-md border border-border-strong bg-panel-2 px-2 text-xs text-fg outline-none"
                            >
                              {organizations.map((org) => (
                                <option key={org.id} value={org.id}>
                                  {org.name}
                                </option>
                              ))}
                            </select>
                            <Input
                              value={item.positionTitle ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setOrgAssignments((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, positionTitle: val || null } : row,
                                  ),
                                );
                              }}
                              placeholder={t('admin.users.drawer.positionTitle')}
                              className="h-8 w-36 text-xs"
                            />
                            <label className="flex items-center gap-1.5 text-xs text-fg-2">
                              <input
                                type="radio"
                                name="primary-org-unit"
                                checked={Boolean(item.isPrimary)}
                                onChange={() =>
                                  setOrgAssignments((prev) =>
                                    prev.map((row, rIdx) => ({
                                      ...row,
                                      isPrimary: rIdx === idx,
                                    })),
                                  )
                                }
                              />
                              <span>{t('admin.users.drawer.primaryUnit')}</span>
                            </label>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() =>
                                setOrgAssignments((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                              }
                              aria-label={t('ui.action.close')}
                            >
                              <Trash2 className="text-crit-fg" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Subordinates & Org History */}
                    {canReadOrgMembers && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-border bg-bg p-3.5">
                          <div className="text-xs font-semibold text-fg">
                            {t('admin.users.drawer.subordinatesTitle')}
                          </div>
                          <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                            <span className="rounded-md bg-panel px-2 py-1 font-medium text-fg">
                              {t('admin.users.drawer.directCount', {
                                count: subordinates?.directCount ?? 0,
                              })}
                            </span>
                            <span className="rounded-md bg-panel px-2 py-1 font-medium text-fg">
                              {t('admin.users.drawer.totalCount', {
                                count: subordinates?.totalSubordinates ?? 0,
                              })}
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-border bg-bg p-3.5">
                          <div className="text-xs font-semibold text-fg">
                            {t('admin.users.drawer.orgHistoryTitle')}
                          </div>
                          <div className="mt-2 space-y-1.5 text-xs">
                            {(orgHistory ?? []).slice(0, 3).map((h) => (
                              <div key={h.id} className="flex items-center justify-between gap-2">
                                <span className="truncate text-fg-2">
                                  {h.organizationUnitName ?? h.actionType}
                                </span>
                                <RelativeTime value={h.createdAt} className="text-2xs text-muted" />
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {tab === 'credentials' && (
                  <div className="space-y-5">
                    {/* Admin Reset Password */}
                    <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                        <KeyRound className="size-4 text-muted" />
                        <span>{t('admin.users.actions.adminResetPassword')}</span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-xs text-fg-2">
                          {t('admin.users.drawer.useSuggested')}
                        </span>
                        <Switch checked={useSuggestedPwd} onCheckedChange={setUseSuggestedPwd} />
                      </div>

                      {!useSuggestedPwd && (
                        <Input
                          type="text"
                          value={manualPassword}
                          onChange={(e) => setManualPassword(e.target.value)}
                          placeholder={t('admin.users.drawer.newPassword')}
                          className="font-mono"
                        />
                      )}

                      <div className="flex items-center justify-between">
                        <span className="text-xs text-fg-2">
                          {t('admin.users.drawer.revokeSessionsAfter')}
                        </span>
                        <Switch checked={revokeOnPwdReset} onCheckedChange={setRevokeOnPwdReset} />
                      </div>

                      <Button
                        variant="primary"
                        size="sm"
                        disabled={resettingPwd || (!useSuggestedPwd && manualPassword.length < 6)}
                        onClick={() => resetPassword(undefined)}
                      >
                        {t('admin.users.actions.adminResetPassword')}
                      </Button>

                      {generatedPassword && (
                        <div className="space-y-1 rounded-lg border border-ok-border bg-ok-bg p-3">
                          <div className="text-2xs font-medium text-ok-fg">
                            {t('admin.users.drawer.generatedPasswordNote')}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <code className="font-mono text-sm font-semibold text-fg">
                              {generatedPassword}
                            </code>
                            <CopyButton value={generatedPassword} size="xs" />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Lock / Unlock */}
                    <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                        <Lock className="size-4 text-muted" />
                        <span>{t('admin.users.actions.lock')}</span>
                      </div>
                      {user.status === USER_STATUS.LOCKED ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={togglingLifecycle}
                          onClick={() => runLifecycle('unlock')}
                        >
                          <LockOpen />
                          <span>{t('admin.users.actions.unlock')}</span>
                        </Button>
                      ) : (
                        <div className="space-y-2.5">
                          <Input
                            value={lockReason}
                            onChange={(e) => setLockReason(e.target.value)}
                            placeholder={t('admin.users.drawer.lockReasonPlaceholder')}
                          />
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={locking || lockReason.trim().length < 3}
                            onClick={() => lockAccount(undefined)}
                          >
                            <Lock />
                            <span>{t('admin.users.actions.lock')}</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {tab === 'mfa' && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2.5 rounded-xl border border-border bg-bg p-4">
                      {user.mfaEnabled ? (
                        <ShieldCheck className="size-5 text-pastel-mint-fg" />
                      ) : (
                        <ShieldOff className="size-5 text-muted" />
                      )}
                      <span className="text-xs font-semibold text-fg">
                        {user.mfaEnabled
                          ? t('admin.users.drawer.mfaStatusEnabled')
                          : t('admin.users.drawer.mfaStatusDisabled')}
                      </span>
                    </div>

                    <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                        <ShieldAlert className="size-4 text-warn-fg" />
                        <span>{t('admin.users.actions.adminResetMfa')}</span>
                      </div>
                      <Input
                        value={mfaReason}
                        onChange={(e) => setMfaReason(e.target.value)}
                        placeholder={t('admin.users.drawer.mfaResetReason')}
                      />
                      <Input
                        value={mfaRef}
                        onChange={(e) => setMfaRef(e.target.value)}
                        placeholder={t('admin.users.drawer.mfaResetRef')}
                      />
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-fg-2">
                          {t('admin.users.drawer.revokeSessionsAfter')}
                        </span>
                        <Switch checked={revokeOnMfaReset} onCheckedChange={setRevokeOnMfaReset} />
                      </div>
                      <Button
                        variant="danger-outline"
                        size="sm"
                        disabled={resettingMfa || mfaReason.trim().length < 3}
                        onClick={() => resetMfa(undefined)}
                      >
                        {t('admin.users.actions.adminResetMfa')}
                      </Button>
                    </div>
                  </div>
                )}

                {tab === 'sessions' && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between rounded-xl border border-border bg-bg p-4">
                      <span className="text-xs font-semibold text-fg">
                        {t('admin.users.actions.revokeAllSessions')}
                      </span>
                      <Button
                        variant="danger-outline"
                        size="sm"
                        onClick={() => setConfirmRevokeOpen(true)}
                      >
                        {t('admin.users.actions.revokeAllSessions')}
                      </Button>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-fg">
                        {t('admin.users.drawer.loginHistoryTitle')}
                      </div>
                      <div className="divide-y divide-border rounded-xl border border-border bg-bg px-3.5">
                        {(loginHistory ?? []).slice(0, 8).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-fg">{item.eventTypeName}</span>
                                <span
                                  className={cn(
                                    'rounded-full px-2 py-0.5 text-2xs font-medium',
                                    item.statusName === 'SUCCESS'
                                      ? 'bg-pastel-mint-bg text-pastel-mint-fg'
                                      : 'bg-pastel-rose-bg text-pastel-rose-fg',
                                  )}
                                >
                                  {item.statusName}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate font-mono text-2xs text-muted">
                                {item.ipAddress ?? '-'}
                              </div>
                            </div>
                            <RelativeTime value={item.createdAt} className="text-2xs text-muted" />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-fg">
                        {t('admin.users.drawer.statusHistoryTitle')}
                      </div>
                      <div className="divide-y divide-border rounded-xl border border-border bg-bg px-3.5">
                        {(statusHistory ?? []).slice(0, 6).map((sh) => (
                          <div
                            key={sh.id}
                            className="flex items-center justify-between gap-2 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-fg">
                                {sh.fromStatusName ?? '-'} → {sh.toStatusName}
                              </div>
                              {sh.reason && (
                                <div className="truncate text-2xs text-muted">{sh.reason}</div>
                              )}
                            </div>
                            <RelativeTime value={sh.createdAt} className="text-2xs text-muted" />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmRevokeOpen}
        onOpenChange={setConfirmRevokeOpen}
        title={t('admin.users.drawer.confirmRevokeTitle')}
        description={t('admin.users.drawer.confirmRevokeDesc')}
        confirmLabel={t('admin.users.actions.revokeAllSessions')}
        tone="danger"
        loading={revokingSessions}
        onConfirm={() => revokeAllSessions(undefined)}
      />

      <ConfirmDialog
        open={confirmArchiveOpen}
        onOpenChange={setConfirmArchiveOpen}
        title={t('admin.users.drawer.confirmArchiveTitle')}
        description={t('admin.users.drawer.confirmArchiveDesc')}
        confirmLabel={t('admin.users.actions.archive')}
        tone="danger"
        loading={archiving}
        onConfirm={() => archiveAccount(undefined)}
      />
    </>
  );
};
