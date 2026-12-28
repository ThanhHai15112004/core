import React, { useState } from 'react';
import { Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import type {
  PrivilegedSensitivityLevel,
  PrivilegedTargetItem,
  PrivilegedTargetType,
} from '../../../auth/types/privileged-access.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminRolesApi } from '../../services/admin-roles.api';
import { SensitivityPill } from './role-badges';

interface PamTargetsPanelProps {
  stepUpToken: string;
  onChanged: () => void;
}

export const PamTargetsPanel: React.FC<PamTargetsPanelProps> = ({ stepUpToken, onChanged }) => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission('privileged-access.manage');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PrivilegedTargetItem | null>(null);
  const [deleteItem, setDeleteItem] = useState<PrivilegedTargetItem | null>(null);

  const [targetType, setTargetType] = useState<PrivilegedTargetType>('PERMISSION');
  const [targetCode, setTargetCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [sensitivityLevel, setSensitivityLevel] = useState<PrivilegedSensitivityLevel>('HIGH');
  const [requireMfaStepUp, setRequireMfaStepUp] = useState(true);
  const [requireApproval, setRequireApproval] = useState(true);
  const [alertOnUse, setAlertOnUse] = useState(true);
  const [isEnabled, setIsEnabled] = useState(true);
  const [maxGrantMinutes, setMaxGrantMinutes] = useState('120');
  const [reviewIntervalDays, setReviewIntervalDays] = useState('90');

  const { data: targets, refetch } = useLiveQuery(
    ['admin', 'roles', 'pam-targets'],
    () => adminRolesApi.listTargets(),
  );

  const openCreate = () => {
    setEditing(null);
    setTargetType('PERMISSION');
    setTargetCode('');
    setDisplayName('');
    setDescription('');
    setSensitivityLevel('HIGH');
    setRequireMfaStepUp(true);
    setRequireApproval(true);
    setAlertOnUse(true);
    setIsEnabled(true);
    setMaxGrantMinutes('120');
    setReviewIntervalDays('90');
    setModalOpen(true);
  };

  const openEdit = (item: PrivilegedTargetItem) => {
    setEditing(item);
    setTargetType(item.targetType);
    setTargetCode(item.targetCode);
    setDisplayName(item.displayName);
    setDescription(item.description ?? '');
    setSensitivityLevel(item.sensitivityLevel);
    setRequireMfaStepUp(item.requireMfaStepUp);
    setRequireApproval(item.requireApproval);
    setAlertOnUse(item.alertOnUse);
    setIsEnabled(item.isEnabled);
    setMaxGrantMinutes(String(item.maxGrantMinutes));
    setReviewIntervalDays(String(item.reviewIntervalDays));
    setModalOpen(true);
  };

  const { mutate: saveTarget, isPending: saving } = useAppMutation({
    mutationFn: () => {
      const payload = {
        targetType,
        targetCode: targetCode.trim(),
        displayName: displayName.trim(),
        description: description.trim() || null,
        sensitivityLevel,
        requireMfaStepUp,
        requireApproval,
        autoApproveAllowed: !requireApproval,
        maxGrantMinutes: Math.max(5, Number(maxGrantMinutes) || 120),
        alertOnUse,
        reviewIntervalDays: Math.max(1, Number(reviewIntervalDays) || 90),
        isEnabled,
      };
      return editing
        ? adminRolesApi.updateTarget(editing.id, payload, stepUpToken || undefined)
        : adminRolesApi.upsertTarget(payload, stepUpToken || undefined);
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.targetSaved'));
      setModalOpen(false);
      void refetch();
      onChanged();
    },
  });

  const { mutate: removeTarget, isPending: deleting } = useAppMutation({
    mutationFn: () => adminRolesApi.deleteTarget(deleteItem!.id, stepUpToken || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.targetDeleted'));
      setDeleteItem(null);
      void refetch();
      onChanged();
    },
  });

  const list = targets ?? [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-fg">
          <ShieldAlert className="size-4 text-primary" />
          <span>{t('admin.roles.pam.subTabs.targets')}</span>
        </div>
        {canManage && (
          <Button type="button" variant="default" size="sm" onClick={openCreate}>
            <Plus />
            <span>{t('admin.roles.pam.targets.add')}</span>
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
        <Table className="w-full border-collapse text-left text-xs">
          <TableHeader>
            <TableRow className="border-b border-border bg-bg text-muted">
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.targets.code')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.targets.type')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.targets.sensitivity')}</TableHead>
              <TableHead className="px-3 py-2.5 text-center">{t('admin.roles.pam.targets.mfaStepUp')}</TableHead>
              <TableHead className="px-3 py-2.5 text-center">{t('admin.roles.pam.targets.approval')}</TableHead>
              <TableHead className="px-3 py-2.5 text-right">{t('admin.roles.pam.targets.maxMinutes')}</TableHead>
              <TableHead className="px-3 py-2.5 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {list.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-xs text-muted">
                  {t('admin.roles.pam.targets.empty')}
                </TableCell>
              </TableRow>
            ) : (
              list.map((item) => (
                <TableRow key={item.id} className="hover:bg-panel-2">
                  <TableCell className="px-3 py-2.5">
                    <div className="font-semibold text-fg">{item.displayName}</div>
                    <div className="font-mono text-2xs text-muted">{item.targetCode}</div>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <span className="rounded bg-bg px-2 py-0.5 font-mono text-2xs text-fg-2">
                      {item.targetType}
                    </span>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <SensitivityPill level={item.sensitivityLevel} />
                  </TableCell>
                  <TableCell className="px-3 py-2.5 text-center font-mono text-2xs text-fg-2">
                    {item.requireMfaStepUp ? '✓' : '—'}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 text-center font-mono text-2xs text-fg-2">
                    {item.requireApproval ? '✓' : '—'}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 text-right font-mono tabular-nums text-fg-2">
                    {formatNumber(item.maxGrantMinutes, locale)}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 text-right whitespace-nowrap">
                    {canManage && (
                      <div className="inline-flex items-center gap-1">
                        <Hint content={t('admin.roles.pam.targets.edit')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => openEdit(item)}
                            aria-label={t('admin.roles.pam.targets.edit')}
                          >
                            <Pencil />
                          </Button>
                        </Hint>
                        <Hint content={t('admin.roles.actions.delete')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setDeleteItem(item)}
                            aria-label={t('admin.roles.actions.delete')}
                          >
                            <Trash2 className="text-crit-fg" />
                          </Button>
                        </Hint>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg bg-panel">
          <DialogHeader>
            <DialogTitle>
              {editing ? t('admin.roles.pam.targets.edit') : t('admin.roles.pam.targets.add')}
            </DialogTitle>
            <DialogDescription>{t('admin.roles.pam.targets.description')}</DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!targetCode.trim() || !displayName.trim()) return;
              saveTarget(undefined);
            }}
          >
            <DialogBody className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.targets.type')}
                  </label>
                  <Select
                    value={targetType}
                    onValueChange={(v) => setTargetType(v as PrivilegedTargetType)}
                    disabled={editing !== null}
                  >
                    <SelectTrigger className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PERMISSION">{'PERMISSION'}</SelectItem>
                      <SelectItem value="ROLE">{'ROLE'}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.targets.sensitivity')}
                  </label>
                  <Select
                    value={sensitivityLevel}
                    onValueChange={(v) => setSensitivityLevel(v as PrivilegedSensitivityLevel)}
                  >
                    <SelectTrigger className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="HIGH">{'HIGH'}</SelectItem>
                      <SelectItem value="CRITICAL">{'CRITICAL'}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.targets.code')}
                  </label>
                  <Input
                    required
                    disabled={editing !== null}
                    value={targetCode}
                    onChange={(e) => setTargetCode(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.targets.displayName')}
                  </label>
                  <Input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.targets.maxMinutes')}
                  </label>
                  <Input
                    type="number"
                    min={5}
                    value={maxGrantMinutes}
                    onChange={(e) => setMaxGrantMinutes(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.targets.reviewInterval')}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={reviewIntervalDays}
                    onChange={(e) => setReviewIntervalDays(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.pam.targets.description')}
                </label>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                  <span className="text-fg-2">{t('admin.roles.pam.targets.mfaStepUp')}</span>
                  <Switch checked={requireMfaStepUp} onCheckedChange={setRequireMfaStepUp} />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                  <span className="text-fg-2">{t('admin.roles.pam.targets.approval')}</span>
                  <Switch checked={requireApproval} onCheckedChange={setRequireApproval} />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                  <span className="text-fg-2">{t('admin.roles.pam.targets.alertOnUse')}</span>
                  <Switch checked={alertOnUse} onCheckedChange={setAlertOnUse} />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                  <span className="text-fg-2">{t('admin.roles.pam.targets.enabled')}</span>
                  <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
                </div>
              </div>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
                {t('admin.roles.actions.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={saving}>
                {t('admin.roles.actions.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteItem !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteItem(null);
        }}
        title={t('admin.roles.pam.targets.deleteTitle', { code: deleteItem?.targetCode ?? '' })}
        description={t('admin.roles.pam.targets.deleteDesc')}
        confirmLabel={t('admin.roles.actions.delete')}
        tone="danger"
        loading={deleting}
        onConfirm={() => removeTarget(undefined)}
      />
    </div>
  );
};
