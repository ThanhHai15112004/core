import React, { useState } from 'react';
import { useLocale } from '@core/i18n/index';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import {
  ALL_INCIDENT_SEVERITIES,
  ALL_INCIDENT_SOURCES,
  type AlertOwnerMappingView,
  type CreateOwnerMappingInput,
  type CreateRunbookInput,
  type IncidentRunbookView,
  type IncidentSeverity,
  type IncidentSeverityPolicyView,
  type IncidentSource,
  type UpdateOwnerMappingInput,
  type UpdateRunbookInput,
  type UpdateSeverityPolicyInput,
} from '../../types/incidents-ops.types';
import { linesToSteps, stepsToLines } from './incidents-format';

/* ── Policy Dialog ── */
const PolicyFormInner: React.FC<{
  policy: IncidentSeverityPolicyView;
  loading: boolean;
  onCancel: () => void;
  onSave: (severity: IncidentSeverity, input: UpdateSeverityPolicyInput) => void;
}> = ({ policy, loading, onCancel, onSave }) => {
  const { t } = useLocale();
  const [name, setName] = useState(policy.name);
  const [description, setDescription] = useState(policy.description ?? '');
  const [responseSla, setResponseSla] = useState(String(policy.responseSlaMinutes));
  const [resolutionSla, setResolutionSla] = useState(String(policy.resolutionSlaMinutes));
  const [autoEscalate, setAutoEscalate] = useState(policy.autoEscalate);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(policy.severity, {
      name: name.trim(),
      description: description.trim() || null,
      responseSlaMinutes: Math.max(1, Number(responseSla) || 1),
      resolutionSlaMinutes: Math.max(1, Number(resolutionSla) || 1),
      autoEscalate,
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogHeader>
        <DialogTitle>
          {t('mon.incidents.governanceTab.policyModalTitle', {
            severity: policy.severity,
          })}
        </DialogTitle>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.policyFields.name')}</span>
          <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.policyFields.description')}</span>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.policyFields.responseSlaMinutes')}</span>
            <Input
              type="number"
              min={1}
              max={43200}
              value={responseSla}
              onChange={(e) => setResponseSla(e.target.value)}
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.policyFields.resolutionSlaMinutes')}</span>
            <Input
              type="number"
              min={1}
              max={129600}
              value={resolutionSla}
              onChange={(e) => setResolutionSla(e.target.value)}
              required
            />
          </label>
        </div>
        <label className="flex items-center justify-between gap-2 text-xs text-fg-2">
          <span>{t('mon.incidents.governanceTab.policyFields.autoEscalate')}</span>
          <Switch checked={autoEscalate} onCheckedChange={setAutoEscalate} />
        </label>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" disabled={loading} onClick={onCancel}>
          <span>{t('mon.incidents.common.cancel')}</span>
        </Button>
        <Button type="submit" variant="primary" disabled={loading || name.trim().length < 2}>
          <span>{t('mon.incidents.governanceTab.policySaveBtn')}</span>
        </Button>
      </DialogFooter>
    </form>
  );
};

export const PolicyEditDialog: React.FC<{
  policy: IncidentSeverityPolicyView | null;
  open: boolean;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (severity: IncidentSeverity, input: UpdateSeverityPolicyInput) => void;
}> = ({ policy, open, loading, onOpenChange, onSave }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-md">
      {policy && (
        <PolicyFormInner
          key={policy.severity}
          policy={policy}
          loading={loading}
          onCancel={() => onOpenChange(false)}
          onSave={onSave}
        />
      )}
    </DialogContent>
  </Dialog>
);

