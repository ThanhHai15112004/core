import React, { useState } from 'react';
import { AlertTriangle, ArrowLeftRight, Lock, ShieldCheck } from 'lucide-react';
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
  Textarea,
} from '@core/ui/primitives';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import type {
  DrOverviewView,
  DrSwitchDirection,
  DrSwitchMode,
  InitiateDrSwitchInput,
} from '../../types/dr-ops.types';
import { canInitiateLiveSwitch } from './dr-format';

interface DrInitiateSwitchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  direction: DrSwitchDirection;
  overview: DrOverviewView;
}

const DrInitiateSwitchBody: React.FC<{
  direction: DrSwitchDirection;
  overview: DrOverviewView;
  onClose: () => void;
}> = ({ direction, overview, onClose }) => {
  const { t } = useLocale();
  const [mode, setMode] = useState<DrSwitchMode>('SIMULATED');
  const [reason, setReason] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const isLive = mode === 'LIVE';
  const expectedConfirm = direction;
  const liveEligibility = canInitiateLiveSwitch({
    direction,
    effectiveEnabled: overview.effectiveEnabled,
    liveSwitchEnabled: overview.liveSwitchEnabled,
    activeSite: overview.profile.activeSite,
  });

  const initiateMut = useAppMutation({
    mutationFn: (payload: InitiateDrSwitchInput) =>
      direction === 'FAILOVER'
        ? drOpsApi.initiateFailover(payload)
        : drOpsApi.initiateFailback(payload),
    invalidate: [DR_OPS_KEYS.all],
    success: (res) => t('mon.dr.initiateSwitchDialog.success', { code: res.switchCode }),
    error: t('mon.dr.initiateSwitchDialog.error'),
    onSuccess: onClose,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      setFormError(t('mon.dr.initiateSwitchDialog.validation.reasonTooShort'));
      return;
    }

    if (isLive) {
      if (!liveEligibility.allowed && liveEligibility.reasonKey) {
        setFormError(t(`mon.dr.initiateSwitchDialog.blockers.${liveEligibility.reasonKey}`));
        return;
      }
      if (confirmText.trim() !== expectedConfirm) {
        setFormError(
          t('mon.dr.initiateSwitchDialog.validation.confirmMismatch', {
            keyword: expectedConfirm,
          }),
        );
        return;
      }
    }

    initiateMut.mutate({
      mode,
      reason: trimmedReason,
      confirm: isLive ? confirmText.trim() : undefined,
    });
  };

  const liveBlocked = isLive && !liveEligibility.allowed;
  const confirmBlocked = isLive && confirmText.trim() !== expectedConfirm;

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="flex flex-col gap-4">
        {formError && (
          <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 text-xs text-crit-fg">
            {formError}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="text-xs font-medium text-fg-2">
            {t('mon.dr.initiateSwitchDialog.modeLabel')}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode('SIMULATED')}
              className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                mode === 'SIMULATED'
                  ? 'border-primary bg-primary-subtle/50 text-fg'
                  : 'border-border bg-panel-2/60 text-fg-2 hover:text-fg'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <ShieldCheck className="size-3.5 text-primary-hover" />
                <span>{t('mon.dr.initiateSwitchDialog.simTitle')}</span>
              </div>
              <p className="text-2xs text-muted">{t('mon.dr.initiateSwitchDialog.simDesc')}</p>
            </button>

            <button
              type="button"
              onClick={() => setMode('LIVE')}
              className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                mode === 'LIVE'
                  ? 'border-crit-border bg-crit-bg/60 text-fg'
                  : 'border-border bg-panel-2/60 text-fg-2 hover:text-fg'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {liveEligibility.allowed ? (
                  <AlertTriangle className="size-3.5 text-crit-fg" />
                ) : (
                  <Lock className="size-3.5 text-warn-fg" />
                )}
                <span>{t('mon.dr.initiateSwitchDialog.liveTitle')}</span>
              </div>
              <p className="text-2xs text-muted">{t('mon.dr.initiateSwitchDialog.liveDesc')}</p>
            </button>
          </div>
        </div>

        {isLive && (
          <div className="flex items-start gap-2 rounded-lg border border-crit-border bg-crit-bg px-3 py-2.5 text-xs text-crit-fg">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{t('mon.dr.initiateSwitchDialog.liveDangerWarning')}</span>
          </div>
        )}

        {liveBlocked && liveEligibility.reasonKey && (
          <div className="flex items-start gap-2 rounded-lg border border-warn-border bg-warn-bg px-3 py-2.5 text-xs text-warn-fg">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <span>{t(`mon.dr.initiateSwitchDialog.blockers.${liveEligibility.reasonKey}`)}</span>
          </div>
        )}

        <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
          <span>{t('mon.dr.initiateSwitchDialog.reasonLabel')}</span>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('mon.dr.initiateSwitchDialog.reasonPlaceholder')}
            rows={3}
          />
        </label>

        {isLive && liveEligibility.allowed && (
          <label className="flex flex-col gap-1.5 text-xs font-medium text-crit-fg">
            <span>
              {t('mon.dr.initiateSwitchDialog.confirmLabel', { keyword: expectedConfirm })}
            </span>
            <Input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={t('mon.dr.initiateSwitchDialog.confirmPlaceholder', {
                keyword: expectedConfirm,
              })}
              className="font-mono uppercase"
            />
          </label>
        )}
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={initiateMut.isPending}>
          {t('ui.action.cancel')}
        </Button>
        <Button
          type="submit"
          variant={isLive ? 'destructive' : 'default'}
          disabled={initiateMut.isPending || liveBlocked || confirmBlocked}
        >
          <ArrowLeftRight className="size-3.5" />
          <span>
            {initiateMut.isPending
              ? t('mon.dr.initiateSwitchDialog.submittingBtn')
              : t('mon.dr.initiateSwitchDialog.submitBtn')}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
};

export const DrInitiateSwitchDialog: React.FC<DrInitiateSwitchDialogProps> = ({
  open,
  onOpenChange,
  direction,
  overview,
}) => {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {direction === 'FAILOVER'
              ? t('mon.dr.initiateSwitchDialog.titleFailover')
              : t('mon.dr.initiateSwitchDialog.titleFailback')}
          </DialogTitle>
          <DialogDescription>{t('mon.dr.initiateSwitchDialog.subtitle')}</DialogDescription>
        </DialogHeader>
        {open && (
          <DrInitiateSwitchBody
            key={`init-${direction}`}
            direction={direction}
            overview={overview}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
