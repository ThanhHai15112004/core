import React, { useState } from 'react';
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
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type { ReportProjectInput } from '../../types/system-ops.types';

interface ReportProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ENVS = ['production', 'staging', 'development'] as const;

export const ReportProjectDialog: React.FC<ReportProjectDialogProps> = ({ open, onOpenChange }) => {
  const { t } = useLocale();
  const [projectCode, setProjectCode] = useState('');
  const [projectName, setProjectName] = useState('');
  const [environment, setEnvironment] = useState<string>('production');
  const [coreVersion, setCoreVersion] = useState('1.0.0');
  const [ownerTeam, setOwnerTeam] = useState('');
  const [notes, setNotes] = useState('');

  const mutation = useAppMutation({
    mutationFn: (payload: ReportProjectInput) => systemOpsApi.reportProject(payload),
    invalidate: [SYSTEM_OPS_KEYS.projects()],
    success: t('mon.releases.upgrades.reportSuccess'),
    onSuccess: () => {
      setProjectCode('');
      setProjectName('');
      setOwnerTeam('');
      setNotes('');
      onOpenChange(false);
    },
  });

  const canSubmit =
    projectCode.trim().length > 0 &&
    projectName.trim().length > 0 &&
    coreVersion.trim().length > 0 &&
    !mutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    mutation.mutate({
      projectCode: projectCode.trim(),
      projectName: projectName.trim(),
      environment,
      coreVersion: coreVersion.trim(),
      ownerTeam: ownerTeam.trim() || null,
      notes: notes.trim() || null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{t('mon.releases.upgrades.reportModalTitle')}</DialogTitle>
            <DialogDescription>{t('mon.releases.upgrades.reportModalDesc')}</DialogDescription>
          </DialogHeader>

          <DialogBody className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                {t('mon.releases.upgrades.reportCode')}
                <Input value={projectCode} onChange={(e) => setProjectCode(e.target.value)} className="font-mono" required />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                {t('mon.releases.upgrades.reportCoreVersion')}
                <Input value={coreVersion} onChange={(e) => setCoreVersion(e.target.value)} className="font-mono" required />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              {t('mon.releases.upgrades.reportName')}
              <Input value={projectName} onChange={(e) => setProjectName(e.target.value)} required />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                {t('mon.releases.upgrades.reportEnv')}
                <Select value={environment} onValueChange={setEnvironment}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ENVS.map((env) => (
                      <SelectItem key={env} value={env}>
                        {t(`mon.envName.${env}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                {t('mon.releases.upgrades.reportTeam')}
                <Input value={ownerTeam} onChange={(e) => setOwnerTeam(e.target.value)} />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              {t('mon.releases.upgrades.reportNotes')}
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              {t('ui.action.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={!canSubmit}>
              {t('mon.releases.upgrades.reportSubmit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
