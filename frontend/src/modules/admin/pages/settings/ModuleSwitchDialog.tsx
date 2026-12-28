import React, { useState } from 'react';
import { useLocale } from '@core/i18n/index';
import { ConfirmDialog } from '@core/ui/blocks';
import { Input } from '@core/ui/primitives';
import type { SwitchQuestion } from './module-switch-helpers';

const REASON_MAX_LENGTH = 255;

/** Hạ tầng mà nhiều phần đang dùng: bắt gõ lại tên trước khi tắt. */
const RISKY_INFRA: readonly string[] = ['redis', 'queue', 'storage'];

interface ModuleSwitchDialogProps {
  question: SwitchQuestion;
  title: string;
  nameOf: (code: string) => string;
  loading: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

/** Hộp hỏi lại trước khi tắt, hoặc khi bật một module cần bật thêm module khác. */
export const ModuleSwitchDialog: React.FC<ModuleSwitchDialogProps> = ({
  question,
  title,
  nameOf,
  loading,
  onConfirm,
  onCancel,
}) => {
  const { t } = useLocale();
  const [reason, setReason] = useState('');
  const { target, enabled, ownItems, otherModules, lockedDependents } = question;
  const isRiskyInfra = target.kind === 'infra' && RISKY_INFRA.includes(target.key);

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onCancel()}
      title={t(enabled ? 'admin.settings.switches.dialog.onTitle' : 'admin.settings.switches.dialog.offTitle', {
        name: title,
      })}
      description={t(
        enabled ? 'admin.settings.switches.dialog.onHint' : 'admin.settings.switches.dialog.offHint',
      )}
      impact={[...ownItems, ...otherModules].map(nameOf)}
      confirmLabel={t(enabled ? 'admin.settings.switches.on' : 'admin.settings.switches.off')}
      tone={enabled ? 'primary' : 'danger'}
      typeToConfirm={isRiskyInfra ? target.key : undefined}
      loading={loading}
      onConfirm={() => onConfirm(reason)}
    >
      {lockedDependents.length > 0 && (
        <p className="rounded-md border border-warn-border bg-warn-bg px-3 py-2 text-sm text-warn-fg">
          {t('admin.settings.switches.dialog.lockedWarning', {
            modules: lockedDependents.map(nameOf).join(', '),
          })}
        </p>
      )}
      {!enabled && (
        <label className="flex flex-col gap-1.5 text-sm text-fg-2">
          {t('admin.settings.switches.dialog.reason')}
          <Input
            value={reason}
            maxLength={REASON_MAX_LENGTH}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      )}
    </ConfirmDialog>
  );
};
