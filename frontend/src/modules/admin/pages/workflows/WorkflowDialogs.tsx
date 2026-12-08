import React, { useState } from 'react';
import { GitBranch, Play, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@core/ui/primitives';
import type { OrganizationUnitItem } from '../../../organizations/types/organizations.types';
import {
  adminWorkflowsApi,
  type WorkflowDefinitionItem,
} from '../../services/admin-workflows.api';
import {
  WORKFLOW_CODE_REGEX,
  fromDateTimeLocal,
  splitCsv,
  toDateTimeLocal,
} from './workflow-helpers';

const ALL_UNITS = '__all_units__';

export const StartWorkflowInstanceDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  definitions: readonly WorkflowDefinitionItem[];
  onStarted: () => void;
}> = ({ open, onOpenChange, definitions, onStarted }) => {
  const { t } = useLocale();
  const [workflowCode, setWorkflowCode] = useState(definitions[0]?.code ?? '');
  const [entityType, setEntityType] = useState(definitions[0]?.targetEntityType ?? 'general');
  const [entityId, setEntityId] = useState('');
  const [title, setTitle] = useState('');
  const [dueHours, setDueHours] = useState('');

  const { mutate: runStart, isPending } = useAppMutation({
    mutationFn: () =>
      adminWorkflowsApi.startInstance({
        workflowCode: workflowCode.trim(),
        entityType: entityType.trim(),
        entityId: entityId.trim(),
        title: title.trim(),
        ...(dueHours.trim() ? { dueHoursOverride: Number(dueHours) } : {}),
      }),
    success: false,
    onSuccess: (created) => {
      toast.success(t('admin.workflows.toast.instanceStarted', { id: created.id }));
      setEntityId('');
      setTitle('');
      setDueHours('');
      onStarted();
      onOpenChange(false);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workflowCode.trim() || !entityType.trim() || !entityId.trim() || title.trim().length < 2) {
      toast.error(t('admin.workflows.instances.invalidStart'));
      return;
    }
    runStart(undefined);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Play className="size-4 text-primary" />
            <DialogTitle>{t('admin.workflows.instances.startTitle')}</DialogTitle>
          </div>
          <DialogDescription>{t('admin.workflows.instances.startDesc')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <DialogBody className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.workflows.instances.workflowLabel')}
              </label>
              <Select
                value={workflowCode || definitions[0]?.code || ''}
                onValueChange={(val) => {
                  setWorkflowCode(val);
                  const found = definitions.find((d) => d.code === val);
                  if (found) setEntityType(found.targetEntityType);
                }}
              >
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {definitions.map((def) => (
                    <SelectItem key={`${def.id}-${def.code}`} value={def.code}>
                      {`${def.name} (${def.code} v${def.version})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-fg-2">
                  {t('admin.workflows.instances.entityTypeLabel')}
                </label>
                <Input
                  required
                  value={entityType}
                  onChange={(e) => setEntityType(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-fg-2">
                  {t('admin.workflows.instances.entityIdLabel')}
                </label>
                <Input
                  required
                  value={entityId}
                  onChange={(e) => setEntityId(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.workflows.instances.titleLabel')}
              </label>
              <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.workflows.instances.dueHoursLabel')}
              </label>
              <Input
                type="number"
                min={1}
                max={720}
                value={dueHours}
                onChange={(e) => setDueHours(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.workflows.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {isPending
                ? t('admin.workflows.actions.saving')
                : t('admin.workflows.actions.startInstance')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

const DefinitionFormBody: React.FC<{
  initial: WorkflowDefinitionItem | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ initial, onClose, onSaved }) => {
  const { t } = useLocale();
  const isEdit = initial !== null;

  const [code, setCode] = useState(initial?.code ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [targetEntityType, setTargetEntityType] = useState(initial?.targetEntityType ?? 'general');
  const [slaHours, setSlaHours] = useState(initial?.defaultSlaHours ?? 24);
  const [warningMins, setWarningMins] = useState(initial?.warningBeforeMinutes ?? 120);

  const { mutate: saveDef, isPending } = useAppMutation({
    mutationFn: () => {
      if (isEdit) {
        return adminWorkflowsApi.updateDefinition(initial.id, {
          name: name.trim(),
          description: description.trim() || null,
          targetEntityType: targetEntityType.trim() || 'general',
          defaultSlaHours: slaHours,
          warningBeforeMinutes: warningMins,
        });
      }
      return adminWorkflowsApi.createDefinition({
        code: code.trim(),
        name: name.trim(),
        description: description.trim() || null,
        targetEntityType: targetEntityType.trim() || 'general',
        defaultSlaHours: slaHours,
        warningBeforeMinutes: warningMins,
        states: [
          {
            code: 'DRAFT',
            name: 'Draft',
            stateType: 'INITIAL',
            badgeTone: 'info',
            slaHours: null,
            sortOrder: 1,
          },
          {
            code: 'PENDING_APPROVAL',
            name: 'Pending Approval',
            stateType: 'INTERMEDIATE',
            badgeTone: 'warn',
            slaHours: slaHours,
            approvalConfig: { enabled: true, mode: 'SINGLE' },
            sortOrder: 2,
          },
          {
            code: 'APPROVED',
            name: 'Approved',
            stateType: 'FINAL_APPROVED',
            badgeTone: 'ok',
            slaHours: null,
            sortOrder: 3,
          },
          {
            code: 'REJECTED',
            name: 'Rejected',
            stateType: 'FINAL_REJECTED',
            badgeTone: 'crit',
            slaHours: null,
            sortOrder: 4,
          },
        ],
        transitions: [
          {
            code: 'SUBMIT',
            name: 'Submit',
            fromStateCode: 'DRAFT',
            toStateCode: 'PENDING_APPROVAL',
            conditions: { onlyInitiator: true },
            actions: [{ type: 'RECORD_HISTORY' }],
            sortOrder: 1,
          },
          {
            code: 'APPROVE',
            name: 'Approve',
            fromStateCode: 'PENDING_APPROVAL',
            toStateCode: 'APPROVED',
            conditions: {},
            actions: [{ type: 'RECORD_HISTORY' }],
            sortOrder: 2,
          },
          {
            code: 'REJECT',
            name: 'Reject',
            fromStateCode: 'PENDING_APPROVAL',
            toStateCode: 'REJECTED',
            conditions: { requireReason: true },
            actions: [{ type: 'RECORD_HISTORY' }],
            sortOrder: 3,
          },
        ],
      });
    },
    success: false,
    onSuccess: (saved) => {
      toast.success(
        t(
          isEdit
            ? 'admin.workflows.toast.definitionUpdated'
            : 'admin.workflows.toast.definitionCreated',
          { code: saved.code },
        ),
      );
      onSaved();
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEdit && !WORKFLOW_CODE_REGEX.test(code.trim())) {
      toast.error(t('admin.workflows.definitions.invalidCode'));
      return;
    }
    if (name.trim().length < 2) {
      toast.error(t('admin.workflows.definitions.invalidName'));
      return;
    }
    saveDef(undefined);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs">
        {!isEdit && (
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.workflows.definitions.codeLabel')}
            </label>
            <Input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t('admin.workflows.definitions.codePlaceholder')}
              className="font-mono text-xs"
            />
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.workflows.definitions.nameLabel')}
          </label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.workflows.definitions.descLabel')}
          </label>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.workflows.definitions.targetEntityLabel')}
          </label>
          <Input
            value={targetEntityType}
            onChange={(e) => setTargetEntityType(e.target.value)}
            className="font-mono text-xs"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.workflows.definitions.slaHoursLabel')}
            </label>
            <Input
              type="number"
              min={1}
              max={720}
              value={slaHours}
              onChange={(e) => setSlaHours(Number(e.target.value) || 24)}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.workflows.definitions.warningMinsLabel')}
            </label>
            <Input
              type="number"
              min={5}
              max={10080}
              value={warningMins}
              onChange={(e) => setWarningMins(Number(e.target.value) || 120)}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('admin.workflows.actions.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending ? t('admin.workflows.actions.saving') : t('admin.workflows.actions.save')}
        </Button>
      </div>
    </form>
  );
};

export const WorkflowDefinitionSheet: React.FC<{
  definition: WorkflowDefinitionItem | null;
  mode: 'create' | 'edit' | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ definition, mode, onClose, onSaved }) => {
  const { t } = useLocale();
  const open = mode !== null;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[540px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <GitBranch className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {mode === 'edit'
                ? t('admin.workflows.definitions.sheetEditTitle')
                : t('admin.workflows.definitions.sheetCreateTitle')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {definition ? `${definition.code} v${definition.version}` : ''}
          </SheetDescription>
        </div>
        {open && (
          <DefinitionFormBody
            key={definition ? `${definition.id}-${definition.updatedAt}` : '__create__'}
            initial={mode === 'edit' ? definition : null}
            onClose={onClose}
            onSaved={onSaved}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};

export const CreateDelegationDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgUnits: readonly OrganizationUnitItem[];
  onCreated: () => void;
}> = ({ open, onOpenChange, orgUnits, onCreated }) => {
  const { t } = useLocale();
  const [fromUserId, setFromUserId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(() =>
    toDateTimeLocal(new Date().toISOString()),
  );
  const [effectiveUntil, setEffectiveUntil] = useState(() =>
    toDateTimeLocal(new Date(Date.now() + 7 * 86400_000).toISOString()),
  );
  const [workflowCodesCsv, setWorkflowCodesCsv] = useState('');
  const [entityTypesCsv, setEntityTypesCsv] = useState('');
  const [orgUnitId, setOrgUnitId] = useState<string>(ALL_UNITS);
  const [reason, setReason] = useState('');

  const { mutate: saveDelegation, isPending } = useAppMutation({
    mutationFn: () => {
      const fromIso = fromDateTimeLocal(effectiveFrom);
      const untilIso = fromDateTimeLocal(effectiveUntil);
      return adminWorkflowsApi.createDelegation({
        ...(fromUserId.trim() ? { fromUserId: Number(fromUserId) } : {}),
        toUserId: Number(toUserId),
        effectiveFrom: fromIso ?? new Date().toISOString(),
        effectiveUntil: untilIso ?? new Date(Date.now() + 7 * 86400_000).toISOString(),
        workflowCodes: splitCsv(workflowCodesCsv),
        entityTypes: splitCsv(entityTypesCsv),
        organizationUnitId: orgUnitId !== ALL_UNITS ? Number(orgUnitId) : null,
        reason: reason.trim() || null,
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.workflows.toast.delegationCreated'));
      setToUserId('');
      setReason('');
      onCreated();
      onOpenChange(false);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const toId = Number(toUserId);
    if (!Number.isInteger(toId) || toId < 1 || !effectiveFrom.trim() || !effectiveUntil.trim()) {
      toast.error(t('admin.workflows.delegations.invalidForm'));
      return;
    }
    saveDelegation(undefined);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <UserCheck className="size-4 text-primary" />
            <DialogTitle>{t('admin.workflows.delegations.createTitle')}</DialogTitle>
          </div>
          <DialogDescription>{t('admin.workflows.delegations.createDesc')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <DialogBody className="max-h-[65vh] space-y-3 overflow-y-auto">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-fg-2">
                  {t('admin.workflows.delegations.toUserLabel')}
                </label>
                <Input
                  required
                  type="number"
                  min={1}
                  value={toUserId}
                  onChange={(e) => setToUserId(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-fg-2">
                  {t('admin.workflows.delegations.fromUserLabel')}
                </label>
                <Input
                  type="number"
                  min={1}
                  value={fromUserId}
                  onChange={(e) => setFromUserId(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-fg-2">
                  {t('admin.workflows.delegations.effectiveFromLabel')}
                </label>
                <Input
                  required
                  type="datetime-local"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-fg-2">
                  {t('admin.workflows.delegations.effectiveUntilLabel')}
                </label>
                <Input
                  required
                  type="datetime-local"
                  value={effectiveUntil}
                  onChange={(e) => setEffectiveUntil(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.workflows.delegations.workflowsCsvLabel')}
              </label>
              <Input
                value={workflowCodesCsv}
                onChange={(e) => setWorkflowCodesCsv(e.target.value)}
                className="font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-fg-2">
                  {t('admin.workflows.delegations.entitiesCsvLabel')}
                </label>
                <Input
                  value={entityTypesCsv}
                  onChange={(e) => setEntityTypesCsv(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-fg-2">
                  {t('admin.workflows.delegations.unitLabel')}
                </label>
                <Select value={orgUnitId} onValueChange={setOrgUnitId}>
                  <SelectTrigger className="h-9 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_UNITS}>
                      {t('admin.workflows.delegations.anyUnit')}
                    </SelectItem>
                    {orgUnits.map((unit) => (
                      <SelectItem key={unit.id} value={String(unit.id)}>
                        {unit.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.workflows.delegations.reasonLabel')}
              </label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.workflows.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {isPending
                ? t('admin.workflows.actions.saving')
                : t('admin.workflows.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
