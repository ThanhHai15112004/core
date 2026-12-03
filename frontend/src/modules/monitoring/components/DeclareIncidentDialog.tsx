import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useAppMutation } from '@core/data';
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
import { monitoringApi } from '../services/monitoring.api';
import { INCIDENTS_OPS_KEYS } from '../services/incidents-ops.api';
import { MONITORING_KEYS } from '../context/monitoring-context';
import type { CreateIncidentInput } from '../types/monitoring.types';

interface DeclareIncidentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SEVERITIES: readonly CreateIncidentInput['severity'][] = ['P1', 'P2', 'P3', 'P4'];

export const DeclareIncidentDialog: React.FC<DeclareIncidentDialogProps> = ({ open, onOpenChange }) => {
  const { t } = useLocale();
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState<CreateIncidentInput['severity']>('P2');
  const [alertCode, setAlertCode] = useState('MANUAL_INCIDENT');
  const [description, setDescription] = useState('');

  const mutation = useAppMutation({
    mutationFn: (payload: CreateIncidentInput) => monitoringApi.createIncident(payload),
    invalidate: [
      MONITORING_KEYS.overview,
      MONITORING_KEYS.sidebarSummary,
      INCIDENTS_OPS_KEYS.all,
    ],
    success: t('mon.incident.created'),
    onSuccess: () => {
      setTitle('');
      setDescription('');
      setSeverity('P2');
      setAlertCode('MANUAL_INCIDENT');
      onOpenChange(false);
    },
  });

  const canSubmit = title.trim().length >= 3 && alertCode.trim().length >= 2 && !mutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    mutation.mutate({
      title: title.trim(),
      severity,
      alertCode: alertCode.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-crit-fg" />
              {t('mon.incident.modalTitle')}
            </DialogTitle>
            <DialogDescription>{t('mon.incident.modalDesc')}</DialogDescription>
          </DialogHeader>

          <DialogBody className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              {t('mon.incident.titleLabel')}
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('mon.incident.titlePlaceholder')}
                required
                minLength={3}
                maxLength={240}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                {t('mon.incident.severityLabel')}
                <Select value={severity} onValueChange={(v) => setSeverity(v as CreateIncidentInput['severity'])}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SEVERITIES.map((sev) => (
                      <SelectItem key={sev} value={sev}>
                        {sev}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                {t('mon.incident.alertCodeLabel')}
                <Input
                  value={alertCode}
                  onChange={(e) => setAlertCode(e.target.value)}
                  className="font-mono"
                  required
                  minLength={2}
                  maxLength={100}
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              {t('mon.incident.descLabel')}
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('mon.incident.descPlaceholder')}
                rows={3}
                maxLength={2000}
                className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-sm text-fg placeholder:text-faint focus-visible:border-focus focus-visible:outline-none"
              />
            </label>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              {t('ui.action.cancel')}
            </Button>
            <Button type="submit" variant="danger" disabled={!canSubmit}>
              {t('mon.incident.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
