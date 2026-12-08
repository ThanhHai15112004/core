import React, { useEffect, useState } from 'react';
import { Building2, History, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { RelativeTime } from '@core/ui/blocks';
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Switch,
} from '@core/ui/primitives';
import type { OrganizationUnitItem } from '../../../organizations/types/organizations.types';
import {
  adminOrganizationsApi,
  type OrganizationMemberItem,
} from '../../services/admin-organizations.api';

const NO_MANAGER = '__none__';

export const TransferMemberDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: OrganizationMemberItem | null;
  units: readonly OrganizationUnitItem[];
  onUpdated: () => void;
}> = ({ open, onOpenChange, member, units, onUpdated }) => {
  const { t } = useLocale();
  const [fromUnitId, setFromUnitId] = useState('');
  const [toUnitId, setToUnitId] = useState('');
  const [positionTitle, setPositionTitle] = useState('');
  const [isPrimary, setIsPrimary] = useState(true);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open || !member) return;
    const primary = member.organizationUnits.find((u) => u.isPrimary) ?? member.organizationUnits[0];
    setFromUnitId(primary ? String(primary.organizationUnitId) : units[0] ? String(units[0].id) : '');
    setToUnitId('');
    setPositionTitle(primary?.positionTitle ?? '');
    setIsPrimary(true);
    setReason('');
  }, [open, member, units]);

  const { mutate: runTransfer, isPending } = useAppMutation({
    mutationFn: () =>
      adminOrganizationsApi.transferMember(member!.id, {
        fromOrganizationUnitId: Number(fromUnitId),
        toOrganizationUnitId: Number(toUnitId),
        isPrimary,
        positionTitle: positionTitle.trim() || null,
        reason: reason.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.organizations.toast.transferred'));
      onUpdated();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>
            {t('admin.organizations.members.transferTitle', { name: member?.fullName ?? '' })}
          </DialogTitle>
          <DialogDescription>{t('admin.organizations.members.transferDesc')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!fromUnitId || !toUnitId || fromUnitId === toUnitId) return;
            runTransfer(undefined);
          }}
        >
          <DialogBody className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.organizations.members.fromUnit')}
                </label>
                <Select value={fromUnitId} onValueChange={setFromUnitId}>
                  <SelectTrigger className="w-full text-xs [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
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
                  {t('admin.organizations.members.toUnit')}
                </label>
                <Select value={toUnitId} onValueChange={setToUnitId}>
                  <SelectTrigger className="w-full text-xs [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {units
                      .filter((u) => String(u.id) !== fromUnitId)
                      .map((u) => (
                        <SelectItem key={u.id} value={String(u.id)}>
                          {u.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.organizations.members.positionTitle')}
              </label>
              <Input value={positionTitle} onChange={(e) => setPositionTitle(e.target.value)} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.organizations.members.reason')}
              </label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs">
              <span className="text-fg-2">{t('admin.organizations.members.setAsPrimary')}</span>
              <Switch checked={isPrimary} onCheckedChange={setIsPrimary} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.organizations.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending || !toUnitId}>
              {t('admin.organizations.members.transferBtn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const UpdateManagersDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: OrganizationMemberItem | null;
  allMembers: readonly OrganizationMemberItem[];
  onUpdated: () => void;
}> = ({ open, onOpenChange, member, allMembers, onUpdated }) => {
  const { t } = useLocale();
  const [managerId, setManagerId] = useState(NO_MANAGER);
  const [tempManagerId, setTempManagerId] = useState(NO_MANAGER);
  const [tempFrom, setTempFrom] = useState('');
  const [tempUntil, setTempUntil] = useState('');

  useEffect(() => {
    if (!open || !member) return;
    setManagerId(member.managerId ? String(member.managerId) : NO_MANAGER);
    setTempManagerId(member.temporaryManagerId ? String(member.temporaryManagerId) : NO_MANAGER);
    setTempFrom(member.temporaryManagerFrom ? member.temporaryManagerFrom.slice(0, 10) : '');
    setTempUntil(member.temporaryManagerUntil ? member.temporaryManagerUntil.slice(0, 10) : '');
  }, [open, member]);

  const { mutate: saveManagers, isPending } = useAppMutation({
    mutationFn: () =>
      adminOrganizationsApi.updateManagers(member!.id, {
        managerId: managerId === NO_MANAGER ? null : Number(managerId),
        temporaryManagerId: tempManagerId === NO_MANAGER ? null : Number(tempManagerId),
        temporaryManagerFrom: tempFrom || null,
        temporaryManagerUntil: tempUntil || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.organizations.toast.managersUpdated'));
      onUpdated();
      onOpenChange(false);
    },
  });

  const candidates = allMembers.filter((m) => m.id !== member?.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>
            {t('admin.organizations.members.managersTitle', { name: member?.fullName ?? '' })}
          </DialogTitle>
          <DialogDescription>{t('admin.organizations.members.managersDesc')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveManagers(undefined);
          }}
        >
          <DialogBody className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.organizations.members.directManager')}
              </label>
              <Select value={managerId} onValueChange={setManagerId}>
                <SelectTrigger className="w-full text-xs [&>span]:truncate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_MANAGER}>
                    {t('admin.organizations.detail.noManager')}
                  </SelectItem>
                  {candidates.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {`${m.fullName || m.username} (${m.username})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.organizations.members.tempManager')}
              </label>
              <Select value={tempManagerId} onValueChange={setTempManagerId}>
                <SelectTrigger className="w-full text-xs [&>span]:truncate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_MANAGER}>
                    {t('admin.organizations.detail.noManager')}
                  </SelectItem>
                  {candidates.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {`${m.fullName || m.username} (${m.username})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.organizations.members.tempFrom')}
                </label>
                <Input type="date" value={tempFrom} onChange={(e) => setTempFrom(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.organizations.members.tempUntil')}
                </label>
                <Input
                  type="date"
                  value={tempUntil}
                  onChange={(e) => setTempUntil(e.target.value)}
                />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.organizations.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t('admin.organizations.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const OrgMemberDetailDrawer: React.FC<{
  userId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ userId, open, onOpenChange }) => {
  const { t } = useLocale();
  const { data: detail } = useLiveQuery(
    ['admin', 'organizations', 'member-detail', userId],
    () => adminOrganizationsApi.getMemberDetail(userId!),
    { enabled: open && userId !== null, keepPrevious: false },
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[680px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <SheetTitle className="text-base font-semibold text-fg">
            {detail?.member.fullName ?? t('admin.organizations.members.drawerTitle')}
          </SheetTitle>
          <SheetDescription className="mt-0.5 text-xs text-muted">
            {detail?.member.email ?? detail?.member.username ?? ''}
          </SheetDescription>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-xs">
          <div className="space-y-2 rounded-xl border border-border bg-bg p-4">
            <div className="flex items-center gap-2 font-semibold text-fg">
              <Building2 className="size-4 text-primary" />
              <span>{t('admin.organizations.members.drawerMemberships')}</span>
            </div>
            {(detail?.member.organizationUnits ?? []).map((ou) => (
              <div
                key={ou.organizationUnitId}
                className="flex items-center justify-between gap-2 rounded-lg bg-panel px-3 py-2"
              >
                <span className="font-medium text-fg">{ou.name ?? ou.organizationUnitId}</span>
                <div className="flex items-center gap-1.5">
                  {ou.positionTitle && <span className="text-muted">{ou.positionTitle}</span>}
                  {ou.isPrimary && (
                    <span className="rounded-full bg-pastel-mint-bg px-2 py-0.5 text-2xs font-medium text-pastel-mint-fg">
                      {t('admin.organizations.detail.primaryBadge')}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-bg p-4">
            <div className="flex items-center gap-2 font-semibold text-fg">
              <Users className="size-4 text-primary" />
              <span>
                {t('admin.organizations.members.drawerSubordinates', {
                  total: detail?.subordinatesOverview.totalSubordinates ?? 0,
                })}
              </span>
            </div>
            {(detail?.subordinatesOverview.approverChain ?? []).length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-2xs font-semibold text-muted">
                  {t('admin.organizations.members.drawerApprovers')}
                </div>
                {detail?.subordinatesOverview.approverChain.map((app) => (
                  <div
                    key={`${app.step}-${app.userId}`}
                    className="flex items-center justify-between rounded-lg bg-panel px-3 py-2"
                  >
                    <span className="font-medium text-fg">{app.fullName}</span>
                    <span className="font-mono text-2xs text-muted">{app.sourceType}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-bg p-4">
            <div className="flex items-center gap-2 font-semibold text-fg">
              <History className="size-4 text-primary" />
              <span>{t('admin.organizations.members.drawerHistory')}</span>
            </div>
            {(detail?.history ?? []).length === 0 ? (
              <div className="text-muted">{t('admin.organizations.members.emptyHistory')}</div>
            ) : (
              (detail?.history ?? []).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-panel px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-fg">
                      {h.organizationUnitName ?? h.actionType}
                    </div>
                    {h.reason && <div className="truncate text-2xs text-muted">{h.reason}</div>}
                  </div>
                  <RelativeTime value={h.createdAt} className="shrink-0 text-2xs text-muted" />
                </div>
              ))
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};
