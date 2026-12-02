import React, { useState } from 'react';
import { GitCompare } from 'lucide-react';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import type { DrSyncScope, RunDrReconciliationInput } from '../../types/dr-ops.types';

interface DrRunReconciliationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultSwitchId?: number | null;
}

const DrRunReconciliationBody: React.FC<{
  defaultSwitchId?: number | null;
  onClose: () => void;
}> = ({ defaultSwitchId, onClose }) => {
  const { t } = useLocale();
  const [scope, setScope] = useState<DrSyncScope>('FULL');
  const [switchId, setSwitchId] = useState<string>(
    defaultSwitchId ? String(defaultSwitchId) : 'NONE',
  );

  const switchesQuery = useLiveQuery(
    DR_OPS_KEYS.switches({ page: 1, limit: 20 }),
    () => drOpsApi.listSwitches({ page: 1, limit: 20 }),
  );

  const recMut = useAppMutation({
    mutationFn: (payload: RunDrReconciliationInput) => drOpsApi.runReconciliation(payload),
    invalidate: [DR_OPS_KEYS.all],
    success: (res) =>
      res.totalDiscrepancies === 0
        ? t('mon.dr.reconcileDialog.successPassed', { code: res.reportCode })
        : t('mon.dr.reconcileDialog.successDiscrepancy', {
            code: res.reportCode,
            count: res.totalDiscrepancies,
          }),
    error: t('mon.dr.reconcileDialog.error'),
    onSuccess: onClose,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    recMut.mutate({
      scope,
      switchExecutionId: switchId !== 'NONE' ? Number(switchId) : null,
    });
  };

  const switches = switchesQuery.data?.data ?? [];

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
          <span>{t('mon.dr.reconcileDialog.scopeLabel')}</span>
          <Select value={scope} onValueChange={(v) => setScope(v as DrSyncScope)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="FULL">{t('mon.dr.syncScope.FULL')}</SelectItem>
              <SelectItem value="DATABASE">{t('mon.dr.syncScope.DATABASE')}</SelectItem>
              <SelectItem value="STORAGE">{t('mon.dr.syncScope.STORAGE')}</SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
          <span>{t('mon.dr.reconcileDialog.switchLabel')}</span>
          <Select value={switchId} onValueChange={setSwitchId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">{t('mon.dr.reconcileDialog.noSwitchOption')}</SelectItem>
              {switches.map((sw) => (
                <SelectItem key={sw.id} value={String(sw.id)}>
                  {`${sw.switchCode} (${sw.direction})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={recMut.isPending}>
          {t('ui.action.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={recMut.isPending}>
          <GitCompare className="size-3.5" />
          <span>
            {recMut.isPending
              ? t('mon.dr.reconcileDialog.submittingBtn')
              : t('mon.dr.reconcileDialog.submitBtn')}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
};

export const DrRunReconciliationDialog: React.FC<DrRunReconciliationDialogProps> = ({
  open,
  onOpenChange,
  defaultSwitchId,
}) => {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('mon.dr.reconcileDialog.title')}</DialogTitle>
          <DialogDescription>{t('mon.dr.reconcileDialog.subtitle')}</DialogDescription>
        </DialogHeader>
        {open && (
          <DrRunReconciliationBody
            key={defaultSwitchId ?? 'no-switch'}
            defaultSwitchId={defaultSwitchId}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
