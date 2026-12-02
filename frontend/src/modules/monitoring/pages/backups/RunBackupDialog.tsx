import React, { useState } from 'react';
import { Play } from 'lucide-react';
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
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../../services/backup-ops.api';
import type { BackupPolicyView, BackupTargetType, RunBackupInput } from '../../types/backup-ops.types';

interface RunBackupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  policies: BackupPolicyView[];
  initialPolicy?: BackupPolicyView | null;
}

const RunBackupBody: React.FC<{
  policies: BackupPolicyView[];
  initialPolicy?: BackupPolicyView | null;
  onClose: () => void;
}> = ({ policies, initialPolicy, onClose }) => {
  const { t } = useLocale();
  const [mode, setMode] = useState<'policy' | 'adhoc'>(
    initialPolicy || policies.length > 0 ? 'policy' : 'adhoc',
  );
  const [policyId, setPolicyId] = useState<string>(
    initialPolicy ? String(initialPolicy.id) : policies[0] ? String(policies[0].id) : '',
  );
  const [targetType, setTargetType] = useState<BackupTargetType>(
    initialPolicy?.targetType ?? 'DATABASE',
  );
  const [note, setNote] = useState('');

  const runMut = useAppMutation({
    mutationFn: (payload: RunBackupInput) => backupOpsApi.runBackup(payload),
    invalidate: [BACKUP_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (rec) => t('mon.backups.runDialog.success', { code: rec.backupCode }),
    error: t('mon.backups.runDialog.error'),
    onSuccess: onClose,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNote = note.trim() || undefined;
    if (mode === 'policy' && policyId) {
      runMut.mutate({ policyId: Number(policyId), note: trimmedNote });
    } else {
      runMut.mutate({ targetType, note: trimmedNote });
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="flex flex-col gap-4">
        {policies.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('policy')}
              className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                mode === 'policy'
                  ? 'border-primary bg-primary-subtle text-primary-hover'
                  : 'border-border bg-panel-2 text-fg-2 hover:text-fg'
              }`}
            >
              {t('mon.backups.runDialog.modePolicy')}
            </button>
            <button
              type="button"
              onClick={() => setMode('adhoc')}
              className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                mode === 'adhoc'
                  ? 'border-primary bg-primary-subtle text-primary-hover'
                  : 'border-border bg-panel-2 text-fg-2 hover:text-fg'
              }`}
            >
              {t('mon.backups.runDialog.modeAdhoc')}
            </button>
          </div>
        )}

        {mode === 'policy' && policies.length > 0 ? (
          <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.runDialog.policyLabel')}</span>
            <Select value={policyId} onValueChange={setPolicyId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {policies.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {`${p.code} — ${p.name} (${t(`mon.backups.target.${p.targetType}`)})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        ) : (
          <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.runDialog.targetLabel')}</span>
            <Select value={targetType} onValueChange={(v) => setTargetType(v as BackupTargetType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DATABASE">{t('mon.backups.target.DATABASE')}</SelectItem>
                <SelectItem value="STORAGE">{t('mon.backups.target.STORAGE')}</SelectItem>
              </SelectContent>
            </Select>
          </label>
        )}

        <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
          <span>{t('mon.backups.runDialog.noteLabel')}</span>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('mon.backups.runDialog.notePlaceholder')}
          />
        </label>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={runMut.isPending}>
          {t('ui.action.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={runMut.isPending}>
          <Play className="size-3.5" />
          <span>
            {runMut.isPending
              ? t('mon.backups.runDialog.runningBtn')
              : t('mon.backups.runDialog.submitBtn')}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
};

export const RunBackupDialog: React.FC<RunBackupDialogProps> = ({
  open,
  onOpenChange,
  policies,
  initialPolicy,
}) => {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('mon.backups.runDialog.title')}</DialogTitle>
          <DialogDescription>{t('mon.backups.runDialog.subtitle')}</DialogDescription>
        </DialogHeader>
        {open && (
          <RunBackupBody
            key={initialPolicy ? `policy-${initialPolicy.id}` : 'adhoc'}
            policies={policies}
            initialPolicy={initialPolicy}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
