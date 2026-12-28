import React, { useState } from 'react';
import { Building2, Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { ConfirmDialog } from '@core/ui/blocks';
import {
  Badge,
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Switch,
  Textarea,
} from '@core/ui/primitives';
import {
  adminGovernanceApi,
  type AssessmentApprovalStatus,
  type ComplianceControlItem,
  type ComplianceReportResultItem,
  type ComplianceRiskLevel,
  type ComplianceVendorItem,
  type ControlCheckResult,
  type ControlFrequency,
  type DataClassificationLevel,
  type DataFlowDirection,
  type EvidenceType,
  triggerGovernanceDownload,
  type VendorCategory,
  type VendorDataAssessmentItem,
} from '../../services/admin-governance.api';
import {
  approvalStatusTone,
  classificationTone,
  type ComplianceDeleteTarget,
  parseCsvTokens,
  translateEnumLabel,
  VENDOR_CATEGORIES,
} from './governance-helpers';

const FREQUENCIES: readonly ControlFrequency[] = [
  'DAILY',
  'WEEKLY',
  'MONTHLY',
  'QUARTERLY',
  'SEMI_ANNUAL',
  'ANNUAL',
  'AD_HOC',
];
const CHECK_RESULTS: readonly ControlCheckResult[] = ['PASS', 'PARTIAL', 'FAIL', 'NOT_APPLICABLE'];
const EVIDENCE_TYPES: readonly EvidenceType[] = ['FILE', 'LOG', 'REPORT', 'LINK'];
const RISK_LEVELS: readonly ComplianceRiskLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const DATA_LEVELS: readonly DataClassificationLevel[] = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'RESTRICTED',
];
const FLOW_DIRECTIONS: readonly DataFlowDirection[] = ['OUTBOUND', 'INBOUND', 'BIDIRECTIONAL'];
const APPROVAL_STATUSES: readonly AssessmentApprovalStatus[] = [
  'PENDING',
  'APPROVED',
  'CONDITIONAL',
  'REJECTED',
];

/** Hỏi lại rồi xóa kiểm soát, bằng chứng, nhà cung cấp hoặc bản đánh giá */
export const ComplianceDeleteDialog: React.FC<{
  target: ComplianceDeleteTarget | null;
  onClose: () => void;
  onDeleted: () => void;
}> = ({ target, onClose, onDeleted }) => {
  const { t } = useLocale();

  const { mutate: confirmDelete } = useAppMutation({
    mutationFn: async () => {
      if (!target) return;
      if (target.kind === 'control') {
        await adminGovernanceApi.deleteControl(target.id);
      } else if (target.kind === 'evidence') {
        await adminGovernanceApi.deleteEvidence(target.id);
      } else if (target.kind === 'vendor') {
        await adminGovernanceApi.deleteVendor(target.id);
      } else {
        await adminGovernanceApi.deleteVendorAssessment(target.id);
      }
    },
    success: false,
    onSuccess: () => {
      if (target?.kind === 'control')
        toast.success(t('admin.governance.compliance.toasts.controlDeleted'));
      if (target?.kind === 'evidence')
        toast.success(t('admin.governance.compliance.toasts.evidenceDeleted'));
      if (target?.kind === 'vendor')
        toast.success(t('admin.governance.compliance.toasts.vendorDeleted'));
      if (target?.kind === 'assessment') {
        toast.success(t('admin.governance.compliance.toasts.assessmentDeleted'));
      }
      onClose();
      onDeleted();
    },
  });

  return (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t('admin.governance.compliance.confirmDeleteTitle')}
      description={t('admin.governance.compliance.confirmDeleteDesc', {
        label: target?.label ?? '',
      })}
      confirmLabel={t('admin.governance.common.delete')}
      tone="danger"
      onConfirm={() => confirmDelete()}
    />
  );
};

