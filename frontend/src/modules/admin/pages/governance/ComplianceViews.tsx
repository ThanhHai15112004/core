import React from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Trash2,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import type {
  ComplianceCheckHistoryItem,
  ComplianceControlItem,
  ComplianceEvidenceItem,
  ComplianceOverviewItem,
  ComplianceVendorItem,
} from '../../services/admin-governance.api';
import {
  checkResultTone,
  type ComplianceDeleteTarget,
  dueStatusTone,
  evidenceStatusTone,
  riskLevelTone,
  translateEnumLabel,
} from './governance-helpers';
import { GovernanceEmptyCard, GovernanceKpiCard } from './governance-ui';

/** Bốn ô số liệu và dải độ phủ theo khung tuân thủ */
export const ComplianceSummary: React.FC<{
  overview: ComplianceOverviewItem | undefined;
  controlsCount: number;
  vendorsCount: number;
}> = ({ overview, controlsCount, vendorsCount }) => {
  const { t, locale } = useLocale();
  return (
    <>
      {/* Bento KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <GovernanceKpiCard
          label={t('admin.governance.compliance.kpi.activeControls')}
          value={formatNumber(overview?.counts.activeControls ?? controlsCount, locale)}
          icon={<FileCheck2 className="size-4" />}
        />
        <GovernanceKpiCard
          label={t('admin.governance.compliance.kpi.passRate')}
          value={t('admin.governance.common.pct', {
            value: Math.round(overview?.counts.passRatePercent ?? 0),
          })}
          icon={<CheckCircle2 className="size-4" />}
          toneClass="bg-pastel-mint-bg text-pastel-mint-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.compliance.kpi.overdueDueSoon')}
          value={`${overview?.counts.overdueControls ?? 0} / ${overview?.counts.dueSoonControls ?? 0}`}
          icon={<AlertTriangle className="size-4" />}
          toneClass="bg-pastel-amber-bg text-pastel-amber-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.compliance.kpi.vendors')}
          value={formatNumber(overview?.counts.totalVendors ?? vendorsCount, locale)}
          sub={t('admin.governance.compliance.kpi.vendorsMeta', {
            missing: overview?.counts.vendorsMissingFallback ?? 0,
            expiring: overview?.counts.expiringContractsCount ?? 0,
          })}
          icon={<Building2 className="size-4" />}
          toneClass="bg-pastel-sky-bg text-pastel-sky-fg"
        />
      </div>

      {/* Framework Coverage Strip */}
      {overview && overview.frameworkCoverage.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-bento border border-border bg-panel p-3.5 text-xs shadow-sm">
          <span className="font-medium text-muted">
            {t('admin.governance.compliance.frameworkCoverageTitle')}
          </span>
          {overview.frameworkCoverage.map((fw) => (
            <Badge key={fw.frameworkTag} tone="info" variant="outline">
              {`${fw.frameworkTag}: ${fw.passingControls}/${fw.totalControls} (${Math.round(fw.passRatePercent)}%)`}
            </Badge>
          ))}
        </div>
      )}
    </>
  );
};

