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
} from '@core/ui/primitives';
import { ORG_UNIT_STATUS, ORG_UNIT_TYPE } from '../../../organizations/enum/organizations.enum';
import type { OrganizationUnitItem } from '../../../organizations/types/organizations.types';
import type { UserItem } from '../../../users/types/users.types';
import { adminOrganizationsApi } from '../../services/admin-organizations.api';
import { ORG_STATUS_META, ORG_TYPE_META } from './org-helpers';

const NO_PARENT = '__root__';
const NO_MANAGER = '__none__';

interface OrgFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultParentId: number | null;
  units: readonly OrganizationUnitItem[];
  users: readonly UserItem[];
  onCreated: (unit: OrganizationUnitItem) => void;
}

export const OrgFormDialog: React.FC<OrgFormDialogProps> = ({
  open,
  onOpenChange,
  defaultParentId,
  units,
  users,
  onCreated,
}) => {
  const { t } = useLocale();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<number>(ORG_UNIT_TYPE.DEPARTMENT);
  const [parentId, setParentId] = useState<string>(NO_PARENT);
  const [managerId, setManagerId] = useState<string>(NO_MANAGER);
  const [status, setStatus] = useState<1 | 2 | 3>(ORG_UNIT_STATUS.ACTIVE);
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    setCode('');
    setName('');
    setType(defaultParentId ? ORG_UNIT_TYPE.DEPARTMENT : ORG_UNIT_TYPE.HEADQUARTERS);
    setParentId(defaultParentId ? String(defaultParentId) : NO_PARENT);
    setManagerId(NO_MANAGER);
    setStatus(ORG_UNIT_STATUS.ACTIVE);
    setDescription('');
  }, [open, defaultParentId]);

  const { mutate: createUnit, isPending } = useAppMutation({
    mutationFn: () =>
      adminOrganizationsApi.create({
        code: code.trim(),
        name: name.trim(),
        type,
        parentId: parentId === NO_PARENT ? null : Number(parentId),
        managerId: managerId === NO_MANAGER ? null : Number(managerId),
        status,
        description: description.trim() || null,
      }),
    success: false,
    onSuccess: (created) => {
      toast.success(t('admin.organizations.toast.created'));
      onCreated(created);
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>{t('admin.organizations.form.createTitle')}</DialogTitle>
          <DialogDescription>{t('admin.organizations.form.createDesc')}</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim() || !name.trim()) return;
            createUnit(undefined);
          }}
        >
          <DialogBody className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.organizations.detail.code')}
                </label>
                <Input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={t('admin.organizations.detail.codePlaceholder')}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.organizations.detail.name')}
                </label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('admin.organizations.detail.namePlaceholder')}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.organizations.detail.type')}
                </label>
                <Select value={String(type)} onValueChange={(v) => setType(Number(v))}>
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
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.organizations.detail.parentUnit')}
                </label>
                <Select value={parentId} onValueChange={setParentId}>
                  <SelectTrigger className="w-full text-xs [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_PARENT}>
                      {t('admin.organizations.detail.rootUnit')}
                    </SelectItem>
                    {units.map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.organizations.detail.manager')}
                </label>
                <Select value={managerId} onValueChange={setManagerId}>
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
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('admin.organizations.detail.descriptionPlaceholder')}
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.organizations.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t('admin.organizations.form.submitCreate')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
