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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import type { DrSyncScope } from '../../types/dr-ops.types';

interface DrRunSyncDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const DrRunSyncDialog: React.FC<DrRunSyncDialogProps> = ({ open, onOpenChange }) => {
  const { t } = useLocale();
  const [scope, setScope] = useState<DrSyncScope>('FULL');

  const syncMut = useAppMutation({
    mutationFn: (selectedScope: DrSyncScope) => drOpsApi.runSync({ scope: selectedScope }),
    invalidate: [DR_OPS_KEYS.all],
    success: (res) => t('mon.dr.syncDialog.success', { code: res.syncCode }),
    error: t('mon.dr.syncDialog.error'),
    onSuccess: () => onOpenChange(false),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    syncMut.mutate(scope);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('mon.dr.syncDialog.title')}</DialogTitle>
          <DialogDescription>{t('mon.dr.syncDialog.subtitle')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <DialogBody className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
              <span>{t('mon.dr.syncDialog.scopeLabel')}</span>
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
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={syncMut.isPending}
            >
              {t('ui.action.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={syncMut.isPending}>
              <Play className="size-3.5" />
              <span>
                {syncMut.isPending
                  ? t('mon.dr.syncDialog.submittingBtn')
                  : t('mon.dr.syncDialog.submitBtn')}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
