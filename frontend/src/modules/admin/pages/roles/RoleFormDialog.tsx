import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import { DATA_SCOPE, type DataScopeCode, ROLE_STATUS } from '../../../roles/enum/roles.enum';
import type { RoleItem } from '../../../roles/types/roles.types';
import { adminRolesApi } from '../../services/admin-roles.api';
import { DATA_SCOPE_OPTIONS } from './role-helpers';

interface RoleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceRole: RoleItem | null;
  onSaved: (role: RoleItem) => void;
}

export const RoleFormDialog: React.FC<RoleFormDialogProps> = ({
  open,
  onOpenChange,
  sourceRole,
  onSaved,
}) => {
  const { t } = useLocale();
  const isClone = sourceRole !== null;

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dataScope, setDataScope] = useState<DataScopeCode>(DATA_SCOPE.SELF);
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (sourceRole) {
      setCode(`${sourceRole.code}_copy`);
      setName(`${sourceRole.name} (Copy)`);
      setDescription(sourceRole.description ?? '');
      setDataScope(sourceRole.dataScope);
      setActive(sourceRole.status === ROLE_STATUS.ACTIVE);
    } else {
      setCode('');
      setName('');
      setDescription('');
      setDataScope(DATA_SCOPE.SELF);
      setActive(true);
    }
  }, [open, sourceRole]);

  const { mutate: submitRole, isPending } = useAppMutation({
    mutationFn: () => {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        description: description.trim() || null,
        dataScope,
        status: active ? ROLE_STATUS.ACTIVE : ROLE_STATUS.INACTIVE,
      };
      return sourceRole
        ? adminRolesApi.cloneRole(sourceRole.id, payload)
        : adminRolesApi.createRole(payload);
    },
    success: false,
    onSuccess: (created) => {
      toast.success(t(sourceRole ? 'admin.roles.toast.roleCloned' : 'admin.roles.toast.roleCreated'));
      onSaved(created);
      onOpenChange(false);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    submitRole(undefined);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>
            {isClone ? t('admin.roles.form.cloneTitle') : t('admin.roles.form.createTitle')}
          </DialogTitle>
          <DialogDescription>
            {isClone
              ? t('admin.roles.form.cloneDesc', { code: sourceRole?.code ?? '' })
              : t('admin.roles.form.createDesc')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.form.code')}
                </label>
                <Input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={t('admin.roles.form.codePlaceholder')}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.form.name')}
                </label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('admin.roles.form.namePlaceholder')}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.roles.form.dataScope')}
              </label>
              <Select
                value={String(dataScope)}
                onValueChange={(v) => setDataScope(Number(v) as DataScopeCode)}
              >
                <SelectTrigger className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DATA_SCOPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.code} value={String(opt.code)}>
                      {t(`admin.roles.scope.${opt.i18nKey}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.roles.form.description')}
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('admin.roles.form.descriptionPlaceholder')}
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5">
              <span className="text-xs font-medium text-fg-2">
                {t('admin.roles.form.statusActive')}
              </span>
              <Switch checked={active} onCheckedChange={setActive} />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.roles.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {isClone ? t('admin.roles.form.submitClone') : t('admin.roles.form.submitCreate')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
