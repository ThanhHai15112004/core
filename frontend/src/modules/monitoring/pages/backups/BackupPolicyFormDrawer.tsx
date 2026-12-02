import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import { DetailSection, DetailSheet } from '@core/ui/blocks';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../../services/backup-ops.api';
import type {
  BackupPolicyView,
  BackupTargetType,
  CreateBackupPolicyInput,
  UpdateBackupPolicyInput,
} from '../../types/backup-ops.types';
import { describeCronExpression, isValidFiveFieldCron } from './backup-format';

interface BackupPolicyFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  policy: BackupPolicyView | null;
}

const CODE_REGEX = /^[A-Z0-9_]{3,80}$/;
const PREFIX_REGEX = /^[a-zA-Z0-9/_-]{1,120}$/;

const CRON_PRESETS: readonly { labelKey: string; cron: string }[] = [
  { labelKey: 'mon.backups.policyForm.presetHourly6', cron: '0 */6 * * *' },
  { labelKey: 'mon.backups.policyForm.presetDaily2am', cron: '0 2 * * *' },
  { labelKey: 'mon.backups.policyForm.presetWeeklySun', cron: '0 3 * * 0' },
];

const BackupPolicyFormBody: React.FC<{
  policy: BackupPolicyView | null;
  onClose: () => void;
}> = ({ policy, onClose }) => {
  const { t } = useLocale();
  const isEdit = Boolean(policy);

  const [code, setCode] = useState(policy?.code ?? '');
  const [name, setName] = useState(policy?.name ?? '');
  const [targetType, setTargetType] = useState<BackupTargetType>(policy?.targetType ?? 'DATABASE');
  const [scheduleCron, setScheduleCron] = useState(policy?.scheduleCron ?? '0 2 * * *');
  const [timezone, setTimezone] = useState(policy?.timezone ?? 'Asia/Ho_Chi_Minh');
  const [storagePrefix, setStoragePrefix] = useState(policy?.storagePrefix ?? 'backups');
  const [retentionDays, setRetentionDays] = useState(String(policy?.retentionDays ?? 14));
  const [maxKeepCount, setMaxKeepCount] = useState(String(policy?.maxKeepCount ?? 30));
  const [staleThresholdHours, setStaleThresholdHours] = useState(
    String(policy?.staleThresholdHours ?? 26),
  );
  const [isEnabled, setIsEnabled] = useState(policy?.isEnabled ?? true);
  const [encryptionEnabled, setEncryptionEnabled] = useState(policy?.encryptionEnabled ?? true);
  const [compressionEnabled, setCompressionEnabled] = useState(policy?.compressionEnabled ?? true);
  const [autoVerifyDrill, setAutoVerifyDrill] = useState(policy?.autoVerifyDrill ?? true);
  const [alertOnFailure, setAlertOnFailure] = useState(policy?.alertOnFailure ?? true);
  const [formError, setFormError] = useState<string | null>(null);

  const createMut = useAppMutation({
    mutationFn: (payload: CreateBackupPolicyInput) => backupOpsApi.createPolicy(payload),
    invalidate: [BACKUP_OPS_KEYS.all],
    success: t('mon.backups.policyForm.createSuccess', { code: code.trim().toUpperCase() }),
    error: t('mon.backups.policyForm.saveError'),
    onSuccess: onClose,
  });

  const updateMut = useAppMutation({
    mutationFn: (payload: { id: number; data: UpdateBackupPolicyInput }) =>
      backupOpsApi.updatePolicy(payload.id, payload.data),
    invalidate: [BACKUP_OPS_KEYS.all],
    success: t('mon.backups.policyForm.updateSuccess', { code: policy?.code ?? '' }),
    error: t('mon.backups.policyForm.saveError'),
    onSuccess: onClose,
  });

  const pending = createMut.isPending || updateMut.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const normalizedCode = code.trim().toUpperCase();
    const trimmedName = name.trim();
    const trimmedCron = scheduleCron.trim();
    const trimmedPrefix = storagePrefix.trim();
    const numRetention = Number(retentionDays);
    const numMaxKeep = Number(maxKeepCount);
    const numStale = Number(staleThresholdHours);

    if (!isEdit && !CODE_REGEX.test(normalizedCode)) {
      setFormError(t('mon.backups.policyForm.validation.codeInvalid'));
      return;
    }
    if (trimmedName.length < 2) {
      setFormError(t('mon.backups.policyForm.validation.nameRequired'));
      return;
    }
    if (!isValidFiveFieldCron(trimmedCron)) {
      setFormError(t('mon.backups.policyForm.validation.cronInvalid'));
      return;
    }
    if (!PREFIX_REGEX.test(trimmedPrefix)) {
      setFormError(t('mon.backups.policyForm.validation.prefixInvalid'));
      return;
    }
    if (
      !Number.isInteger(numRetention) ||
      numRetention < 1 ||
      numRetention > 3650 ||
      !Number.isInteger(numMaxKeep) ||
      numMaxKeep < 1 ||
      numMaxKeep > 1000 ||
      !Number.isInteger(numStale) ||
      numStale < 1 ||
      numStale > 720
    ) {
      setFormError(t('mon.backups.policyForm.validation.numbersInvalid'));
      return;
    }

    if (isEdit && policy) {
      updateMut.mutate({
        id: policy.id,
        data: {
          name: trimmedName,
          scheduleCron: trimmedCron,
          timezone: timezone.trim() || 'Asia/Ho_Chi_Minh',
          storagePrefix: trimmedPrefix,
          retentionDays: numRetention,
          maxKeepCount: numMaxKeep,
          staleThresholdHours: numStale,
          isEnabled,
          encryptionEnabled,
          compressionEnabled,
          autoVerifyDrill,
          alertOnFailure,
        },
      });
    } else {
      createMut.mutate({
        code: normalizedCode,
        name: trimmedName,
        targetType,
        scheduleCron: trimmedCron,
        timezone: timezone.trim() || 'Asia/Ho_Chi_Minh',
        storagePrefix: trimmedPrefix,
        retentionDays: numRetention,
        maxKeepCount: numMaxKeep,
        staleThresholdHours: numStale,
        isEnabled,
        encryptionEnabled,
        compressionEnabled,
        autoVerifyDrill,
        alertOnFailure,
      });
    }
  };

  const cronPreviewText = isValidFiveFieldCron(scheduleCron)
    ? t('mon.backups.policyForm.cronPreview', { desc: describeCronExpression(scheduleCron, t) })
    : t('mon.backups.policyForm.validation.cronInvalid');

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5 px-5 py-4">
      {formError && (
        <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 text-xs text-crit-fg">
          {formError}
        </div>
      )}

      <DetailSection title={t('mon.backups.policies.cols.policy')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.policyForm.codeLabel')}</span>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder={t('mon.backups.policyForm.codePlaceholder')}
              disabled={isEdit}
              className="font-mono uppercase"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.policyForm.targetLabel')}</span>
            <Select
              value={targetType}
              onValueChange={(v) => setTargetType(v as BackupTargetType)}
              disabled={isEdit}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DATABASE">{t('mon.backups.target.DATABASE')}</SelectItem>
                <SelectItem value="STORAGE">{t('mon.backups.target.STORAGE')}</SelectItem>
              </SelectContent>
            </Select>
          </label>
        </div>

        <label className="mt-3 flex flex-col gap-1 text-xs font-medium text-fg-2">
          <span>{t('mon.backups.policyForm.nameLabel')}</span>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('mon.backups.policyForm.namePlaceholder')}
          />
        </label>
      </DetailSection>

      <DetailSection title={t('mon.backups.policies.cols.schedule')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.policyForm.cronLabel')}</span>
            <Input
              value={scheduleCron}
              onChange={(e) => setScheduleCron(e.target.value)}
              placeholder={t('mon.backups.policyForm.cronPlaceholder')}
              className="font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.policyForm.timezoneLabel')}</span>
            <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} className="font-mono" />
          </label>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-2xs">
          <span className="text-muted">{t('mon.backups.policyForm.presetsLabel')}</span>
          {CRON_PRESETS.map((preset) => (
            <button
              key={preset.cron}
              type="button"
              onClick={() => setScheduleCron(preset.cron)}
              className="rounded-md border border-border bg-panel-2 px-2 py-0.5 text-fg-2 transition-colors hover:border-primary/60 hover:text-fg"
            >
              {t(preset.labelKey)}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">{cronPreviewText}</p>
      </DetailSection>

      <DetailSection title={t('mon.backups.policies.cols.retention')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.policyForm.retentionDaysLabel')}</span>
            <Input
              type="number"
              min={1}
              max={3650}
              value={retentionDays}
              onChange={(e) => setRetentionDays(e.target.value)}
              className="tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.policyForm.maxKeepCountLabel')}</span>
            <Input
              type="number"
              min={1}
              max={1000}
              value={maxKeepCount}
              onChange={(e) => setMaxKeepCount(e.target.value)}
              className="tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.backups.policyForm.staleThresholdLabel')}</span>
            <Input
              type="number"
              min={1}
              max={720}
              value={staleThresholdHours}
              onChange={(e) => setStaleThresholdHours(e.target.value)}
              className="tabular-nums"
            />
          </label>
        </div>

        <label className="mt-3 flex flex-col gap-1 text-xs font-medium text-fg-2">
          <span>{t('mon.backups.policyForm.prefixLabel')}</span>
          <Input
            value={storagePrefix}
            onChange={(e) => setStoragePrefix(e.target.value)}
            className="font-mono"
          />
        </label>
      </DetailSection>

      <DetailSection title={t('mon.backups.policies.cols.protection')}>
        <div className="flex flex-col gap-2.5">
          {[
            {
              id: 'bkp-policy-enabled',
              label: t('mon.backups.policyForm.enabledToggle'),
              checked: isEnabled,
              onChange: setIsEnabled,
            },
            {
              id: 'bkp-policy-encrypt',
              label: t('mon.backups.policyForm.encryptionToggle'),
              checked: encryptionEnabled,
              onChange: setEncryptionEnabled,
            },
            {
              id: 'bkp-policy-compress',
              label: t('mon.backups.policyForm.compressionToggle'),
              checked: compressionEnabled,
              onChange: setCompressionEnabled,
            },
            {
              id: 'bkp-policy-drill',
              label: t('mon.backups.policyForm.autoDrillToggle'),
              checked: autoVerifyDrill,
              onChange: setAutoVerifyDrill,
            },
            {
              id: 'bkp-policy-alert',
              label: t('mon.backups.policyForm.alertToggle'),
              checked: alertOnFailure,
              onChange: setAlertOnFailure,
            },
          ].map((item) => (
            <label
              key={item.id}
              htmlFor={item.id}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/70 bg-panel-2/60 px-3 py-2 text-xs text-fg"
            >
              <span>{item.label}</span>
              <Switch id={item.id} checked={item.checked} onCheckedChange={item.onChange} />
            </label>
          ))}
        </div>
      </DetailSection>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
        <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
          {t('ui.action.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={pending}>
          <Save className="size-3.5" />
          <span>{t('mon.backups.policyForm.saveBtn')}</span>
        </Button>
      </div>
    </form>
  );
};

export const BackupPolicyFormDrawer: React.FC<BackupPolicyFormDrawerProps> = ({
  open,
  onOpenChange,
  policy,
}) => {
  const { t } = useLocale();
  const title = policy
    ? t('mon.backups.policyForm.editTitle', { code: policy.code })
    : t('mon.backups.policyForm.createTitle');

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      subtitle={t('mon.backups.policyForm.subtitle')}
      width="lg"
    >
      {open && (
        <BackupPolicyFormBody
          key={policy ? `edit-${policy.id}-${policy.updatedAt}` : 'create-policy'}
          policy={policy}
          onClose={() => onOpenChange(false)}
        />
      )}
    </DetailSheet>
  );
};