/** Form tạo kiểm soát */
export const CreateControlDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ open, onOpenChange, onSaved }) => {
  const { t } = useLocale();
  const [controlCode, setControlCode] = useState('');
  const [controlTitle, setControlTitle] = useState('');
  const [controlDomain, setControlDomain] = useState('SECURITY');
  const [controlTags, setControlTags] = useState('ISO27001, SOC2');
  const [controlFrequency, setControlFrequency] = useState<ControlFrequency>('QUARTERLY');
  const [controlDesc, setControlDesc] = useState('');

  const { mutate: saveControl, isPending: savingControl } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createControl({
        controlCode: controlCode.trim() || undefined,
        title: controlTitle.trim(),
        domain: controlDomain.trim() || 'GENERAL',
        frameworkTags: parseCsvTokens(controlTags),
        frequency: controlFrequency,
        description: controlDesc.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.controlCreated'));
      onOpenChange(false);
      setControlCode('');
      setControlTitle('');
      setControlDesc('');
      onSaved();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.compliance.dialogs.controlTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              value={controlCode}
              onChange={(e) => setControlCode(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.controlCode')}
            />
            <Input
              value={controlDomain}
              onChange={(e) => setControlDomain(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.domain')}
            />
          </div>
          <Input
            value={controlTitle}
            onChange={(e) => setControlTitle(e.target.value)}
            placeholder={t('admin.governance.compliance.dialogs.title')}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              value={controlTags}
              onChange={(e) => setControlTags(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.frameworkTags')}
            />
            <Select
              value={controlFrequency}
              onValueChange={(v) => setControlFrequency(v as ControlFrequency)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FREQUENCIES.map((f) => (
                  <SelectItem key={f} value={f}>
                    {translateEnumLabel(t, 'frequencies', f)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Textarea
            rows={2}
            value={controlDesc}
            onChange={(e) => setControlDesc(e.target.value)}
            placeholder={t('admin.governance.compliance.dialogs.description')}
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button
            disabled={savingControl || controlTitle.trim().length < 2}
            onClick={() => saveControl()}
          >
            {t('admin.governance.common.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Form ghi kết quả đánh giá một kiểm soát */
export const ControlCheckDialog: React.FC<{
  control: ComplianceControlItem | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ control, onClose, onSaved }) => {
  const { t } = useLocale();
  const [checkResult, setCheckResult] = useState<ControlCheckResult>('PASS');
  const [checkScore, setCheckScore] = useState('100');
  const [checkFindings, setCheckFindings] = useState('');
  const [checkRemediation, setCheckRemediation] = useState('');

  const { mutate: saveCheck, isPending: savingCheck } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.recordControlCheck(control?.id ?? 0, {
        result: checkResult,
        score: checkScore.trim() ? Number(checkScore) : null,
        findings: checkFindings.trim() || null,
        remediationPlan: checkRemediation.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.checkRecorded'));
      onClose();
      setCheckFindings('');
      setCheckRemediation('');
      onSaved();
    },
  });

  return (
    <Dialog
      open={control !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.compliance.dialogs.checkTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <div className="rounded-lg border border-border bg-surface-subtle p-2.5 text-fg">
            {control ? `${control.controlCode} · ${control.title}` : ''}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              value={checkResult}
              onValueChange={(v) => setCheckResult(v as ControlCheckResult)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CHECK_RESULTS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {translateEnumLabel(t, 'checkResults', r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="number"
              value={checkScore}
              onChange={(e) => setCheckScore(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.score')}
            />
          </div>
          <Textarea
            rows={2}
            value={checkFindings}
            onChange={(e) => setCheckFindings(e.target.value)}
            placeholder={t('admin.governance.compliance.dialogs.findings')}
          />
          <Textarea
            rows={2}
            value={checkRemediation}
            onChange={(e) => setCheckRemediation(e.target.value)}
            placeholder={t('admin.governance.compliance.dialogs.remediationPlan')}
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose()}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button disabled={savingCheck} onClick={() => saveCheck()}>
            {t('admin.governance.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Form thêm bằng chứng */
export const CreateEvidenceDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  controls: ComplianceControlItem[];
  onSaved: () => void;
}> = ({ open, onOpenChange, controls, onSaved }) => {
  const { t } = useLocale();
  const [evControlId, setEvControlId] = useState('');
  const [evType, setEvType] = useState<EvidenceType>('LOG');
  const [evTitle, setEvTitle] = useState('');
  const [evUrl, setEvUrl] = useState('');
  const [evRef, setEvRef] = useState('');
  // Chưa chọn thì lấy kiểm soát đầu danh sách
  const selectedControlId = evControlId || String(controls[0]?.id ?? '');

  const { mutate: saveEvidence, isPending: savingEvidence } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createEvidence({
        controlId: Number(selectedControlId) || (controls[0]?.id ?? 1),
        evidenceType: evType,
        title: evTitle.trim(),
        externalUrl: evType === 'LINK' ? evUrl.trim() || null : null,
        logReference: evType === 'LOG' ? evRef.trim() || null : null,
        reportCode: evType === 'REPORT' ? evRef.trim() || null : null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.evidenceCreated'));
      onOpenChange(false);
      setEvTitle('');
      setEvUrl('');
      setEvRef('');
      onSaved();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.compliance.dialogs.evidenceTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <Select value={selectedControlId} onValueChange={setEvControlId}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder={t('admin.governance.compliance.dialogs.controlSelect')} />
            </SelectTrigger>
            <SelectContent>
              {controls.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {`${c.controlCode} · ${c.title}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select value={evType} onValueChange={(v) => setEvType(v as EvidenceType)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EVIDENCE_TYPES.map((tp) => (
                  <SelectItem key={tp} value={tp}>
                    {translateEnumLabel(t, 'evidenceTypes', tp)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.title')}
            />
          </div>
          {evType === 'LINK' ? (
            <Input
              value={evUrl}
              onChange={(e) => setEvUrl(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.externalUrl')}
            />
          ) : (
            <Input
              value={evRef}
              onChange={(e) => setEvRef(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.logReference')}
            />
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button
            disabled={savingEvidence || evTitle.trim().length < 2}
            onClick={() => saveEvidence()}
          >
            {t('admin.governance.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Form thêm nhà cung cấp */
export const CreateVendorDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ open, onOpenChange, onSaved }) => {
  const { t } = useLocale();
  const [vendorName, setVendorName] = useState('');
  const [vendorCategory, setVendorCategory] = useState<VendorCategory>('CLOUD');
  const [vendorRisk, setVendorRisk] = useState<ComplianceRiskLevel>('MEDIUM');
  const [vendorFreq, setVendorFreq] = useState<ControlFrequency>('SEMI_ANNUAL');
  const [vendorDpa, setVendorDpa] = useState(true);
  const [vendorFallback, setVendorFallback] = useState('');
  const [vendorRto, setVendorRto] = useState('');

  const { mutate: saveVendor, isPending: savingVendor } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createVendor({
        name: vendorName.trim(),
        category: vendorCategory,
        criticality: vendorRisk,
        reviewFrequency: vendorFreq,
        dpaSigned: vendorDpa,
        fallbackVendorName: vendorFallback.trim() || null,
        rtoHours: vendorRto.trim() ? Number(vendorRto) : null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.vendorCreated'));
      onOpenChange(false);
      setVendorName('');
      setVendorFallback('');
      setVendorRto('');
      onSaved();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.compliance.dialogs.vendorTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <Input
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            placeholder={t('admin.governance.compliance.dialogs.vendorName')}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              value={vendorCategory}
              onValueChange={(v) => setVendorCategory(v as VendorCategory)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VENDOR_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {translateEnumLabel(t, 'vendorCategories', c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={vendorRisk}
              onValueChange={(v) => setVendorRisk(v as ComplianceRiskLevel)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RISK_LEVELS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {translateEnumLabel(t, 'severities', r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={vendorFreq} onValueChange={(v) => setVendorFreq(v as ControlFrequency)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FREQUENCIES.map((f) => (
                  <SelectItem key={f} value={f}>
                    {translateEnumLabel(t, 'frequencies', f)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              value={vendorFallback}
              onChange={(e) => setVendorFallback(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.fallbackVendor')}
            />
            <Input
              type="number"
              value={vendorRto}
              onChange={(e) => setVendorRto(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.rtoHours')}
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
            <Switch checked={vendorDpa} onCheckedChange={setVendorDpa} />
            <span>{t('admin.governance.compliance.dialogs.dpaSigned')}</span>
          </label>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.governance.common.cancel')}
          </Button>
          <Button
            disabled={savingVendor || vendorName.trim().length < 2}
            onClick={() => saveVendor()}
          >
            {t('admin.governance.common.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Tạo báo cáo tuân thủ và tải về */
export const ComplianceReportDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ open, onOpenChange }) => {
  const { t } = useLocale();
  const [generatedReport, setGeneratedReport] = useState<ComplianceReportResultItem | null>(null);
  const [reportFramework, setReportFramework] = useState('');
  const [reportFormat, setReportFormat] = useState<'json' | 'csv' | 'xlsx' | 'pdf'>('json');

  const { mutate: runGenerateReport, isPending: generatingReport } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.generateComplianceReport({
        frameworkTag: reportFramework.trim() || null,
        format: reportFormat,
      }),
    success: false,
    onSuccess: (res) => {
      setGeneratedReport(res);
      toast.success(t('admin.governance.compliance.toasts.reportGenerated'));
    },
  });

  const { mutate: downloadReport, isPending: downloadingReport } = useAppMutation({
    mutationFn: async (token: string) => {
      const artifact = await adminGovernanceApi.downloadComplianceReport(token);
      if (artifact.format === 'csv' && artifact.csvContent !== undefined) {
        triggerGovernanceDownload(artifact.fileName, artifact.csvContent, artifact.contentType);
      } else if (artifact.format === 'pdf' && artifact.pdfBase64) {
        triggerGovernanceDownload(
          artifact.fileName,
          artifact.pdfBase64,
          artifact.contentType,
          true,
        );
      } else if (artifact.format === 'xlsx' && artifact.xlsxBase64) {
        triggerGovernanceDownload(
          artifact.fileName,
          artifact.xlsxBase64,
          artifact.contentType,
          true,
        );
      } else {
        const jsonBody = artifact.content ?? JSON.stringify(generatedReport ?? {}, null, 2);
        triggerGovernanceDownload(
          artifact.fileName || 'compliance-report.json',
          jsonBody,
          artifact.contentType || 'application/json',
        );
      }
      toast.success(t('admin.governance.compliance.toasts.reportDownloaded'));
      return artifact;
    },
    success: false,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.governance.compliance.dialogs.reportTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              value={reportFramework}
              onChange={(e) => setReportFramework(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.reportFramework')}
            />
            <Select
              value={reportFormat}
              onValueChange={(v) => setReportFormat(v as 'json' | 'csv' | 'xlsx' | 'pdf')}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="json">{'JSON'}</SelectItem>
                <SelectItem value="csv">{'CSV'}</SelectItem>
                <SelectItem value="xlsx">{'XLSX'}</SelectItem>
                <SelectItem value="pdf">{'PDF'}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {generatedReport && (
            <div className="space-y-2 rounded-lg border border-border bg-surface-subtle p-3">
              <div className="font-medium text-fg">
                {t('admin.governance.compliance.dialogs.reportSummaryMeta', {
                  code: generatedReport.reportCode,
                  passed: generatedReport.summary.passedControls,
                  total: generatedReport.summary.totalControls,
                  pct: Math.round(generatedReport.summary.passRatePercent),
                  vendors: generatedReport.summary.totalVendors,
                })}
              </div>
              {generatedReport.downloadToken && (
                <Button
                  type="button"
                  size="sm"
                  disabled={downloadingReport}
                  onClick={() => downloadReport(generatedReport.downloadToken ?? '')}
                  className="h-7 gap-1.5 text-xs"
                >
                  <Download className="size-3.5" />
                  <span>{t('admin.governance.compliance.dialogs.downloadReport')}</span>
                </Button>
              )}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.governance.common.close')}
          </Button>
          <Button disabled={generatingReport} onClick={() => runGenerateReport()}>
            {t('admin.governance.compliance.actions.generateReport')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

interface AssessmentFields {
  category: string;
  purpose: string;
  level: DataClassificationLevel;
  allowed: string;
  prohibited: string;
  regions: string;
  flow: DataFlowDirection;
  crossBorder: boolean;
  risk: ComplianceRiskLevel;
  approval: AssessmentApprovalStatus;
}

const DEFAULT_ASSESSMENT: AssessmentFields = {
  category: '',
  purpose: '',
  level: 'CONFIDENTIAL',
  allowed: 'email, displayName',
  prohibited: 'passwordHash, nationalId',
  regions: 'ap-southeast-1',
  flow: 'OUTBOUND',
  crossBorder: false,
  risk: 'MEDIUM',
  approval: 'APPROVED',
};

/** Danh sách các bản đánh giá dữ liệu của một nhà cung cấp */
const VendorAssessmentList: React.FC<{
  assessments: VendorDataAssessmentItem[];
  canVendorManage: boolean;
  onDelete: (target: ComplianceDeleteTarget) => void;
}> = ({ assessments, canVendorManage, onDelete }) => {
  const { t } = useLocale();
  return assessments.length === 0 ? (
    <p className="rounded-lg border border-border bg-surface-subtle p-3 text-muted">
      {t('admin.governance.compliance.noAssessments')}
    </p>
  ) : (
    <div className="space-y-2">
      {assessments.map((a) => (
        <div key={a.id} className="space-y-1.5 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono font-semibold text-fg">{a.dataCategory}</span>
              <Badge tone={classificationTone(a.classificationLevel)} variant="soft">
                {translateEnumLabel(t, 'classifications', a.classificationLevel)}
              </Badge>
              <Badge tone={approvalStatusTone(a.approvalStatus)} variant="outline">
                {translateEnumLabel(t, 'approvalStatuses', a.approvalStatus)}
              </Badge>
            </div>
            {canVendorManage && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onDelete({
                    kind: 'assessment',
                    id: a.id,
                    label: a.dataCategory,
                  })
                }
                className="h-6 px-1.5 text-rose-600"
              >
                <Trash2 className="size-3.5" />
              </Button>
            )}
          </div>
          <div className="text-muted">{a.processingPurpose}</div>
          <div className="flex flex-wrap gap-1 font-mono text-[11px] text-muted">
            <span>{translateEnumLabel(t, 'flowDirections', a.dataFlowDirection)}</span>
            <span>{'·'}</span>
            <span>{a.storageRegions.join(', ') || t('admin.governance.common.none')}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

/** Ô nhập một bản đánh giá dữ liệu mới */
const VendorAssessmentForm: React.FC<{
  fields: AssessmentFields;
  saving: boolean;
  onChange: (changed: Partial<AssessmentFields>) => void;
  onSubmit: () => void;
}> = ({ fields, saving, onChange, onSubmit }) => {
  const { t } = useLocale();
  return (
    <div className="space-y-2.5 rounded-lg border border-border bg-surface-subtle p-3">
      <div className="font-semibold text-fg">
        {t('admin.governance.compliance.actions.addAssessment')}
      </div>
      <Input
        value={fields.category}
        onChange={(e) => onChange({ category: e.target.value })}
        placeholder={t('admin.governance.compliance.dialogs.dataCategory')}
      />
      <Input
        value={fields.purpose}
        onChange={(e) => onChange({ purpose: e.target.value })}
        placeholder={t('admin.governance.compliance.dialogs.processingPurpose')}
      />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Select
          value={fields.level}
          onValueChange={(v) => onChange({ level: v as DataClassificationLevel })}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DATA_LEVELS.map((l) => (
              <SelectItem key={l} value={l}>
                {translateEnumLabel(t, 'classifications', l)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={fields.flow}
          onValueChange={(v) => onChange({ flow: v as DataFlowDirection })}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FLOW_DIRECTIONS.map((d) => (
              <SelectItem key={d} value={d}>
                {translateEnumLabel(t, 'flowDirections', d)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={fields.approval}
          onValueChange={(v) => onChange({ approval: v as AssessmentApprovalStatus })}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {APPROVAL_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {translateEnumLabel(t, 'approvalStatuses', s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Input
          value={fields.allowed}
          onChange={(e) => onChange({ allowed: e.target.value })}
          placeholder={t('admin.governance.compliance.dialogs.allowedFields')}
        />
        <Input
          value={fields.prohibited}
          onChange={(e) => onChange({ prohibited: e.target.value })}
          placeholder={t('admin.governance.compliance.dialogs.prohibitedFields')}
        />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Input
          value={fields.regions}
          onChange={(e) => onChange({ regions: e.target.value })}
          placeholder={t('admin.governance.compliance.dialogs.storageRegions')}
        />
        <Select
          value={fields.risk}
          onValueChange={(v) => onChange({ risk: v as ComplianceRiskLevel })}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RISK_LEVELS.map((r) => (
              <SelectItem key={r} value={r}>
                {translateEnumLabel(t, 'severities', r)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
        <Switch
          checked={fields.crossBorder}
          onCheckedChange={(crossBorder) => onChange({ crossBorder })}
        />
        <span>{t('admin.governance.compliance.dialogs.crossBorder')}</span>
      </label>
      <Button
        type="button"
        size="sm"
        disabled={saving || fields.category.trim().length < 2 || fields.purpose.trim().length < 2}
        onClick={() => onSubmit()}
        className="h-8 text-xs"
      >
        {t('admin.governance.compliance.actions.addAssessment')}
      </Button>
    </div>
  );
};

/** Ngăn bên phải: đánh giá dữ liệu của nhà cung cấp đang chọn */
export const VendorAssessmentsDrawer: React.FC<{
  vendor: ComplianceVendorItem | null;
  assessments: VendorDataAssessmentItem[];
  canVendorManage: boolean;
  onClose: () => void;
  onSaved: () => void;
  onDelete: (target: ComplianceDeleteTarget) => void;
}> = ({ vendor, assessments, canVendorManage, onClose, onSaved, onDelete }) => {
  const { t } = useLocale();
  const vendorId = vendor?.id ?? 0;
  // Giữ nội dung đang nhập cả khi đóng ngăn
  const [fields, setFields] = useState<AssessmentFields>(DEFAULT_ASSESSMENT);
  const changeFields = (changed: Partial<AssessmentFields>) =>
    setFields((current) => ({ ...current, ...changed }));

  const { mutate: saveAssessment, isPending: savingAssessment } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createVendorAssessment(vendorId, {
        dataCategory: fields.category.trim(),
        classificationLevel: fields.level,
        allowedDataFields: parseCsvTokens(fields.allowed),
        prohibitedDataFields: parseCsvTokens(fields.prohibited),
        processingPurpose: fields.purpose.trim(),
        dataFlowDirection: fields.flow,
        storageRegions: parseCsvTokens(fields.regions),
        crossBorderTransfer: fields.crossBorder,
        riskLevel: fields.risk,
        approvalStatus: fields.approval,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.assessmentCreated'));
      setFields((current) => ({ ...current, category: '', purpose: '' }));
      onSaved();
    },
  });

  return (
    <Sheet
      open={vendor !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <Building2 className="size-4 text-primary" />
          <span>
            {t('admin.governance.compliance.dialogs.assessmentsDrawerTitle', {
              name: vendor?.name ?? '',
            })}
          </span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {vendor?.vendorCode}
        </SheetDescription>

        <div className="mt-4 space-y-4 text-xs">
          <VendorAssessmentList
            assessments={assessments}
            canVendorManage={canVendorManage}
            onDelete={onDelete}
          />

          {canVendorManage && (
            <VendorAssessmentForm
              fields={fields}
              saving={savingAssessment}
              onChange={changeFields}
              onSubmit={() => saveAssessment()}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
