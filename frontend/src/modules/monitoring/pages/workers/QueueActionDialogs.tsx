import React, { useMemo, useState } from 'react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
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
  Switch,
} from '@core/ui/primitives';
import { ConfirmDialog } from '@core/ui/blocks';
import { clampRetryCount } from './worker-format';

interface RetryFailedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queueName: string | null;
  availableFailed: number;
  retryFailedMax: number;
  loading: boolean;
  onConfirm: (queueName: string, count: number) => void;
}

export const RetryFailedDialog: React.FC<RetryFailedDialogProps> = ({
  open,
  onOpenChange,
  queueName,
  availableFailed,
  retryFailedMax,
  loading,
  onConfirm,
}) => {
  const { t } = useLocale();
  const maxAllowed = Math.max(1, Math.min(Math.max(availableFailed, 1), retryFailedMax));
  const [rawCount, setRawCount] = useState<string>(() =>
    String(clampRetryCount(Math.min(availableFailed || 1, 10), availableFailed || 1, retryFailedMax)),
  );

  const [prevOpenKey, setPrevOpenKey] = useState<string>('');
  const currentOpenKey = open && queueName ? `${queueName}-${availableFailed}-${retryFailedMax}` : '';
  if (currentOpenKey && currentOpenKey !== prevOpenKey) {
    setPrevOpenKey(currentOpenKey);
    const initial = clampRetryCount(
      Math.min(Math.max(availableFailed, 1), 10),
      Math.max(availableFailed, 1),
      retryFailedMax,
    );
    setRawCount(String(initial));
  }

  const parsedCount = Number(rawCount);
  const isValid =
    Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= maxAllowed;

  const presets = useMemo(() => {
    const out: number[] = [];
    for (const v of [10, 50, maxAllowed]) {
      if (v <= maxAllowed && !out.includes(v)) out.push(v);
    }
    return out;
  }, [maxAllowed]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('mon.workers.dialogs.retryFailed.title', { queue: queueName ?? NO_VALUE })}
          </DialogTitle>
          <DialogDescription>{t('mon.workers.dialogs.retryFailed.desc')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="retry-failed-count-input"
              className="text-xs font-semibold text-fg"
            >
              {t('mon.workers.dialogs.retryFailed.countLabel')}
            </label>
            <Input
              id="retry-failed-count-input"
              type="number"
              min={1}
              max={maxAllowed}
              value={rawCount}
              onChange={(e) => setRawCount(e.target.value)}
              className="font-mono tabular-nums"
            />
            <div className="text-2xs text-muted">
              {t('mon.workers.dialogs.retryFailed.maxHint', {
                failed: availableFailed,
                max: retryFailedMax,
              })}
            </div>
            {!isValid && (
              <div className="text-2xs text-crit-fg">
                {t('mon.workers.dialogs.retryFailed.invalidCount', { max: maxAllowed })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => (
              <Button
                key={preset}
                type="button"
                size="xs"
                variant={parsedCount === preset ? 'primary' : 'secondary'}
                onClick={() => setRawCount(String(preset))}
              >
                <span>
                  {preset === maxAllowed
                    ? t('mon.workers.dialogs.retryFailed.presetMax', { count: preset })
                    : String(preset)}
                </span>
              </Button>
            ))}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            variant="secondary"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {t('ui.action.cancel')}
          </Button>
          <Button
            variant="primary"
            disabled={!isValid || !queueName || loading}
            onClick={() => {
              if (queueName && isValid) {
                onConfirm(queueName, parsedCount);
              }
            }}
          >
            {t('mon.workers.dialogs.retryFailed.confirmBtn', {
              count: isValid ? parsedCount : 0,
            })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

interface DrainQueueDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queueName: string | null;
  loading: boolean;
  onConfirm: (queueName: string, includeDelayed: boolean) => void;
}

export const DrainQueueDialog: React.FC<DrainQueueDialogProps> = ({
  open,
  onOpenChange,
  queueName,
  loading,
  onConfirm,
}) => {
  const { t } = useLocale();
  const [includeDelayed, setIncludeDelayed] = useState(false);

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setIncludeDelayed(false);
        onOpenChange(o);
      }}
      tone="danger"
      typeToConfirm="DRAIN"
      title={t('mon.workers.dialogs.drain.title', { queue: queueName ?? NO_VALUE })}
      description={t('mon.workers.dialogs.drain.desc')}
      impact={[
        t('mon.workers.dialogs.drain.impact1'),
        t('mon.workers.dialogs.drain.impact2'),
      ]}
      confirmLabel={t('mon.workers.dialogs.drain.confirmBtn')}
      loading={loading}
      onConfirm={() => {
        if (queueName) {
          onConfirm(queueName, includeDelayed);
        }
      }}
    >
      <label
        htmlFor="drain-include-delayed"
        className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-panel-2/60 px-3 py-2.5"
      >
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-fg">
            {t('mon.workers.dialogs.drain.includeDelayedLabel')}
          </div>
          <div className="mt-0.5 text-2xs text-muted">
            {t('mon.workers.dialogs.drain.includeDelayedHint')}
          </div>
        </div>
        <Switch
          id="drain-include-delayed"
          checked={includeDelayed}
          onCheckedChange={setIncludeDelayed}
        />
      </label>
    </ConfirmDialog>
  );
};
