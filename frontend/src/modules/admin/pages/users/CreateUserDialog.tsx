import React, { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Hint,
  Input,
} from '@core/ui/primitives';
import type {
  OrganizationOptionSummary,
  RoleOptionSummary,
} from '../../../users/types/users.types';
import { adminUsersApi } from '../../services/admin-users.api';

interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: readonly RoleOptionSummary[];
  organizations: readonly OrganizationOptionSummary[];
  onCreated: () => void;
}

export const CreateUserDialog: React.FC<CreateUserDialogProps> = ({
  open,
  onOpenChange,
  roles,
  organizations,
  onCreated,
}) => {
  const { t } = useLocale();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [primaryOrgId, setPrimaryOrgId] = useState<string>('');
  const [selectedRoles, setSelectedRoles] = useState<number[]>([]);

  const resetForm = () => {
    setUsername('');
    setEmail('');
    setFullName('');
    setPhone('');
    setPassword('');
    setPrimaryOrgId('');
    setSelectedRoles([]);
  };

  const { mutate: suggestPwd, isPending: suggesting } = useAppMutation({
    mutationFn: () => adminUsersApi.suggestPassword(1, 16),
    success: false,
    onSuccess: (res) => {
      setPassword(res.suggestedPassword || res.password);
    },
  });

  const { mutate: createUser, isPending: creating } = useAppMutation({
    mutationFn: () =>
      adminUsersApi.createUser({
        ...(username.trim() ? { username: username.trim() } : {}),
        email: email.trim(),
        ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : { phone: null }),
        password,
        ...(selectedRoles.length > 0 ? { roleIds: selectedRoles } : {}),
        ...(primaryOrgId
          ? { organizationUnits: [{ organizationUnitId: Number(primaryOrgId), isPrimary: true }] }
          : {}),
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.users.create.created'));
      resetForm();
      onOpenChange(false);
      onCreated();
    },
  });

  const toggleRole = (roleId: number) => {
    setSelectedRoles((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetForm();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.users.create.title')}</DialogTitle>
          <DialogDescription className="sr-only">{t('admin.users.create.title')}</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createUser(undefined);
          }}
        >
          <DialogBody className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.users.create.username')}
                </label>
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('admin.users.create.username')}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.users.create.email')}
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('admin.auth.identifierPlaceholder')}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.users.create.fullName')}
                </label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('admin.users.create.fullName')}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.users.create.phone')}
                </label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t('admin.users.create.phone')}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.users.create.password')}
              </label>
              <div className="flex items-center gap-2">
                <Input
                  type="text"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="font-mono"
                />
                <Hint content={t('admin.users.actions.suggestPassword')}>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={suggesting}
                    onClick={() => suggestPwd(undefined)}
                    aria-label={t('admin.users.actions.suggestPassword')}
                  >
                    <Sparkles className={cn(suggesting && 'animate-spin')} />
                  </Button>
                </Hint>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.users.create.primaryUnit')}
              </label>
              <select
                value={primaryOrgId}
                onChange={(e) => setPrimaryOrgId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border-strong bg-panel-2 px-3 text-sm text-fg outline-none focus:border-focus"
              >
                <option value="">{t('admin.users.filters.allUnits')}</option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>

            {roles.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-fg-2">
                  {t('admin.users.create.roles')}
                </span>
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-bg p-2">
                  {roles.map((role) => {
                    const active = selectedRoles.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => toggleRole(role.id)}
                        className={cn(
                          'rounded-md border px-2 py-0.5 text-xs font-medium transition-colors',
                          active
                            ? 'border-primary bg-primary text-primary-fg'
                            : 'border-border bg-panel text-fg-2 hover:bg-panel-2',
                        )}
                      >
                        {role.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              {t('admin.users.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating && <Loader2 className="animate-spin" />}
              <span>{t('admin.users.create.submit')}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
