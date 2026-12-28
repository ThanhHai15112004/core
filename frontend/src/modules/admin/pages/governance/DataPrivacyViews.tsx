import React from 'react';
import { CheckCircle2, Database, EyeOff, FileLock2, Unlock } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import {
  Badge,
  Button,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import type {
  ConsentDefinitionItem,
  DataClassificationItem,
  DataGovernanceOverviewItem,
  LegalHoldItem,
  RetentionSweepResult,
  SensitiveFieldItem,
  UserConsentItem,
} from '../../services/admin-governance.api';
import { classificationTone, legalHoldStatusTone, translateEnumLabel } from './governance-helpers';
import { GovernanceEmptyCard, GovernanceKpiCard } from './governance-ui';

/** Bốn ô số liệu đầu tab */
export const PrivacySummary: React.FC<{
  overview: DataGovernanceOverviewItem | undefined;
  classificationsCount: number;
  sensitiveFieldsCount: number;
  consentDefsCount: number;
}> = ({ overview, classificationsCount, sensitiveFieldsCount, consentDefsCount }) => {
  const { t, locale } = useLocale();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <GovernanceKpiCard
        label={t('admin.governance.privacy.kpi.classifications')}
        value={formatNumber(overview?.counts.classificationsTotal ?? classificationsCount, locale)}
        icon={<Database className="size-4" />}
      />
      <GovernanceKpiCard
        label={t('admin.governance.privacy.kpi.sensitiveFields')}
        value={formatNumber(overview?.counts.sensitiveFieldsTotal ?? sensitiveFieldsCount, locale)}
        sub={t('admin.governance.privacy.kpi.sensitiveMeta', {
          logCount: overview?.counts.logRedactedFieldsCount ?? 0,
          exportCount: overview?.counts.exportMaskedFieldsCount ?? 0,
        })}
        icon={<EyeOff className="size-4" />}
        toneClass="bg-pastel-sky-bg text-pastel-sky-fg"
      />
      <GovernanceKpiCard
        label={t('admin.governance.privacy.kpi.consentPurposes')}
        value={formatNumber(
          overview?.counts.activeConsentPurposesCount ?? consentDefsCount,
          locale,
        )}
        icon={<CheckCircle2 className="size-4" />}
        toneClass="bg-pastel-mint-bg text-pastel-mint-fg"
      />
      <GovernanceKpiCard
        label={t('admin.governance.privacy.kpi.legalHolds')}
        value={formatNumber(overview?.counts.activeLegalHoldsCount ?? 0, locale)}
        icon={<FileLock2 className="size-4" />}
        toneClass="bg-pastel-amber-bg text-pastel-amber-fg"
      />
    </div>
  );
};