/** Bảng các kiểm soát */
export const ControlsView: React.FC<{
  controls: ComplianceControlItem[];
  canCheck: boolean;
  canManage: boolean;
  onRecordCheck: (control: ComplianceControlItem) => void;
  onDelete: (target: ComplianceDeleteTarget) => void;
}> = ({ controls, canCheck, canManage, onRecordCheck, onDelete }) => {
  const { t } = useLocale();
  return (
    <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
      {controls.length === 0 ? (
        <GovernanceEmptyCard
          icon={<FileCheck2 className="size-5" />}
          title={t('admin.governance.compliance.emptyTitle')}
          description={t('admin.governance.compliance.emptyDesc')}
        />
      ) : (
        <table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-[28%]" />
            <col className="w-[22%]" />
            <col className="w-[12%]" />
            <col className="w-[13%]" />
            <col className="w-[13%]" />
            <col className="w-[12%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-border bg-surface-subtle text-left text-muted">
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.controlsTable.codeTitle')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.controlsTable.domainFramework')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.controlsTable.frequency')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.controlsTable.lastResult')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.controlsTable.dueStatus')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                {t('admin.governance.common.actions')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {controls.map((c) => (
              <tr key={c.id} className="hover:bg-surface-subtle/60">
                <td className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-medium text-fg">{c.title}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">
                    {c.controlCode}
                  </span>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-mono text-fg">{c.domain}</span>
                  <span className="block truncate text-[11px] text-muted">
                    {c.frameworkTags.join(', ') || t('admin.governance.common.none')}
                  </span>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate text-fg">
                    {translateEnumLabel(t, 'frequencies', c.frequency)}
                  </span>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <Badge tone={checkResultTone(c.lastCheckResult)} variant="soft">
                    {c.lastCheckResult
                      ? translateEnumLabel(t, 'checkResults', c.lastCheckResult)
                      : t('admin.governance.common.none')}
                  </Badge>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <Badge tone={dueStatusTone(c.dueStatus)} variant="soft">
                    {translateEnumLabel(t, 'dueStatuses', c.dueStatus)}
                  </Badge>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    {canCheck && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        title={t('admin.governance.compliance.actions.recordCheck')}
                        aria-label={t('admin.governance.compliance.actions.recordCheck')}
                        onClick={() => onRecordCheck(c)}
                        className="h-7 px-2 text-xs text-primary"
                      >
                        <ClipboardCheck className="size-3.5" />
                      </Button>
                    )}
                    {canManage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={t('admin.governance.common.delete')}
                        onClick={() =>
                          onDelete({ kind: 'control', id: c.id, label: c.controlCode })
                        }
                        className="h-7 px-2 text-xs text-rose-600"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

/** Bảng lịch sử đánh giá */
export const ChecksView: React.FC<{ checks: ComplianceCheckHistoryItem[] }> = ({ checks }) => {
  const { t, locale } = useLocale();
  return (
    <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
      {checks.length === 0 ? (
        <GovernanceEmptyCard
          icon={<ClipboardCheck className="size-5" />}
          title={t('admin.governance.compliance.emptyTitle')}
          description={t('admin.governance.compliance.emptyDesc')}
        />
      ) : (
        <table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-[28%]" />
            <col className="w-[18%]" />
            <col className="w-[16%]" />
            <col className="w-[38%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-border bg-surface-subtle text-left text-muted">
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.checksTable.control')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.checksTable.checkedAt')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.checksTable.result')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.checksTable.findings')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {checks.map((ch) => (
              <tr key={ch.id} className="hover:bg-surface-subtle/60">
                <td className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-medium text-fg">
                    {ch.controlTitle ?? `Control #${ch.controlId}`}
                  </span>
                  <span className="block truncate font-mono text-[11px] text-muted">
                    {ch.controlCode ?? `#${ch.controlId}`}
                  </span>
                </td>
                <td className="overflow-hidden px-3 py-2.5 text-muted">
                  <span className="block truncate">{formatDateTime(ch.checkedAt, locale)}</span>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <Badge tone={checkResultTone(ch.result)} variant="soft">
                      {translateEnumLabel(t, 'checkResults', ch.result)}
                    </Badge>
                    {ch.score !== null && (
                      <span className="font-mono text-muted">{`${ch.score}%`}</span>
                    )}
                  </div>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate text-fg">
                    {ch.findings ?? ch.remediationPlan ?? t('admin.governance.common.none')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

/** Bảng bằng chứng */
export const EvidencesView: React.FC<{
  evidences: ComplianceEvidenceItem[];
  canManage: boolean;
  onDelete: (target: ComplianceDeleteTarget) => void;
}> = ({ evidences, canManage, onDelete }) => {
  const { t, locale } = useLocale();
  return (
    <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
      {evidences.length === 0 ? (
        <GovernanceEmptyCard
          icon={<FileText className="size-5" />}
          title={t('admin.governance.compliance.emptyTitle')}
          description={t('admin.governance.compliance.emptyDesc')}
        />
      ) : (
        <table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-[40%]" />
            <col className="w-[14%]" />
            <col className="w-[16%]" />
            <col className="w-[20%]" />
            <col className="w-[10%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-border bg-surface-subtle text-left text-muted">
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.evidencesTable.titleType')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.evidencesTable.controlId')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.evidencesTable.status')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.evidencesTable.validUntil')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                {t('admin.governance.common.actions')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {evidences.map((ev) => (
              <tr key={ev.id} className="hover:bg-surface-subtle/60">
                <td className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-medium text-fg">{ev.title}</span>
                  <span className="block truncate text-[11px] text-muted">
                    {translateEnumLabel(t, 'evidenceTypes', ev.evidenceType)}
                  </span>
                </td>
                <td className="overflow-hidden px-3 py-2.5 font-mono text-fg">
                  {`#${ev.controlId}`}
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <Badge tone={evidenceStatusTone(ev.status)} variant="soft">
                    {translateEnumLabel(t, 'evidenceStatuses', ev.status)}
                  </Badge>
                </td>
                <td className="overflow-hidden px-3 py-2.5 text-muted">
                  <span className="block truncate">
                    {ev.validUntil
                      ? formatDateTime(ev.validUntil, locale)
                      : t('admin.governance.common.none')}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right">
                  {canManage && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={t('admin.governance.common.delete')}
                      onClick={() => onDelete({ kind: 'evidence', id: ev.id, label: ev.title })}
                      className="h-7 px-2 text-xs text-rose-600"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

/** Bảng nhà cung cấp */
export const VendorsView: React.FC<{
  vendors: ComplianceVendorItem[];
  canVendorManage: boolean;
  onOpenAssessments: (vendor: ComplianceVendorItem) => void;
  onDelete: (target: ComplianceDeleteTarget) => void;
}> = ({ vendors, canVendorManage, onOpenAssessments, onDelete }) => {
  const { t } = useLocale();
  return (
    <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
      {vendors.length === 0 ? (
        <GovernanceEmptyCard
          icon={<Building2 className="size-5" />}
          title={t('admin.governance.compliance.emptyTitle')}
          description={t('admin.governance.compliance.emptyDesc')}
        />
      ) : (
        <table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-[24%]" />
            <col className="w-[12%]" />
            <col className="w-[13%]" />
            <col className="w-[22%]" />
            <col className="w-[14%]" />
            <col className="w-[15%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-border bg-surface-subtle text-left text-muted">
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.vendorsTable.codeName')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.vendorsTable.category')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.vendorsTable.criticality')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.vendorsTable.safeguards')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.compliance.vendorsTable.dueStatus')}
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                {t('admin.governance.common.actions')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {vendors.map((v) => (
              <tr key={v.id} className="hover:bg-surface-subtle/60">
                <td className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-medium text-fg">{v.name}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">
                    {v.vendorCode}
                  </span>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <Badge tone="info" variant="outline">
                    {translateEnumLabel(t, 'vendorCategories', v.category)}
                  </Badge>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <Badge tone={riskLevelTone(v.criticality)} variant="soft">
                    {translateEnumLabel(t, 'severities', v.criticality)}
                  </Badge>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate text-fg">
                    {v.fallbackVendorName ?? t('admin.governance.common.none')}
                  </span>
                  <span className="block truncate text-[11px] text-muted">
                    {`${t('admin.governance.compliance.dialogs.dpaSigned')}: ${
                      v.dpaSigned
                        ? t('admin.governance.common.yes')
                        : t('admin.governance.common.no')
                    }`}
                  </span>
                </td>
                <td className="overflow-hidden px-3 py-2.5">
                  <Badge tone={dueStatusTone(v.reviewDueStatus)} variant="soft">
                    {translateEnumLabel(t, 'dueStatuses', v.reviewDueStatus)}
                  </Badge>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onOpenAssessments(v)}
                      className="h-7 px-2 text-xs text-primary"
                    >
                      {t('admin.governance.compliance.actions.assessments')}
                    </Button>
                    {canVendorManage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={t('admin.governance.common.delete')}
                        onClick={() => onDelete({ kind: 'vendor', id: v.id, label: v.name })}
                        className="h-7 px-2 text-xs text-rose-600"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};
