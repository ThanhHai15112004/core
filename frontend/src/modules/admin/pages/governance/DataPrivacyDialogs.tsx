import React, { useState } from 'react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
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
  Textarea,
} from '@core/ui/primitives';
import {
  adminGovernanceApi,
  type DataClassificationLevel,
  type LegalHoldItem,
  type LegalHoldScopeType,
  type RetentionAction,
  type SensitiveMaskStrategy,
} from '../../services/admin-governance.api';
import { translateEnumLabel } from './governance-helpers';

const CLASSIFICATION_LEVELS: readonly DataClassificationLevel[] = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'RESTRICTED',
];

const RETENTION_ACTIONS: readonly RetentionAction[] = [
  'PURGE',
  'ANONYMIZE',
  'ARCHIVE',
  'RETAIN_LEGAL',
];

const MASK_STRATEGIES: readonly SensitiveMaskStrategy[] = [
  'FULL',
  'PARTIAL',
  'EMAIL',
  'PHONE',
  'HASH',
];

const HOLD_SCOPES: readonly LegalHoldScopeType[] = ['USER', 'DATA_TYPE', 'RESOURCE'];

/** Form thêm hoặc sửa phân loại dữ liệu */
export const ClassificationDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ open, onOpenChange, onSaved }) => {
  const { t } = useLocale();
  const [dataTypeCode, setDataTypeCode] = useState('');
  const [classDisplayName, setClassDisplayName] = useState('');
  const [classModule, setClassModule] = useState('');
  const [classLevel, setClassLevel] = useState<DataClassificationLevel>('CONFIDENTIAL');
  const [containsPii, setContainsPii] = useState(true);
  const [retentionDays, setRetentionDays] = useState('365');
  const [retentionAction, setRetentionAction] = useState<RetentionAction>('ANONYMIZE');
  const [legalBasis, setLegalBasis] = useState('');

  const { mutate: saveClassification, isPending: savingClass } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.upsertClassification({
        dataTypeCode: dataTypeCode.trim(),
        displayName: classDisplayName.trim(),
        moduleName: classModule.trim(),
        classificationLevel: classLevel,
        containsPii,
        retentionDays: Number(retentionDays) || 365,
        retentionAction,
        legalBasis: legalBasis.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.classificationSaved'));
      onOpenChange(false);
      setDataTypeCode('');
      setClassDisplayName('');
      setClassModule('');
      setLegalBasis('');
      onSaved();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.privacy.dialogs.classificationTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              value={dataTypeCode}
              onChange={(e) => setDataTypeCode(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.dataTypeCode')}
            />
            <Input
              value={classModule}
              onChange={(e) => setClassModule(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.moduleName')}
            />
          </div>
          <Input
            value={classDisplayName}
            onChange={(e) => setClassDisplayName(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.displayName')}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              value={classLevel}
              onValueChange={(v) => setClassLevel(v as DataClassificationLevel)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CLASSIFICATION_LEVELS.map((lvl) => (
                  <SelectItem key={lvl} value={lvl}>
                    {translateEnumLabel(t, 'classifications', lvl)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="number"
              value={retentionDays}
              onChange={(e) => setRetentionDays(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.retentionDays')}
            />
            <Select
              value={retentionAction}
              onValueChange={(v) => setRetentionAction(v as RetentionAction)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RETENTION_ACTIONS.map((act) => (
                  <SelectItem key={act} value={act}>
                    {translateEnumLabel(t, 'retentionActions', act)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Input
            value={legalBasis}
            onChange={(e) => setLegalBasis(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.legalBasis')}
          />
          <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
            <Switch checked={containsPii} onCheckedChange={setContainsPii} />
            <span>{t('admin.governance.privacy.dialogs.containsPii')}</span>
          </label>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button
            disabled={
              savingClass || !dataTypeCode.trim() || !classDisplayName.trim() || !classModule.trim()
            }
            onClick={() => saveClassification()}
          >
            {t('admin.governance.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Form thêm hoặc sửa trường nhạy cảm */
export const SensitiveFieldDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ open, onOpenChange, onSaved }) => {
  const { t } = useLocale();
  const [resourceType, setResourceType] = useState('');
  const [fieldPath, setFieldPath] = useState('');
  const [fieldDisplayName, setFieldDisplayName] = useState('');
  const [fieldLevel, setFieldLevel] = useState<DataClassificationLevel>('CONFIDENTIAL');
  const [maskStrategy, setMaskStrategy] = useState<SensitiveMaskStrategy>('PARTIAL');
  const [redactInLog, setRedactInLog] = useState(true);
  const [maskInExport, setMaskInExport] = useState(true);
  const [requiredPerm, setRequiredPerm] = useState('');

  const { mutate: saveSensitiveField, isPending: savingSensitive } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.upsertSensitiveField({
        resourceType: resourceType.trim(),
        fieldPath: fieldPath.trim(),
        displayName: fieldDisplayName.trim(),
        classificationLevel: fieldLevel,
        maskStrategy,
        redactInLog,
        maskInExport,
        requiredPermission: requiredPerm.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.sensitiveSaved'));
      onOpenChange(false);
      setResourceType('');
      setFieldPath('');
      setFieldDisplayName('');
      setRequiredPerm('');
      onSaved();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.privacy.dialogs.sensitiveTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              value={resourceType}
              onChange={(e) => setResourceType(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.resourceType')}
            />
            <Input
              value={fieldPath}
              onChange={(e) => setFieldPath(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.fieldPath')}
            />
          </div>
          <Input
            value={fieldDisplayName}
            onChange={(e) => setFieldDisplayName(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.displayName')}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              value={fieldLevel}
              onValueChange={(v) => setFieldLevel(v as DataClassificationLevel)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CLASSIFICATION_LEVELS.map((lvl) => (
                  <SelectItem key={lvl} value={lvl}>
                    {translateEnumLabel(t, 'classifications', lvl)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={maskStrategy}
              onValueChange={(v) => setMaskStrategy(v as SensitiveMaskStrategy)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MASK_STRATEGIES.map((ms) => (
                  <SelectItem key={ms} value={ms}>
                    {translateEnumLabel(t, 'maskStrategies', ms)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Input
            value={requiredPerm}
            onChange={(e) => setRequiredPerm(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.requiredPermission')}
          />
          <div className="flex flex-wrap gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={redactInLog} onCheckedChange={setRedactInLog} />
              <span>{t('admin.governance.privacy.dialogs.redactInLog')}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={maskInExport} onCheckedChange={setMaskInExport} />
              <span>{t('admin.governance.privacy.dialogs.maskInExport')}</span>
            </label>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button
            disabled={
              savingSensitive ||
              !resourceType.trim() ||
              !fieldPath.trim() ||
              !fieldDisplayName.trim()
            }
            onClick={() => saveSensitiveField()}
          >
            {t('admin.governance.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Form thêm hoặc sửa mục đích xin đồng ý */
export const ConsentDefinitionDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ open, onOpenChange, onSaved }) => {
  const { t } = useLocale();
  const [purposeCode, setPurposeCode] = useState('');
  const [policyVersion, setPolicyVersion] = useState('v1.0');
  const [consentTitle, setConsentTitle] = useState('');
  const [consentDesc, setConsentDesc] = useState('');
  const [consentLevel, setConsentLevel] = useState<DataClassificationLevel>('INTERNAL');
  const [isMandatory, setIsMandatory] = useState(false);
  const [validityDays, setValidityDays] = useState('');

  const { mutate: saveConsentDef, isPending: savingConsentDef } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.upsertConsentDefinition({
        purposeCode: purposeCode.trim(),
        policyVersion: policyVersion.trim(),
        title: consentTitle.trim(),
        description: consentDesc.trim(),
        classificationLevel: consentLevel,
        isMandatory,
        validityDays: validityDays.trim() ? Number(validityDays) : null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.consentDefSaved'));
      onOpenChange(false);
      setPurposeCode('');
      setConsentTitle('');
      setConsentDesc('');
      setValidityDays('');
      onSaved();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.privacy.dialogs.consentDefTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              value={purposeCode}
              onChange={(e) => setPurposeCode(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.purposeCode')}
            />
            <Input
              value={policyVersion}
              onChange={(e) => setPolicyVersion(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.policyVersion')}
            />
          </div>
          <Input
            value={consentTitle}
            onChange={(e) => setConsentTitle(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.displayName')}
          />
          <Textarea
            rows={2}
            value={consentDesc}
            onChange={(e) => setConsentDesc(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.description')}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              value={consentLevel}
              onValueChange={(v) => setConsentLevel(v as DataClassificationLevel)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CLASSIFICATION_LEVELS.map((lvl) => (
                  <SelectItem key={lvl} value={lvl}>
                    {translateEnumLabel(t, 'classifications', lvl)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="number"
              value={validityDays}
              onChange={(e) => setValidityDays(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.validityDays')}
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
            <Switch checked={isMandatory} onCheckedChange={setIsMandatory} />
            <span>{t('admin.governance.privacy.dialogs.isMandatory')}</span>
          </label>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button
            disabled={
              savingConsentDef || !purposeCode.trim() || !consentTitle.trim() || !consentDesc.trim()
            }
            onClick={() => saveConsentDef()}
          >
            {t('admin.governance.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Ghi nhận hoặc rút lại đồng ý của một người dùng */
export const ConsentActionDialog: React.FC<{
  mode: 'grant' | 'withdraw' | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ mode, onClose, onSaved }) => {
  const { t } = useLocale();
  const [consentActionUserId, setConsentActionUserId] = useState('');
  const [consentActionPurpose, setConsentActionPurpose] = useState('');
  const [consentWithdrawReason, setConsentWithdrawReason] = useState('');

  const { mutate: submitConsentAction, isPending: submittingConsent } = useAppMutation({
    mutationFn: () => {
      const uid = consentActionUserId.trim() ? Number(consentActionUserId) : undefined;
      if (mode === 'withdraw') {
        return adminGovernanceApi.withdrawConsent({
          userId: uid,
          purposeCode: consentActionPurpose.trim(),
          reason: consentWithdrawReason.trim() || undefined,
        });
      }
      return adminGovernanceApi.grantConsent({
        userId: uid,
        purposeCode: consentActionPurpose.trim(),
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(
        mode === 'withdraw'
          ? t('admin.governance.privacy.toasts.consentWithdrawn')
          : t('admin.governance.privacy.toasts.consentGranted'),
      );
      onClose();
      setConsentActionPurpose('');
      setConsentWithdrawReason('');
      onSaved();
    },
  });

  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {mode === 'withdraw'
              ? t('admin.governance.privacy.dialogs.withdrawTitle')
              : t('admin.governance.privacy.dialogs.grantTitle')}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <Input
            value={consentActionPurpose}
            onChange={(e) => setConsentActionPurpose(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.purposeCode')}
          />
          <Input
            type="number"
            value={consentActionUserId}
            onChange={(e) => setConsentActionUserId(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.userIdOptional')}
          />
          {mode === 'withdraw' && (
            <Input
              value={consentWithdrawReason}
              onChange={(e) => setConsentWithdrawReason(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.reason')}
            />
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose()}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button
            disabled={submittingConsent || consentActionPurpose.trim().length < 2}
            onClick={() => submitConsentAction()}
          >
            {t('admin.governance.common.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Form tạo lệnh giữ dữ liệu pháp lý */
export const LegalHoldDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ open, onOpenChange, onSaved }) => {
  const { t } = useLocale();
  const [holdTitle, setHoldTitle] = useState('');
  const [caseRef, setCaseRef] = useState('');
  const [holdReason, setHoldReason] = useState('');
  const [holdScope, setHoldScope] = useState<LegalHoldScopeType>('USER');
  const [holdUserId, setHoldUserId] = useState('');
  const [holdDataType, setHoldDataType] = useState('');
  const [holdResourceType, setHoldResourceType] = useState('');
  const [holdResourceId, setHoldResourceId] = useState('');

  const { mutate: saveLegalHold, isPending: savingHold } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createLegalHold({
        title: holdTitle.trim(),
        caseReference: caseRef.trim() || null,
        reason: holdReason.trim(),
        scopeType: holdScope,
        targetUserId: holdScope === 'USER' && holdUserId.trim() ? Number(holdUserId) : null,
        dataTypeCode: holdScope === 'DATA_TYPE' ? holdDataType.trim() || null : null,
        resourceType: holdScope === 'RESOURCE' ? holdResourceType.trim() || null : null,
        resourceId: holdScope === 'RESOURCE' ? holdResourceId.trim() || null : null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.holdCreated'));
      onOpenChange(false);
      setHoldTitle('');
      setCaseRef('');
      setHoldReason('');
      setHoldUserId('');
      setHoldDataType('');
      setHoldResourceType('');
      setHoldResourceId('');
      onSaved();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.privacy.dialogs.legalHoldTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <Input
            value={holdTitle}
            onChange={(e) => setHoldTitle(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.holdTitle')}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              value={caseRef}
              onChange={(e) => setCaseRef(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.caseReference')}
            />
            <Select value={holdScope} onValueChange={(v) => setHoldScope(v as LegalHoldScopeType)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HOLD_SCOPES.map((sc) => (
                  <SelectItem key={sc} value={sc}>
                    {translateEnumLabel(t, 'holdScopes', sc)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {holdScope === 'USER' && (
            <Input
              type="number"
              value={holdUserId}
              onChange={(e) => setHoldUserId(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.targetUserId')}
            />
          )}
          {holdScope === 'DATA_TYPE' && (
            <Input
              value={holdDataType}
              onChange={(e) => setHoldDataType(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.dataTypeCode')}
            />
          )}
          {holdScope === 'RESOURCE' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                value={holdResourceType}
                onChange={(e) => setHoldResourceType(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.resourceType')}
              />
              <Input
                value={holdResourceId}
                onChange={(e) => setHoldResourceId(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.resourceId')}
              />
            </div>
          )}
          <Textarea
            rows={2}
            value={holdReason}
            onChange={(e) => setHoldReason(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.reason')}
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button
            disabled={savingHold || holdTitle.trim().length < 3 || holdReason.trim().length < 3}
            onClick={() => saveLegalHold()}
          >
            {t('admin.governance.common.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Gỡ một lệnh giữ dữ liệu, bắt buộc ghi lý do */
export const ReleaseHoldDialog: React.FC<{
  target: LegalHoldItem | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ target, onClose, onSaved }) => {
  const { t } = useLocale();
  const [releaseReason, setReleaseReason] = useState('');

  const { mutate: confirmReleaseHold, isPending: releasingHold } = useAppMutation({
    mutationFn: () => adminGovernanceApi.releaseLegalHold(target?.id ?? 0, releaseReason.trim()),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.holdReleased'));
      onClose();
      setReleaseReason('');
      onSaved();
    },
  });

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setReleaseReason('');
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.privacy.dialogs.releaseTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <div className="rounded-lg border border-border bg-surface-subtle p-2.5 text-fg">
            {target ? `${target.holdCode} · ${target.title}` : ''}
          </div>
          <Textarea
            rows={2}
            value={releaseReason}
            onChange={(e) => setReleaseReason(e.target.value)}
            placeholder={t('admin.governance.privacy.dialogs.releaseReason')}
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose()}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button
            disabled={releasingHold || releaseReason.trim().length < 3}
            onClick={() => confirmReleaseHold()}
          >
            {t('admin.governance.privacy.actions.releaseHold')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
