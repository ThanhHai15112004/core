import React, { useMemo, useState } from 'react';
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
} from '@core/ui/primitives';
import { ConfirmDialog, DataTable, type ColumnDef } from '@core/ui/blocks';
import type { JobBulkRetryDto, JobBulkRetryItemDto } from '../../types/jobs-ops.types';
import { parseBulkRetryReasonKey, summarizeBulkRetry } from './jobs-format';

export interface CancelJobTarget {
  id: string;
  queue: string;
  type: string;
  mode: 'removed' | 'cooperative' | null;
}

export interface RemoveJobTarget {
  id: string;
  queue: string;
  type: string;
}

interface CancelJobDialogProps {
  target: CancelJobTarget | null;
  open: boolean;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string | null) => void;
}

export const CancelJobDialog: React.FC<CancelJobDialogProps> = ({
  target,
  open,
  loading,
  onOpenChange,
  onConfirm,
}) => {
  const { t } = useLocale();
  const [reason, setReason] = useState('');

  const handleOpenChange = (next: boolean) => {
    if (!next) setReason('');
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {target ? t('mon.jobs.dialogs.cancelTitle', { id: target.id }) : ''}
          </DialogTitle>
          <DialogDescription>
            {target?.mode === 'cooperative'
              ? t('mon.jobs.dialogs.cancelModeCooperative')
              : t('mon.jobs.dialogs.cancelModeRemoved')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-3">
          {target && (
            <div className="rounded-md border border-border bg-panel-2 px-3 py-2 font-mono text-xs text-fg-2">
              {target.type} · {target.queue}
            </div>
          )}
          <label className="flex flex-col gap-1.5 text-sm text-fg-2">
            <span>{t('mon.jobs.dialogs.cancelReasonLabel')}</span>
            <Input
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('mon.jobs.dialogs.cancelReasonPlaceholder')}
              autoFocus
            />
          </label>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => handleOpenChange(false)} disabled={loading}>
            <span>{t('ui.action.cancel')}</span>
          </Button>
          <Button
            variant="destructive"
            disabled={loading}
            onClick={() => onConfirm(reason.trim() || null)}
          >
            <span>{t('mon.jobs.dialogs.cancelConfirmBtn')}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

interface RemoveJobDialogProps {
  target: RemoveJobTarget | null;
  open: boolean;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export const RemoveJobDialog: React.FC<RemoveJobDialogProps> = ({
  target,
  open,
  loading,
  onOpenChange,
  onConfirm,
}) => {
  const { t } = useLocale();

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={target ? t('mon.jobs.dialogs.removeTitle', { id: target.id }) : ''}
      description={t('mon.jobs.dialogs.removeDesc')}
      confirmLabel={t('mon.jobs.dialogs.removeConfirmBtn')}
      tone="danger"
      loading={loading}
      onConfirm={onConfirm}
    />
  );
};

interface BulkRetryConfirmDialogProps {
  count: number;
  open: boolean;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export const BulkRetryConfirmDialog: React.FC<BulkRetryConfirmDialogProps> = ({
  count,
  open,
  loading,
  onOpenChange,
  onConfirm,
}) => {
  const { t } = useLocale();

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('mon.jobs.dialogs.bulkRetryTitle', { count })}
      description={t('mon.jobs.dialogs.bulkRetryDesc')}
      confirmLabel={t('mon.jobs.dialogs.bulkRetryConfirmBtn')}
      loading={loading}
      onConfirm={onConfirm}
    />
  );
};

interface BulkRetryResultDialogProps {
  result: JobBulkRetryDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const BulkRetryResultDialog: React.FC<BulkRetryResultDialogProps> = ({
  result,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();

  const summary = useMemo(() => summarizeBulkRetry(result?.items ?? []), [result?.items]);

  const columns = useMemo<ColumnDef<JobBulkRetryItemDto>[]>(
    () => [
      {
        accessorKey: 'queue',
        header: t('mon.jobs.dialogs.bulkColumns.queue'),
        meta: { mono: true },
      },
      {
        accessorKey: 'id',
        header: t('mon.jobs.dialogs.bulkColumns.id'),
        meta: { mono: true, truncate: true },
      },
      {
        accessorKey: 'result',
        header: t('mon.jobs.dialogs.bulkColumns.result'),
        cell: ({ row }) => {
          const r = row.original.result;
          const tone = r === 'retried' ? 'ok' : r === 'skipped' ? 'warn' : 'crit';
          return (
            <Badge tone={tone} size="xs">
              <span>{t(`mon.jobs.dialogs.bulkItemResult.${r}`)}</span>
            </Badge>
          );
        },
      },
      {
        id: 'reason',
        header: t('mon.jobs.dialogs.bulkColumns.reason'),
        cell: ({ row }) => {
          const parsed = parseBulkRetryReasonKey(row.original.reason);
          if (!parsed) return <span className="text-faint">{t('ui.state.empty')}</span>;
          if (parsed.kind === 'state') {
            return (
              <span className="text-xs text-muted">
                {t('mon.jobs.dialogs.bulkItemReason.STATE', { state: parsed.state })}
              </span>
            );
          }
          const knownKey = `mon.jobs.dialogs.bulkItemReason.${parsed.code}`;
          const translated = t(knownKey);
          return (
            <span className="text-xs text-muted">
              {translated === knownKey ? parsed.code : translated}
            </span>
          );
        },
      },
    ],
    [t],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('mon.jobs.dialogs.bulkResultTitle')}</DialogTitle>
          <DialogDescription>
            <span className="inline-flex flex-wrap items-center gap-2 pt-1">
              <Badge tone="ok" size="xs">
                <span>{t('mon.jobs.dialogs.bulkSummaryRetried', { count: summary.retried })}</span>
              </Badge>
              <Badge tone={summary.skipped > 0 ? 'warn' : undefined} size="xs">
                <span>{t('mon.jobs.dialogs.bulkSummarySkipped', { count: summary.skipped })}</span>
              </Badge>
              <Badge tone={summary.failed > 0 ? 'crit' : undefined} size="xs">
                <span>{t('mon.jobs.dialogs.bulkSummaryFailed', { count: summary.failed })}</span>
              </Badge>
            </span>
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <DataTable
            data={result?.items ?? []}
            columns={columns}
            getRowId={(r) => `${r.queue}|${r.id}`}
            maxHeight={340}
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="default" onClick={() => onOpenChange(false)}>
            <span>{t('mon.jobs.dialogs.closeBtn')}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
