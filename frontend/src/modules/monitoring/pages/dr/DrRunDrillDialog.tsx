import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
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
  Textarea,
} from '@core/ui/primitives';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import type { DrDrillType, RunDrDrillInput } from '../../types/dr-ops.types';

interface DrRunDrillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type ManualDrillType = Exclude<DrDrillType, 'SCHEDULED_SIMULATION'>;

const DrRunDrillBody: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useLocale();
  const [drillType, setDrillType] = useState<ManualDrillType>('MANUAL_SIMULATION');
  const [scenario, setScenario] = useState('');
  const [measuredRpo, setMeasuredRpo] = useState('');
  const [measuredRto, setMeasuredRto] = useState('');
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const drillMut = useAppMutation({
    mutationFn: (payload: RunDrDrillInput) => drOpsApi.runDrill(payload),
    invalidate: [DR_OPS_KEYS.all],
    success: (res) =>
      res.status === 'PASSED'
        ? t('mon.dr.drillDialog.successPassed', { code: res.drillCode })
        : t('mon.dr.drillDialog.successFailed', { code: res.drillCode }),
    error: t('mon.dr.drillDialog.error'),
    onSuccess: onClose,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedScenario = scenario.trim();
    if (trimmedScenario && trimmedScenario.length < 3) {
      setFormError(t('mon.dr.drillDialog.validation.scenarioTooShort'));
      return;
    }

    const rpoVal = measuredRpo.trim() !== '' ? Number(measuredRpo) : undefined;
    const rtoVal = measuredRto.trim() !== '' ? Number(measuredRto) : undefined;

    drillMut.mutate({
      drillType,
      scenario: trimmedScenario || undefined,
      measuredRpoSeconds: rpoVal !== undefined && Number.isFinite(rpoVal) ? rpoVal : undefined,
      measuredRtoSeconds: rtoVal !== undefined && Number.isFinite(rtoVal) ? rtoVal : undefined,
      lessonsLearned: lessonsLearned.trim() || undefined,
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

        <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
          <span>{t('mon.dr.drillDialog.typeLabel')}</span>
          <Select
            value={drillType}
            onValueChange={(v) => setDrillType(v as ManualDrillType)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="MANUAL_SIMULATION">
                {t('mon.dr.drillType.MANUAL_SIMULATION')}
              </SelectItem>
              <SelectItem value="LIVE_GAME_DAY">{t('mon.dr.drillType.LIVE_GAME_DAY')}</SelectItem>
              <SelectItem value="TABLETOP">{t('mon.dr.drillType.TABLETOP')}</SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
          <span>{t('mon.dr.drillDialog.scenarioLabel')}</span>
          <Input
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            placeholder={t('mon.dr.drillDialog.scenarioPlaceholder')}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.drillDialog.measuredRpoLabel')}</span>
            <Input
              type="number"
              min={0}
              max={604800}
              value={measuredRpo}
              onChange={(e) => setMeasuredRpo(e.target.value)}
              className="tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.drillDialog.measuredRtoLabel')}</span>
            <Input
              type="number"
              min={0}
              max={604800}
              value={measuredRto}
              onChange={(e) => setMeasuredRto(e.target.value)}
              className="tabular-nums"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
          <span>{t('mon.dr.drillDialog.lessonsLabel')}</span>
          <Textarea
            value={lessonsLearned}
            onChange={(e) => setLessonsLearned(e.target.value)}
            placeholder={t('mon.dr.drillDialog.lessonsPlaceholder')}
            rows={3}
          />
        </label>
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={drillMut.isPending}>
          {t('ui.action.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={drillMut.isPending}>
          <CheckCircle2 className="size-3.5" />
          <span>
            {drillMut.isPending
              ? t('mon.dr.drillDialog.submittingBtn')
              : t('mon.dr.drillDialog.submitBtn')}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
};

export const DrRunDrillDialog: React.FC<DrRunDrillDialogProps> = ({ open, onOpenChange }) => {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('mon.dr.drillDialog.title')}</DialogTitle>
          <DialogDescription>{t('mon.dr.drillDialog.subtitle')}</DialogDescription>
        </DialogHeader>
        {open && <DrRunDrillBody onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
};