/* ── Runbook Dialog ── */
const RunbookFormInner: React.FC<{
  runbook: IncidentRunbookView | null;
  loading: boolean;
  onCancel: () => void;
  onCreate: (input: CreateRunbookInput) => void;
  onUpdate: (id: number, input: UpdateRunbookInput) => void;
}> = ({ runbook, loading, onCancel, onCreate, onUpdate }) => {
  const { t } = useLocale();
  const isEdit = Boolean(runbook);

  const [code, setCode] = useState(runbook?.code ?? '');
  const [title, setTitle] = useState(runbook?.title ?? '');
  const [alertCode, setAlertCode] = useState(runbook?.alertCode ?? '');
  const [defaultSeverity, setDefaultSeverity] = useState<IncidentSeverity>(
    runbook?.defaultSeverity ?? 'P2',
  );
  const [description, setDescription] = useState(runbook?.description ?? '');
  const [triageRaw, setTriageRaw] = useState(stepsToLines(runbook?.triageSteps ?? []));
  const [mitigationRaw, setMitigationRaw] = useState(
    stepsToLines(runbook?.mitigationSteps ?? []),
  );
  const [verificationRaw, setVerificationRaw] = useState(
    stepsToLines(runbook?.verificationSteps ?? []),
  );
  const [isActive, setIsActive] = useState(runbook?.isActive ?? true);

  const triageSteps = linesToSteps(triageRaw);
  const mitigationSteps = linesToSteps(mitigationRaw);
  const verificationSteps = linesToSteps(verificationRaw);

  const canSubmit =
    !loading &&
    title.trim().length >= 3 &&
    triageSteps.length >= 1 &&
    mitigationSteps.length >= 1 &&
    (isEdit || code.trim().length >= 2);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (runbook) {
      onUpdate(runbook.id, {
        title: title.trim(),
        description: description.trim() || null,
        alertCode: alertCode.trim() || null,
        defaultSeverity,
        triageSteps,
        mitigationSteps,
        verificationSteps,
        isActive,
      });
    } else {
      onCreate({
        code: code.trim(),
        title: title.trim(),
        description: description.trim() || null,
        alertCode: alertCode.trim() || null,
        defaultSeverity,
        triageSteps,
        mitigationSteps,
        verificationSteps,
        isActive,
      });
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogHeader>
        <DialogTitle>
          {runbook
            ? t('mon.incidents.governanceTab.runbookModalEdit', { code: runbook.code })
            : t('mon.incidents.governanceTab.runbookModalCreate')}
        </DialogTitle>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-3">
        {!isEdit && (
          <label className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.runbookFields.code')}</span>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              minLength={2}
              className="font-mono"
            />
          </label>
        )}

        <label className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.runbookFields.title')}</span>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.runbookFields.alertCode')}</span>
            <Input
              value={alertCode}
              onChange={(e) => setAlertCode(e.target.value)}
              className="font-mono"
            />
          </label>
          <div className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.runbookFields.defaultSeverity')}</span>
            <Select
              value={defaultSeverity}
              onValueChange={(v) => setDefaultSeverity(v as IncidentSeverity)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_INCIDENT_SEVERITIES.map((sev) => (
                  <SelectItem key={sev} value={sev}>
                    {t(`mon.incidents.severity.${sev}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <label className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.runbookFields.description')}</span>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>

        <label className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.runbookFields.triageSteps')}</span>
          <textarea
            value={triageRaw}
            onChange={(e) => setTriageRaw(e.target.value)}
            rows={3}
            required
            className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-xs text-fg focus-visible:border-focus focus-visible:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.runbookFields.mitigationSteps')}</span>
          <textarea
            value={mitigationRaw}
            onChange={(e) => setMitigationRaw(e.target.value)}
            rows={3}
            required
            className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-xs text-fg focus-visible:border-focus focus-visible:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.runbookFields.verificationSteps')}</span>
          <textarea
            value={verificationRaw}
            onChange={(e) => setVerificationRaw(e.target.value)}
            rows={2}
            className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-xs text-fg focus-visible:border-focus focus-visible:outline-none"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-fg-2">
          <span>{t('mon.incidents.governanceTab.runbookFields.isActive')}</span>
          <Switch checked={isActive} onCheckedChange={setIsActive} />
        </label>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" disabled={loading} onClick={onCancel}>
          <span>{t('mon.incidents.common.cancel')}</span>
        </Button>
        <Button type="submit" variant="primary" disabled={!canSubmit}>
          <span>{t('mon.incidents.common.save')}</span>
        </Button>
      </DialogFooter>
    </form>
  );
};

export const RunbookFormDialog: React.FC<{
  runbook: IncidentRunbookView | null;
  open: boolean;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: CreateRunbookInput) => void;
  onUpdate: (id: number, input: UpdateRunbookInput) => void;
}> = ({ runbook, open, loading, onOpenChange, onCreate, onUpdate }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-xl">
      {open && (
        <RunbookFormInner
          key={runbook ? `edit-${runbook.id}` : 'new'}
          runbook={runbook}
          loading={loading}
          onCancel={() => onOpenChange(false)}
          onCreate={onCreate}
          onUpdate={onUpdate}
        />
      )}
    </DialogContent>
  </Dialog>
);

/* ── Owner Mapping Dialog ── */
const OwnerMappingFormInner: React.FC<{
  mapping: AlertOwnerMappingView | null;
  runbooks: readonly IncidentRunbookView[];
  loading: boolean;
  onCancel: () => void;
  onCreate: (input: CreateOwnerMappingInput) => void;
  onUpdate: (id: number, input: UpdateOwnerMappingInput) => void;
}> = ({ mapping, runbooks, loading, onCancel, onCreate, onUpdate }) => {
  const { t } = useLocale();
  const isEdit = Boolean(mapping);

  const [alertCode, setAlertCode] = useState(mapping?.alertCode ?? '');
  const [alertName, setAlertName] = useState(mapping?.alertName ?? '');
  const [source, setSource] = useState<IncidentSource>(mapping?.source ?? 'SIEM');
  const [defaultSeverity, setDefaultSeverity] = useState<IncidentSeverity>(
    mapping?.defaultSeverity ?? 'P2',
  );
  const [ownerUserId, setOwnerUserId] = useState(String(mapping?.ownerUserId ?? 1));
  const [backupOwnerUserId, setBackupOwnerUserId] = useState(
    mapping?.backupOwnerUserId ? String(mapping.backupOwnerUserId) : '',
  );
  const [runbookId, setRunbookId] = useState(
    mapping?.runbookId ? String(mapping.runbookId) : '__none__',
  );
  const [notifyChannels, setNotifyChannels] = useState(
    (mapping?.notifyChannels ?? ['IN_APP']).join(', '),
  );
  const [isEnabled, setIsEnabled] = useState(mapping?.isEnabled ?? true);

  const ownerNum = Number(ownerUserId);
  const canSubmit =
    !loading &&
    alertName.trim().length >= 2 &&
    Number.isInteger(ownerNum) &&
    ownerNum > 0 &&
    (isEdit || alertCode.trim().length >= 2);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const backup = backupOwnerUserId.trim() ? Number(backupOwnerUserId) : null;
    const rb = runbookId === '__none__' ? null : Number(runbookId);
    const channels = notifyChannels
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (mapping) {
      onUpdate(mapping.id, {
        alertName: alertName.trim(),
        source,
        defaultSeverity,
        ownerUserId: ownerNum,
        backupOwnerUserId: backup && backup > 0 ? backup : null,
        runbookId: rb,
        notifyChannels: channels.length > 0 ? channels : ['IN_APP'],
        isEnabled,
      });
    } else {
      onCreate({
        alertCode: alertCode.trim(),
        alertName: alertName.trim(),
        source,
        defaultSeverity,
        ownerUserId: ownerNum,
        backupOwnerUserId: backup && backup > 0 ? backup : null,
        runbookId: rb,
        notifyChannels: channels.length > 0 ? channels : ['IN_APP'],
        isEnabled,
      });
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogHeader>
        <DialogTitle>
          {mapping
            ? t('mon.incidents.governanceTab.ownerModalEdit', { code: mapping.alertCode })
            : t('mon.incidents.governanceTab.ownerModalCreate')}
        </DialogTitle>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-3">
        {!isEdit && (
          <label className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.ownerFields.alertCode')}</span>
            <Input
              value={alertCode}
              onChange={(e) => setAlertCode(e.target.value)}
              required
              minLength={2}
              className="font-mono"
            />
          </label>
        )}

        <label className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.ownerFields.alertName')}</span>
          <Input
            value={alertName}
            onChange={(e) => setAlertName(e.target.value)}
            required
            minLength={2}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.ownerFields.source')}</span>
            <Select value={source} onValueChange={(v) => setSource(v as IncidentSource)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_INCIDENT_SOURCES.map((src) => (
                  <SelectItem key={src} value={src}>
                    {t(`mon.incidents.source.${src}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.ownerFields.defaultSeverity')}</span>
            <Select
              value={defaultSeverity}
              onValueChange={(v) => setDefaultSeverity(v as IncidentSeverity)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_INCIDENT_SEVERITIES.map((sev) => (
                  <SelectItem key={sev} value={sev}>
                    {t(`mon.incidents.severity.${sev}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.ownerFields.ownerUserId')}</span>
            <Input
              type="number"
              min={1}
              value={ownerUserId}
              onChange={(e) => setOwnerUserId(e.target.value)}
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            <span>{t('mon.incidents.governanceTab.ownerFields.backupOwnerUserId')}</span>
            <Input
              type="number"
              min={1}
              value={backupOwnerUserId}
              onChange={(e) => setBackupOwnerUserId(e.target.value)}
            />
          </label>
        </div>

        <div className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.ownerFields.runbookId')}</span>
          <Select value={runbookId} onValueChange={setRunbookId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">
                {t('mon.incidents.governanceTab.ownerFields.noRunbook')}
              </SelectItem>
              {runbooks.map((rb) => (
                <SelectItem key={rb.id} value={String(rb.id)}>
                  {rb.code} · {rb.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <label className="flex flex-col gap-1 text-xs text-muted">
          <span>{t('mon.incidents.governanceTab.ownerFields.notifyChannels')}</span>
          <Input
            value={notifyChannels}
            onChange={(e) => setNotifyChannels(e.target.value)}
            className="font-mono"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-fg-2">
          <span>{t('mon.incidents.governanceTab.ownerFields.isEnabled')}</span>
          <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
        </label>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" disabled={loading} onClick={onCancel}>
          <span>{t('mon.incidents.common.cancel')}</span>
        </Button>
        <Button type="submit" variant="primary" disabled={!canSubmit}>
          <span>{t('mon.incidents.common.save')}</span>
        </Button>
      </DialogFooter>
    </form>
  );
};

export const OwnerMappingFormDialog: React.FC<{
  mapping: AlertOwnerMappingView | null;
  runbooks: readonly IncidentRunbookView[];
  open: boolean;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: CreateOwnerMappingInput) => void;
  onUpdate: (id: number, input: UpdateOwnerMappingInput) => void;
}> = ({ mapping, runbooks, open, loading, onOpenChange, onCreate, onUpdate }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-lg">
      {open && (
        <OwnerMappingFormInner
          key={mapping ? `edit-${mapping.id}` : 'new'}
          mapping={mapping}
          runbooks={runbooks}
          loading={loading}
          onCancel={() => onOpenChange(false)}
          onCreate={onCreate}
          onUpdate={onUpdate}
        />
      )}
    </DialogContent>
  </Dialog>
);
