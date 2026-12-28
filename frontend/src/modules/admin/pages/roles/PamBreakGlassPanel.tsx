import React, { useState } from 'react';
import { Flame, Lock, Plus } from 'lucide-react';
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
import type { BreakGlassAccountItem } from '../../../auth/types/privileged-access.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminRolesApi } from '../../services/admin-roles.api';
import { PamStatusPill } from './role-badges';

interface PamBreakGlassPanelProps {
  stepUpToken: string;
  onChanged: () => void;
}

export const PamBreakGlassPanel: React.FC<PamBreakGlassPanelProps> = ({
  stepUpToken,
  onChanged,
}) => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManageBg = hasPermission('privileged-access.break_glass.manage');

  const [registerOpen, setRegisterOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [bgCode, setBgCode] = useState('');
  const [label, setLabel] = useState('');
  const [roleCode, setRoleCode] = useState('super_admin');
  const [maxActivationMinutes, setMaxActivationMinutes] = useState('60');
  const [requireMfa, setRequireMfa] = useState(true);
  const [sealImmediately, setSealImmediately] = useState(true);

  const [activateItem, setActivateItem] = useState<BreakGlassAccountItem | null>(null);
  const [activateReason, setActivateReason] = useState('');
  const [activateMinutes, setActivateMinutes] = useState('30');
  const [activateTicket, setActivateTicket] = useState('');

  const [sealItem, setSealItem] = useState<BreakGlassAccountItem | null>(null);

  const { data: accounts, refetch } = useLiveQuery(
    ['admin', 'roles', 'pam-break-glass'],
    () => adminRolesApi.listBreakGlass(),
  );

  const { data: dirUsers } = useLiveQuery(
    ['admin', 'roles', 'pam-dir-users'],
    () => adminRolesApi.listDirectoryUsers({ privilegedOnly: true, limit: 100 }),
    { enabled: registerOpen },
  );

  const { mutate: createBg, isPending: creating } = useAppMutation({
    mutationFn: () =>
      adminRolesApi.createBreakGlass(
        {
          mode: 'LINK_EXISTING',
          existingUserId: Number(selectedUserId),
          code: bgCode.trim(),
          label: label.trim(),
          roleCode: roleCode.trim(),
          maxActivationMinutes: Math.max(5, Number(maxActivationMinutes) || 60),
          requireMfa,
          sealImmediately,
        },
        stepUpToken || undefined,
      ),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.breakGlassCreated'));
      setRegisterOpen(false);
      setBgCode('');
      setLabel('');
      void refetch();
      onChanged();
    },
  });

  const { mutate: activateBg, isPending: activating } = useAppMutation({
    mutationFn: () =>
      adminRolesApi.activateBreakGlass(
        activateItem!.id,
        {
          reason: activateReason.trim(),
          durationMinutes: Math.max(5, Number(activateMinutes) || 30),
          ...(activateTicket.trim() ? { ticketRef: activateTicket.trim() } : {}),
        },
        stepUpToken || undefined,
      ),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.breakGlassActivated'));
      setActivateItem(null);
      setActivateReason('');
      setActivateTicket('');
      void refetch();
      onChanged();
    },
  });

  const { mutate: sealBg, isPending: sealing } = useAppMutation({
    mutationFn: () =>
      adminRolesApi.sealBreakGlass(sealItem!.id, undefined, stepUpToken || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.breakGlassSealed'));
      setSealItem(null);
      void refetch();
      onChanged();
    },
  });

  const list = accounts ?? [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-fg">
          <Flame className="size-4 text-crit-fg" />
          <span>{t('admin.roles.pam.subTabs.breakGlass')}</span>
        </div>

        {canManageBg && (
          <Button type="button" variant="default" size="sm" onClick={() => setRegisterOpen(true)}>
            <Plus />
            <span>{t('admin.roles.pam.breakGlass.registerBtn')}</span>
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
        <Table className="w-full border-collapse text-left text-xs">
          <TableHeader>
            <TableRow className="border-b border-border bg-bg text-muted">
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.breakGlass.code')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.breakGlass.account')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.breakGlass.role')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.breakGlass.status')}</TableHead>
              <TableHead className="px-3 py-2.5 text-center">
                {t('admin.roles.pam.breakGlass.activations')}
              </TableHead>
              <TableHead className="px-3 py-2.5 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {list.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-xs text-muted">
                  {t('admin.roles.pam.breakGlass.empty')}
                </TableCell>
              </TableRow>
            ) : (
              list.map((bg) => {
                const isActive = bg.statusName.toUpperCase() === 'ACTIVE';
                return (
                  <TableRow key={bg.id} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5">
                      <div className="font-semibold text-fg">{bg.label}</div>
                      <div className="font-mono text-2xs text-muted">{bg.code}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <div className="text-fg-2">{bg.fullName || bg.username || bg.userId}</div>
                      {bg.email && <div className="text-2xs text-muted">{bg.email}</div>}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg">{bg.roleCode}</TableCell>
                    <TableCell className="px-3 py-2.5">
                      <PamStatusPill statusName={bg.statusName} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-center font-mono tabular-nums text-fg-2">
                      {formatNumber(bg.activationCount, locale)}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right whitespace-nowrap">
                      {canManageBg && (
                        <div className="inline-flex items-center gap-1.5">
                          {!isActive ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-2xs"
                              onClick={() => {
                                setActivateItem(bg);
                                setActivateMinutes(String(Math.min(bg.maxActivationMinutes, 30)));
                              }}
                            >
                              <Flame className="size-3 text-warn-fg" />
                              <span>{t('admin.roles.pam.breakGlass.activate')}</span>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              className="h-7 px-2 text-2xs"
                              onClick={() => setSealItem(bg)}
                            >
                              <Lock className="size-3" />
                              <span>{t('admin.roles.pam.breakGlass.seal')}</span>
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Register Break-glass Modal */}
      <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
        <DialogContent className="max-w-lg bg-panel">
          <DialogHeader>
            <DialogTitle>{t('admin.roles.pam.breakGlass.registerTitle')}</DialogTitle>
            <DialogDescription>{t('admin.roles.pam.breakGlass.registerDesc')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedUserId || !bgCode.trim() || !label.trim()) return;
              createBg(undefined);
            }}
          >
            <DialogBody className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.pam.breakGlass.linkUser')}
                </label>
                <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(dirUsers ?? []).map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>
                        {`${u.username} · ${u.email}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.breakGlass.code')}
                  </label>
                  <Input required value={bgCode} onChange={(e) => setBgCode(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.breakGlass.label')}
                  </label>
                  <Input required value={label} onChange={(e) => setLabel(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.breakGlass.roleCode')}
                  </label>
                  <Input required value={roleCode} onChange={(e) => setRoleCode(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.breakGlass.maxMinutes')}
                  </label>
                  <Input
                    type="number"
                    min={5}
                    value={maxActivationMinutes}
                    onChange={(e) => setMaxActivationMinutes(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                  <span className="text-fg-2">{t('admin.roles.pam.breakGlass.requireMfa')}</span>
                  <Switch checked={requireMfa} onCheckedChange={setRequireMfa} />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                  <span className="text-fg-2">
                    {t('admin.roles.pam.breakGlass.sealImmediately')}
                  </span>
                  <Switch checked={sealImmediately} onCheckedChange={setSealImmediately} />
                </div>
              </div>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setRegisterOpen(false)}>
                {t('admin.roles.actions.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={creating || !selectedUserId}>
                {t('admin.roles.actions.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Activate Modal */}
      <Dialog
        open={activateItem !== null}
        onOpenChange={(open) => {
          if (!open) setActivateItem(null);
        }}
      >
        <DialogContent className="max-w-md bg-panel">
          <DialogHeader>
            <DialogTitle>
              {t('admin.roles.pam.breakGlass.activateTitle', { code: activateItem?.code ?? '' })}
            </DialogTitle>
            <DialogDescription>{t('admin.roles.pam.breakGlass.activateDesc')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!activateReason.trim()) return;
              activateBg(undefined);
            }}
          >
            <DialogBody className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.pam.grants.reason')}
                </label>
                <Input
                  required
                  value={activateReason}
                  onChange={(e) => setActivateReason(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.grants.duration')}
                  </label>
                  <Input
                    type="number"
                    min={5}
                    value={activateMinutes}
                    onChange={(e) => setActivateMinutes(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.grants.ticketRef')}
                  </label>
                  <Input
                    value={activateTicket}
                    onChange={(e) => setActivateTicket(e.target.value)}
                  />
                </div>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setActivateItem(null)}>
                {t('admin.roles.actions.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={activating}>
                {t('admin.roles.pam.breakGlass.activate')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={sealItem !== null}
        onOpenChange={(open) => {
          if (!open) setSealItem(null);
        }}
        title={t('admin.roles.pam.breakGlass.sealTitle', { code: sealItem?.code ?? '' })}
        description={t('admin.roles.pam.breakGlass.sealDesc')}
        confirmLabel={t('admin.roles.pam.breakGlass.seal')}
        tone="danger"
        loading={sealing}
        onConfirm={() => sealBg(undefined)}
      />
    </div>
  );
};
