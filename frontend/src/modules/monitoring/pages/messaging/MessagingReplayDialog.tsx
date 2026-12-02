import React from 'react';
import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../../services/messaging-ops.api';

export interface ReplayTarget {
  id: string;
  queue: string;
  channel: string;
}

interface MessagingReplayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ReplayTarget | null;
  idempotent: boolean | null;
  replayEnabled: boolean;
}

export const MessagingReplayDialog: React.FC<MessagingReplayDialogProps> = ({
  open,
  onOpenChange,
  target,
  idempotent,
  replayEnabled,
}) => {
  const { t } = useLocale();

  const replayMut = useAppMutation({
    mutationFn: (payload: { id: string; queue: string }) =>
      messagingOpsApi.replayDeadLetter(payload.id, payload.queue),
    invalidate: [MESSAGING_OPS_KEYS.all],
    success: (_res, vars) => t('mon.messaging.replayDialog.success', { id: vars.id }),
    error: t('mon.messaging.replayDialog.error'),
    onSuccess: () => onOpenChange(false),
  });

  const isSafeIdempotent = idempotent === true;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('mon.messaging.replayDialog.title', { id: target?.id ?? NO_VALUE })}
      description={t('mon.messaging.replayDialog.desc', {
        queue: target?.queue ?? NO_VALUE,
      })}
      confirmLabel={t('mon.messaging.replayDialog.confirmBtn')}
      tone={isSafeIdempotent ? 'primary' : 'danger'}
      typeToConfirm="REPLAY"
      confirmDisabled={!replayEnabled || !target}
      loading={replayMut.isPending}
      onConfirm={() => {
        if (target) {
          replayMut.mutate({ id: target.id, queue: target.queue });
        }
      }}
    >
      {!replayEnabled && (
        <div className="flex items-start gap-2 rounded-lg border border-crit-border bg-crit-bg px-3 py-2 text-xs text-crit-fg">
          <Lock className="mt-0.5 size-4 shrink-0" />
          <span>{t('mon.messaging.replayDialog.lockedWarning')}</span>
        </div>
      )}

      {isSafeIdempotent ? (
        <div className="flex items-start gap-2 rounded-lg border border-ok-border bg-ok-bg px-3 py-2 text-xs text-ok-fg">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <span>{t('mon.messaging.replayDialog.idempotentOkNotice')}</span>
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-lg border border-warn-border bg-warn-bg px-3 py-2.5 text-xs font-medium text-warn-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{t('mon.messaging.replayDialog.nonIdempotentWarning')}</span>
        </div>
      )}
    </ConfirmDialog>
  );
};
