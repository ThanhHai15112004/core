import React, { useState } from 'react';
import { Check, Clock, Plus, RefreshCw, ShieldOff, X } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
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
  Hint,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import type { PrivilegedGrantItem, PrivilegedTargetType } from '../../../auth/types/privileged-access.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminRolesApi } from '../../services/admin-roles.api';
import { PamStatusPill } from './role-badges';

interface PamGrantsPanelProps {
  stepUpToken: string;
  onChanged: () => void;
}

type GrantDecisionAction = 'approve' | 'reject' | 'revoke';

export const PamGrantsPanel: React.FC<PamGrantsPanelProps> = ({ stepUpToken, onChanged }) => {
  const { t } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canRequest = hasPermission('privileged-access.request');
  const canApprove = hasPermission('privileged-access.approve');
  const canManage = hasPermission('privileged-access.manage');

  const [requestOpen, setRequestOpen] = useState(false);
  const [targetType, setTargetType] = useState<PrivilegedTargetType>('ROLE');
  const [targetCode, setTargetCode] = useState('');
  const [userIdText, setUserIdText] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [reason, setReason] = useState('');
  const [ticketRef, setTicketRef] = useState('');

  const [decisionModal, setDecisionModal] = useState<{
    grant: PrivilegedGrantItem;
    action: GrantDecisionAction;
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');

  const { data: grants, refetch } = useLiveQuery(
    ['admin', 'roles', 'pam-grants'],
    () => adminRolesApi.listGrants(),
  );

  const { mutate: submitRequest, isPending: requesting } = useAppMutation({
    mutationFn: () =>
      adminRolesApi.requestGrant(
        {
          ...(userIdText.trim() ? { userId: Number(userIdText.trim()) } : {}),
          targetType,
          targetCode: targetCode.trim(),
          reason: reason.trim(),
          durationMinutes: Math.max(5, Number(durationMinutes) || 60),
          ...(ticketRef.trim() ? { ticketRef: ticketRef.trim() } : {}),
        },
        stepUpToken || undefined,
      ),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.grantRequested'));
      setRequestOpen(false);
      setTargetCode('');
      setUserIdText('');
      setReason('');
      setTicketRef('');
      void refetch();
      onChanged();
    },
  });

  const { mutate: runDecision, isPending: deciding } = useAppMutation({
    mutationFn: async () => {
      if (!decisionModal) return null;
      const { grant, action } = decisionModal;
      const tok = stepUpToken || undefined;
      if (action === 'approve') return adminRolesApi.approveGrant(grant.id, decisionNote, tok);
      if (action === 'reject') return adminRolesApi.rejectGrant(grant.id, decisionNote, tok);
      return adminRolesApi.revokeGrant(grant.id, decisionNote, tok);
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.grantUpdated'));
      setDecisionModal(null);
      setDecisionNote('');
      void refetch();
      onChanged();
    },
  });

  const { mutate: cancelGrant } = useAppMutation({
    mutationFn: (id: number) => adminRolesApi.cancelGrant(id, stepUpToken || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.grantUpdated'));
      void refetch();
      onChanged();
    },
  });

  const { mutate: runSweep, isPending: sweeping } = useAppMutation({
    mutationFn: () => adminRolesApi.sweepExpired(stepUpToken || undefined),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.roles.toast.swept', {
          grants: res.expiredGrantsCount,
          bg: res.autoSealedBreakGlassCount,
        }),
      );
      void refetch();
      onChanged();
    },
  });

  const list = grants ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-fg">
          <Clock className="size-4 text-primary" />
          <span>{t('admin.roles.pam.subTabs.grants')}</span>
        </div>

        <div className="flex items-center gap-2">
          {canManage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={sweeping}
              onClick={() => runSweep(undefined)}
            >
              <RefreshCw className={sweeping ? 'animate-spin' : undefined} />
              <span>{t('admin.roles.pam.grants.sweepBtn')}</span>
            </Button>
          )}
          {canRequest && (
            <Button type="button" variant="default" size="sm" onClick={() => setRequestOpen(true)}>
              <Plus />
              <span>{t('admin.roles.pam.grants.requestBtn')}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
        <Table className="w-full border-collapse text-left text-xs">
          <TableHeader>
            <TableRow className="border-b border-border bg-bg text-muted">
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.grants.grantCode')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.grants.user')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.grants.target')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.grants.duration')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.roles.pam.grants.status')}</TableHead>
              <TableHead className="px-3 py-2.5 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {list.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-xs text-muted">
                  {t('admin.roles.pam.grants.empty')}
                </TableCell>
              </TableRow>
            ) : (
              list.map((g) => {
                const statusUpper = g.statusName.toUpperCase();
                return (
                  <TableRow key={g.id} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5 font-mono text-2xs font-medium text-fg">
                      {g.grantCode}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <div className="font-medium text-fg">{g.fullName || g.username || g.userId}</div>
                      {g.ticketRef && <div className="font-mono text-2xs text-muted">{g.ticketRef}</div>}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <div className="font-mono text-2xs text-fg">{g.targetCode}</div>
                      <div className="truncate text-2xs text-muted">{g.reason}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap text-fg-2">
                      {t('admin.roles.pam.grants.minutes', { count: g.durationMinutes })}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <PamStatusPill statusName={g.statusName} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canApprove && statusUpper === 'PENDING' && (
                          <>
                            <Hint content={t('admin.roles.pam.grants.approve')}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => setDecisionModal({ grant: g, action: 'approve' })}
                                aria-label={t('admin.roles.pam.grants.approve')}
                              >
                                <Check className="text-ok-fg" />
                              </Button>
                            </Hint>
                            <Hint content={t('admin.roles.pam.grants.reject')}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => setDecisionModal({ grant: g, action: 'reject' })}
                                aria-label={t('admin.roles.pam.grants.reject')}
                              >
                                <X className="text-crit-fg" />
                              </Button>
                            </Hint>
                          </>
                        )}
                        {canApprove && statusUpper === 'ACTIVE' && (
                          <Hint content={t('admin.roles.pam.grants.revoke')}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => setDecisionModal({ grant: g, action: 'revoke' })}
                              aria-label={t('admin.roles.pam.grants.revoke')}
                            >
                              <ShieldOff className="text-crit-fg" />
                            </Button>
                          </Hint>
                        )}
                        {canRequest && statusUpper === 'PENDING' && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-2xs text-muted"
                            onClick={() => cancelGrant(g.id)}
                          >
                            {t('admin.roles.pam.grants.cancel')}
                          </Button>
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

      {/* Request Grant Modal */}
      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent className="max-w-lg bg-panel">
          <DialogHeader>
            <DialogTitle>{t('admin.roles.pam.grants.modalTitle')}</DialogTitle>
            <DialogDescription>{t('admin.roles.pam.grants.modalDesc')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!targetCode.trim() || !reason.trim()) return;
              submitRequest(undefined);
            }}
          >
            <DialogBody className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.grants.targetType')}
                  </label>
                  <Select
                    value={targetType}
                    onValueChange={(v) => setTargetType(v as PrivilegedTargetType)}
                  >
                    <SelectTrigger className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ROLE">{'ROLE'}</SelectItem>
                      <SelectItem value="PERMISSION">{'PERMISSION'}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.grants.targetCode')}
                  </label>
                  <Input required value={targetCode} onChange={(e) => setTargetCode(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.grants.userIdOptional')}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={userIdText}
                    onChange={(e) => setUserIdText(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.pam.grants.duration')}
                  </label>
                  <Input
                    type="number"
                    min={5}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.pam.grants.ticketRef')}
                </label>
                <Input value={ticketRef} onChange={(e) => setTicketRef(e.target.value)} />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.pam.grants.reason')}
                </label>
                <Input required value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setRequestOpen(false)}>
                {t('admin.roles.actions.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={requesting}>
                {t('admin.roles.pam.grants.requestBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Approve/Reject/Revoke Modal */}
      <Dialog
        open={decisionModal !== null}
        onOpenChange={(open) => {
          if (!open) setDecisionModal(null);
        }}
      >
        <DialogContent className="max-w-md bg-panel">
          <DialogHeader>
            <DialogTitle>
              {t('admin.roles.pam.grants.confirmActionTitle', {
                code: decisionModal?.grant.grantCode ?? '',
              })}
            </DialogTitle>
            <DialogDescription>{decisionModal?.grant.reason ?? ''}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runDecision(undefined);
            }}
          >
            <DialogBody className="space-y-3">
              <Input
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder={t('admin.roles.pam.grants.decisionPlaceholder')}
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDecisionModal(null)}>
                {t('admin.roles.actions.cancel')}
              </Button>
              <Button
                type="submit"
                variant={decisionModal?.action === 'approve' ? 'default' : 'destructive'}
                disabled={deciding}
              >
                {decisionModal ? t(`admin.roles.pam.grants.${decisionModal.action}`) : ''}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