/** Kết quả lần quét lưu giữ dữ liệu gần nhất */
export const RetentionSweepBanner: React.FC<{ lastSweep: RetentionSweepResult }> = ({
  lastSweep,
}) => {
  const { t, locale } = useLocale();
  return (
    <div className="space-y-2 rounded-xl border border-border bg-surface-subtle p-3 text-xs">
      <div className="font-medium text-fg">
        {t('admin.governance.privacy.sweepSummary', {
          mode: lastSweep.dryRun
            ? t('admin.governance.privacy.sweepModeDry')
            : t('admin.governance.privacy.sweepModeReal'),
          policies: lastSweep.evaluatedPolicies,
          time: formatDateTime(lastSweep.executedAt, locale),
        })}
      </div>
      {lastSweep.results.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {lastSweep.results.map((r) => (
            <Badge key={r.dataTypeCode} tone="info" variant="outline">
              {t('admin.governance.privacy.sweepRowMeta', {
                code: r.dataTypeCode,
                scanned: r.scannedCount,
                affected: r.affectedCount,
                skipped: r.skippedLegalHoldCount,
              })}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
};

/** Bảng phân loại dữ liệu và thời gian lưu giữ */
export const ClassificationsView: React.FC<{ classifications: DataClassificationItem[] }> = ({
  classifications,
}) => {
  const { t } = useLocale();
  return (
    <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
      {classifications.length === 0 ? (
        <GovernanceEmptyCard
          icon={<Database className="size-5" />}
          title={t('admin.governance.privacy.emptyTitle')}
          description={t('admin.governance.privacy.emptyDesc')}
        />
      ) : (
        <Table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-[20%]" />
            <col className="w-[23%]" />
            <col className="w-[14%]" />
            <col className="w-[9%]" />
            <col className="w-[18%]" />
            <col className="w-[16%]" />
          </colgroup>
          <TableHeader>
            <TableRow className="border-b border-border bg-surface-subtle text-left text-muted">
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.classificationsTable.code')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.classificationsTable.nameModule')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.classificationsTable.level')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.classificationsTable.pii')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.classificationsTable.retention')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.classificationsTable.legalBasis')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {classifications.map((c) => (
              <TableRow key={c.id} className="hover:bg-surface-subtle/60">
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-mono font-medium text-fg">
                    {c.dataTypeCode}
                  </span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-medium text-fg">{c.displayName}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">
                    {c.moduleName}
                  </span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <Badge tone={classificationTone(c.classificationLevel)} variant="soft">
                    {translateEnumLabel(t, 'classifications', c.classificationLevel)}
                  </Badge>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <Badge tone={c.containsPii ? 'warn' : 'unknown'} variant="outline">
                    {c.containsPii
                      ? t('admin.governance.common.yes')
                      : t('admin.governance.common.no')}
                  </Badge>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate text-fg">
                    {t('admin.governance.common.daysCount', { count: c.retentionDays })}
                  </span>
                  <span className="block truncate text-[11px] text-muted">
                    {translateEnumLabel(t, 'retentionActions', c.retentionAction)}
                  </span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate text-muted">
                    {c.legalBasis ?? t('admin.governance.common.none')}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
};

/** Bảng trường dữ liệu nhạy cảm */
export const SensitiveFieldsView: React.FC<{ sensitiveFields: SensitiveFieldItem[] }> = ({
  sensitiveFields,
}) => {
  const { t } = useLocale();
  return (
    <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
      {sensitiveFields.length === 0 ? (
        <GovernanceEmptyCard
          icon={<EyeOff className="size-5" />}
          title={t('admin.governance.privacy.emptyTitle')}
          description={t('admin.governance.privacy.emptyDesc')}
        />
      ) : (
        <Table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-[24%]" />
            <col className="w-[18%]" />
            <col className="w-[14%]" />
            <col className="w-[14%]" />
            <col className="w-[14%]" />
            <col className="w-[16%]" />
          </colgroup>
          <TableHeader>
            <TableRow className="border-b border-border bg-surface-subtle text-left text-muted">
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.sensitiveTable.resourceField')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.sensitiveTable.name')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.sensitiveTable.level')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.sensitiveTable.strategy')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.sensitiveTable.flags')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.sensitiveTable.permission')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {sensitiveFields.map((sf) => (
              <TableRow key={sf.id} className="hover:bg-surface-subtle/60">
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-mono font-medium text-fg">
                    {`${sf.resourceType}.${sf.fieldPath}`}
                  </span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate text-fg">{sf.displayName}</span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <Badge tone={classificationTone(sf.classificationLevel)} variant="soft">
                    {translateEnumLabel(t, 'classifications', sf.classificationLevel)}
                  </Badge>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate text-fg">
                    {translateEnumLabel(t, 'maskStrategies', sf.maskStrategy)}
                  </span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-mono text-[11px] text-fg">
                    {`${sf.redactInLog ? t('admin.governance.common.yes') : t('admin.governance.common.no')} / ${
                      sf.maskInExport
                        ? t('admin.governance.common.yes')
                        : t('admin.governance.common.no')
                    }`}
                  </span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-mono text-muted">
                    {sf.requiredPermission ?? t('admin.governance.common.none')}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
};

/** Bảng các mục đích xin đồng ý */
export const ConsentDefinitionsView: React.FC<{ consentDefs: ConsentDefinitionItem[] }> = ({
  consentDefs,
}) => {
  const { t } = useLocale();
  return (
    <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
      {consentDefs.length === 0 ? (
        <GovernanceEmptyCard
          icon={<CheckCircle2 className="size-5" />}
          title={t('admin.governance.privacy.emptyTitle')}
          description={t('admin.governance.privacy.emptyDesc')}
        />
      ) : (
        <Table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-[24%]" />
            <col className="w-[30%]" />
            <col className="w-[16%]" />
            <col className="w-[14%]" />
            <col className="w-[16%]" />
          </colgroup>
          <TableHeader>
            <TableRow className="border-b border-border bg-surface-subtle text-left text-muted">
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.consentsTable.purposeVersion')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.consentsTable.title')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.consentsTable.level')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.consentsTable.mandatory')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.consentsTable.validity')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {consentDefs.map((cd) => (
              <TableRow key={cd.id} className="hover:bg-surface-subtle/60">
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-mono font-medium text-fg">
                    {cd.purposeCode}
                  </span>
                  <span className="block truncate text-[11px] text-muted">{cd.policyVersion}</span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-medium text-fg">{cd.title}</span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <Badge tone={classificationTone(cd.classificationLevel)} variant="soft">
                    {translateEnumLabel(t, 'classifications', cd.classificationLevel)}
                  </Badge>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <Badge tone={cd.isMandatory ? 'warn' : 'unknown'} variant="outline">
                    {cd.isMandatory
                      ? t('admin.governance.common.yes')
                      : t('admin.governance.common.no')}
                  </Badge>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5 text-muted">
                  <span className="block truncate">
                    {cd.validityDays
                      ? t('admin.governance.common.daysCount', { count: cd.validityDays })
                      : t('admin.governance.common.none')}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
};

/** Bảng đồng ý của từng người dùng */
export const ConsentRecordsView: React.FC<{ consentRecords: UserConsentItem[] }> = ({
  consentRecords,
}) => {
  const { t, locale } = useLocale();
  return (
    <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
      <Table className="w-full table-fixed text-xs">
        <colgroup>
          <col className="w-[14%]" />
          <col className="w-[28%]" />
          <col className="w-[18%]" />
          <col className="w-[20%]" />
          <col className="w-[20%]" />
        </colgroup>
        <TableHeader>
          <TableRow className="border-b border-border bg-surface-subtle text-left text-muted">
            <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
              {t('admin.governance.privacy.consentsTable.user')}
            </TableHead>
            <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
              {t('admin.governance.privacy.consentsTable.purposeVersion')}
            </TableHead>
            <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
              {t('admin.governance.privacy.consentsTable.status')}
            </TableHead>
            <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
              {t('admin.governance.privacy.consentsTable.grantedAt')}
            </TableHead>
            <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
              {t('admin.governance.privacy.consentsTable.validity')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-border">
          {consentRecords.map((rec) => (
            <TableRow key={rec.id} className="hover:bg-surface-subtle/60">
              <TableCell className="overflow-hidden px-3 py-2.5 font-mono text-fg">{`#${rec.userId}`}</TableCell>
              <TableCell className="overflow-hidden px-3 py-2.5">
                <span className="block truncate font-mono text-fg">
                  {`${rec.purposeCode} (${rec.policyVersion})`}
                </span>
              </TableCell>
              <TableCell className="overflow-hidden px-3 py-2.5">
                <Badge
                  tone={
                    rec.consentStatus === 'GRANTED'
                      ? 'ok'
                      : rec.consentStatus === 'WITHDRAWN'
                        ? 'crit'
                        : 'warn'
                  }
                  variant="soft"
                >
                  {translateEnumLabel(t, 'consentStatuses', rec.consentStatus)}
                </Badge>
              </TableCell>
              <TableCell className="overflow-hidden px-3 py-2.5 text-muted">
                <span className="block truncate">{formatDateTime(rec.grantedAt, locale)}</span>
              </TableCell>
              <TableCell className="overflow-hidden px-3 py-2.5 text-muted">
                <span className="block truncate">
                  {rec.expiresAt
                    ? formatDateTime(rec.expiresAt, locale)
                    : t('admin.governance.common.none')}
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

/** Bảng lệnh giữ dữ liệu pháp lý */
export const LegalHoldsView: React.FC<{
  holds: LegalHoldItem[];
  canHoldManage: boolean;
  onRelease: (hold: LegalHoldItem) => void;
}> = ({ holds, canHoldManage, onRelease }) => {
  const { t, locale } = useLocale();
  return (
    <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
      {holds.length === 0 ? (
        <GovernanceEmptyCard
          icon={<FileLock2 className="size-5" />}
          title={t('admin.governance.privacy.emptyTitle')}
          description={t('admin.governance.privacy.emptyDesc')}
        />
      ) : (
        <Table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-[26%]" />
            <col className="w-[14%]" />
            <col className="w-[20%]" />
            <col className="w-[14%]" />
            <col className="w-[16%]" />
            <col className="w-[10%]" />
          </colgroup>
          <TableHeader>
            <TableRow className="border-b border-border bg-surface-subtle text-left text-muted">
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.holdsTable.codeTitle')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.holdsTable.scope')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.holdsTable.target')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.holdsTable.status')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                {t('admin.governance.privacy.holdsTable.period')}
              </TableHead>
              <TableHead className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                {t('admin.governance.common.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {holds.map((h) => (
              <TableRow key={h.id} className="hover:bg-surface-subtle/60">
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-medium text-fg">{h.title}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">
                    {h.holdCode}
                  </span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <Badge tone="info" variant="outline">
                    {translateEnumLabel(t, 'holdScopes', h.scopeType)}
                  </Badge>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <span className="block truncate font-mono text-fg">
                    {h.targetUserId
                      ? `User #${h.targetUserId}`
                      : h.dataTypeCode ||
                        (h.resourceType ? `${h.resourceType}:${h.resourceId ?? ''}` : '') ||
                        t('admin.governance.common.none')}
                  </span>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5">
                  <Badge tone={legalHoldStatusTone(h.holdStatus, h.holdStatusName)} variant="soft">
                    {translateEnumLabel(t, 'holdStatuses', h.holdStatusName)}
                  </Badge>
                </TableCell>
                <TableCell className="overflow-hidden px-3 py-2.5 text-muted">
                  <span className="block truncate">{formatDateTime(h.startsAt, locale)}</span>
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right">
                  {canHoldManage && h.holdStatus === 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onRelease(h)}
                      className="h-7 gap-1 px-2 text-xs text-primary"
                    >
                      <Unlock className="size-3.5" />
                      <span>{t('admin.governance.privacy.actions.releaseHold')}</span>
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
};
