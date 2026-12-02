import React, { useState } from 'react';
import { CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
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
} from '@core/ui/primitives';
import { JsonView } from '@core/ui/blocks';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../../services/backup-ops.api';
import type { BackupDrillResult, BackupRecordView } from '../../types/backup-ops.types';

interface VerifyDrillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: BackupRecordView | null;
}

const VerifyDrillBody: React.FC<{
  record: BackupRecordView;
  onClose: () => void;
}> = ({ record, onClose }) => {
  const { t } = useLocale();
  const [reason, setReason] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [result, setResult] = useState<BackupDrillResult | null>(null);

  const verifyMut = useAppMutation({
    mutationFn: (payload: { id: number; reason?: string }) =>
      backupOpsApi.verifyRecord(payload.id, { reason: payload.reason }),
    invalidate: [BACKUP_OPS_KEYS.all],
    success: false,
    error: t('mon.backups.verifyDialog.error'),
    onSuccess: (res) => {
      setResult(res);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    const trimmed = reason.trim();
    if (trimmed.length > 0 && trimmed.length < 3) {
      setErrorText(t('mon.backups.verifyDialog.reasonTooShort'));
      return;
    }
    verifyMut.mutate({ id: record.id, reason: trimmed || undefined });
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="flex flex-col gap-3">
        {errorText && (
          <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 text-xs text-crit-fg">
            {errorText}
          </div>
        )}

        {!result ? (
          <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.verifyDialog.reasonLabel')}</span>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('mon.backups.verifyDialog.reasonPlaceholder')}
            />
          </label>
        ) : (
          <div className="flex flex-col gap-3">
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                result.passed
                  ? 'border-ok-border bg-ok-bg text-ok-fg'
                  : 'border-crit-border bg-crit-bg text-crit-fg'
              }`}
            >
              {result.passed ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              ) : (
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
              )}
              <span>
                {result.passed
                  ? t('mon.backups.verifyDialog.passedResult', {
                      restoreCode: result.restoreHistory.restoreCode,
                      mode: result.verificationMode,
                    })
                  : t('mon.backups.verifyDialog.failedResult', {
                      restoreCode: result.restoreHistory.restoreCode,
                      mode: result.verificationMode,
                    })}
              </span>
            </div>
            <JsonView value={result.summary} />
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        {result ? (
          <Button type="button" variant="primary" onClick={onClose}>
            {t('ui.action.close')}
          </Button>
        ) : (
          <>
            <Button type="button" variant="secondary" onClick={onClose} disabled={verifyMut.isPending}>
              {t('ui.action.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={verifyMut.isPending}>
              <ShieldCheck className="size-3.5" />
              <span>
                {verifyMut.isPending
                  ? t('mon.backups.verifyDialog.runningBtn')
                  : t('mon.backups.verifyDialog.submitBtn')}
              </span>
            </Button>
          </>
        )}
      </DialogFooter>
    </form>
  );
};

export const VerifyDrillDialog: React.FC<VerifyDrillDialogProps> = ({
  open,
  onOpenChange,
  record,
}) => {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('mon.backups.verifyDialog.title')}</DialogTitle>
          <DialogDescription>
            {t('mon.backups.verifyDialog.subtitle', { code: record?.backupCode ?? '' })}
          </DialogDescription>
        </DialogHeader>
        {open && record && (
          <VerifyDrillBody
            key={`verify-${record.id}`}
            record={record}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
