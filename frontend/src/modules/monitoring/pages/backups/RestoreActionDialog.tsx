import React, { useState } from 'react';
import { AlertTriangle, FileCheck2, Lock, RotateCcw } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Badge,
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
  Textarea,
} from '@core/ui/primitives';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../../services/backup-ops.api';
import type {
  BackupRecordView,
  ExecuteOrRecordRestoreInput,
  RestoreScope,
} from '../../types/backup-ops.types';

interface RestoreActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: BackupRecordView | null;
  restoreExecutionEnabled: boolean;
}

const CONFIRM_KEYWORD = 'RESTORE';

const RestoreActionBody: React.FC<{
  record: BackupRecordView | null;
  restoreExecutionEnabled: boolean;
  onClose: () => void;
}> = ({ record, restoreExecutionEnabled, onClose }) => {
  const { t } = useLocale();
  const [mode, setMode] = useState<'RECORD_MANUAL' | 'EXECUTE_LIVE'>('RECORD_MANUAL');
  const [selectedRecordId, setSelectedRecordId] = useState<string>(
    record ? String(record.id) : 'NONE',
  );
  const [scope, setScope] = useState<RestoreScope>(
    record?.targetType === 'STORAGE' ? 'STORAGE' : 'DATABASE',
  );
  const [targetEnvironment, setTargetEnvironment] = useState('staging');
  const [targetDatabase, setTargetDatabase] = useState('');
  const [actorName, setActorName] = useState('');
  const [reason, setReason] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const recordsQuery = useLiveQuery(
    BACKUP_OPS_KEYS.records({ page: 1, limit: 25, status: 'SUCCESS' }),
    () => backupOpsApi.listRecords({ page: 1, limit: 25, status: 'SUCCESS' }),
    { enabled: !record },
  );

  const availableRecords: BackupRecordView[] = record
    ? [record]
    : (recordsQuery.data?.data ?? []);

  const restoreMut = useAppMutation({
    mutationFn: (payload: ExecuteOrRecordRestoreInput) =>
      backupOpsApi.executeOrRecordRestore(payload),
    invalidate: [BACKUP_OPS_KEYS.all],
    success: (res) =>
      mode === 'EXECUTE_LIVE'
        ? t('mon.backups.restoreDialog.liveSuccess', { code: res.restoreCode })
        : t('mon.backups.restoreDialog.manualSuccess', { code: res.restoreCode }),
    error: t('mon.backups.restoreDialog.error'),
    onSuccess: onClose,
  });

  const isLiveMode = mode === 'EXECUTE_LIVE';
  const liveBlockedByEnv = isLiveMode && !restoreExecutionEnabled;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedEnv = targetEnvironment.trim();
    const trimmedReason = reason.trim();
    const numericRecordId = selectedRecordId !== 'NONE' ? Number(selectedRecordId) : null;

    if (trimmedEnv.length < 2) {
      setFormError(t('mon.backups.restoreDialog.validation.envRequired'));
      return;
    }
    if (trimmedReason.length < 5) {
      setFormError(t('mon.backups.restoreDialog.validation.reasonTooShort'));
      return;
    }
    if (isLiveMode) {
      if (!restoreExecutionEnabled) {
        setFormError(t('mon.backups.restoreDialog.liveLockedWarning'));
        return;
      }
      if (!numericRecordId) {
        setFormError(t('mon.backups.restoreDialog.validation.recordRequiredForLive'));
        return;
      }
      if (confirmText.trim() !== CONFIRM_KEYWORD) {
        setFormError(t('mon.backups.restoreDialog.validation.confirmRequired'));
        return;
      }
    }

    restoreMut.mutate({
      backupRecordId: numericRecordId,
      mode,
      scope,
      targetEnvironment: trimmedEnv,
      targetDatabase: targetDatabase.trim() || null,
      actorName: actorName.trim() || undefined,
      reason: trimmedReason,
      confirm: isLiveMode ? confirmText.trim() : undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="flex flex-col gap-4">
        {formError && (
          <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 text-xs text-crit-fg">
            {formError}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.restoreDialog.modeLabel')}</span>
            <Badge tone={restoreExecutionEnabled ? 'ok' : 'unknown'} size="xs">
              {restoreExecutionEnabled
                ? t('mon.backups.header.restoreExecEnabled')
                : t('mon.backups.header.restoreExecLocked')}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode('RECORD_MANUAL')}
              className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                mode === 'RECORD_MANUAL'
                  ? 'border-primary bg-primary-subtle/50 text-fg'
                  : 'border-border bg-panel-2/60 text-fg-2 hover:text-fg'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <FileCheck2 className="size-3.5 text-primary-hover" />
                <span>{t('mon.backups.restoreDialog.modeManualTitle')}</span>
              </div>
              <p className="text-2xs text-muted">{t('mon.backups.restoreDialog.modeManualDesc')}</p>
            </button>

            <button
              type="button"
              onClick={() => setMode('EXECUTE_LIVE')}
              className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                mode === 'EXECUTE_LIVE'
                  ? 'border-crit-border bg-crit-bg/60 text-fg'
                  : 'border-border bg-panel-2/60 text-fg-2 hover:text-fg'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {restoreExecutionEnabled ? (
                  <RotateCcw className="size-3.5 text-crit-fg" />
                ) : (
                  <Lock className="size-3.5 text-warn-fg" />
                )}
                <span>{t('mon.backups.restoreDialog.modeLiveTitle')}</span>
              </div>
              <p className="text-2xs text-muted">{t('mon.backups.restoreDialog.modeLiveDesc')}</p>
            </button>
          </div>
        </div>

        {isLiveMode && (
          <div
            className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
              restoreExecutionEnabled
                ? 'border-crit-border bg-crit-bg text-crit-fg'
                : 'border-warn-border bg-warn-bg text-warn-fg'
            }`}
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              {restoreExecutionEnabled
                ? t('mon.backups.restoreDialog.liveDangerWarning')
                : t('mon.backups.restoreDialog.liveLockedWarning')}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.restoreDialog.recordLabel')}</span>
            <Select
              value={selectedRecordId}
              onValueChange={setSelectedRecordId}
              disabled={Boolean(record)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {!record && (
                  <SelectItem value="NONE">
                    {t('mon.backups.restoreDialog.noRecordOption')}
                  </SelectItem>
                )}
                {availableRecords.map((r) => (
                  <SelectItem key={r.id} value={String(r.id)}>
                    {`${r.backupCode} (${t(`mon.backups.verifyStatus.${r.verifyStatus}`)})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.restoreDialog.scopeLabel')}</span>
            <Select value={scope} onValueChange={(v) => setScope(v as RestoreScope)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DATABASE">{t('mon.backups.scope.DATABASE')}</SelectItem>
                <SelectItem value="STORAGE">{t('mon.backups.scope.STORAGE')}</SelectItem>
                <SelectItem value="SECRETS_CONFIG">
                  {t('mon.backups.scope.SECRETS_CONFIG')}
                </SelectItem>
                <SelectItem value="FULL">{t('mon.backups.scope.FULL')}</SelectItem>
              </SelectContent>
            </Select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.restoreDialog.envLabel')}</span>
            <Input
              value={targetEnvironment}
              onChange={(e) => setTargetEnvironment(e.target.value)}
              placeholder={t('mon.backups.restoreDialog.envPlaceholder')}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.restoreDialog.dbLabel')}</span>
            <Input
              value={targetDatabase}
              onChange={(e) => setTargetDatabase(e.target.value)}
              placeholder={t('mon.backups.restoreDialog.dbPlaceholder')}
              className="font-mono"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
          <span>{t('mon.backups.restoreDialog.actorLabel')}</span>
          <Input
            value={actorName}
            onChange={(e) => setActorName(e.target.value)}
            placeholder={t('mon.backups.restoreDialog.actorPlaceholder')}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
          <span>{t('mon.backups.restoreDialog.reasonLabel')}</span>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('mon.backups.restoreDialog.reasonPlaceholder')}
            rows={3}
          />
        </label>

        {isLiveMode && restoreExecutionEnabled && (
          <label className="flex flex-col gap-1 text-xs font-medium text-crit-fg">
            <span>
              {t('mon.backups.restoreDialog.confirmLabel', { keyword: CONFIRM_KEYWORD })}
            </span>
            <Input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={t('mon.backups.restoreDialog.confirmPlaceholder')}
              className="font-mono"
            />
          </label>
        )}
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={restoreMut.isPending}>
          {t('ui.action.cancel')}
        </Button>
        <Button
          type="submit"
          variant={isLiveMode ? 'destructive' : 'default'}
          disabled={
            restoreMut.isPending ||
            liveBlockedByEnv ||
            (isLiveMode && confirmText.trim() !== CONFIRM_KEYWORD)
          }
        >
          <RotateCcw className="size-3.5" />
          <span>
            {restoreMut.isPending
              ? t('mon.backups.restoreDialog.submittingBtn')
              : isLiveMode
                ? t('mon.backups.restoreDialog.submitLiveBtn')
                : t('mon.backups.restoreDialog.submitManualBtn')}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
};

export const RestoreActionDialog: React.FC<RestoreActionDialogProps> = ({
  open,
  onOpenChange,
  record,
  restoreExecutionEnabled,
}) => {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('mon.backups.restoreDialog.title')}</DialogTitle>
          <DialogDescription>{t('mon.backups.restoreDialog.subtitle')}</DialogDescription>
        </DialogHeader>
        {open && (
          <RestoreActionBody
            key={record ? `restore-${record.id}` : 'restore-free'}
            record={record}
            restoreExecutionEnabled={restoreExecutionEnabled}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
