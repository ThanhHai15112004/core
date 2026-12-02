import React from 'react';
import { AlertTriangle, RotateCcw, ShieldCheck } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  CopyButton,
  DetailSection,
  DetailSheet,
  JsonView,
  KeyValueGrid,
  type KeyValueItem,
} from '@core/ui/blocks';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../../services/backup-ops.api';
import type { BackupRecordView } from '../../types/backup-ops.types';
import { recordStatusTone, verifyStatusTone } from './backup-format';

interface BackupRecordDetailDrawerProps {
  record: BackupRecordView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVerify: (record: BackupRecordView) => void;
  onRestore: (record: BackupRecordView) => void;
}

export const BackupRecordDetailDrawer: React.FC<BackupRecordDetailDrawerProps> = ({
  record,
  open,
  onOpenChange,
  onVerify,
  onRestore,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    BACKUP_OPS_KEYS.recordDetail(record?.id ?? 0),
    () => backupOpsApi.getRecord(record!.id),
    { enabled: open && Boolean(record?.id) },
  );

  const item = detailQuery.data ?? record;

  if (!item) {
    return (
      <DetailSheet open={open} onOpenChange={onOpenChange} title={NO_VALUE} width="lg">
        <div className="px-5 py-4 text-xs text-muted">{NO_VALUE}</div>
      </DetailSheet>
    );
  }

  const canAction = item.status === 'SUCCESS';
  const vTone = verifyStatusTone(item.verifyStatus);
  const sTone = recordStatusTone(item.status);

  const summaryItems: KeyValueItem[] = [
    { label: t('mon.backups.recordDetail.backupCode'), value: item.backupCode, mono: true },
    {
      label: t('mon.backups.recordDetail.policyCode'),
      value: item.policyCode ?? NO_VALUE,
      mono: true,
    },
    { label: t('mon.backups.recordDetail.targetType'), value: t(`mon.backups.target.${item.targetType}`) },
    {
      label: t('mon.backups.recordDetail.triggerSource'),
      value: t(`mon.backups.trigger.${item.triggerSource}`),
    },
    { label: t('mon.backups.recordDetail.engine'), value: item.engine ?? NO_VALUE, mono: true },
    {
      label: t('mon.backups.recordDetail.storageDriver'),
      value: item.storageDriver ?? NO_VALUE,
      mono: true,
    },
    {
      label: t('mon.backups.recordDetail.storageKey'),
      value: item.storageKey ? (
        <span className="inline-flex items-center gap-1 break-all">
          <span>{item.storageKey}</span>
          <CopyButton value={item.storageKey} />
        </span>
      ) : (
        NO_VALUE
      ),
      mono: true,
    },
    {
      label: t('mon.backups.recordDetail.triggeredBy'),
      value: item.triggeredByName ?? NO_VALUE,
    },
    {
      label: t('mon.backups.recordDetail.originalSize'),
      value: item.originalSizeBytes !== null ? f.bytes(item.originalSizeBytes) : NO_VALUE,
    },
    {
      label: t('mon.backups.recordDetail.storedSize'),
      value: item.storedSizeBytes !== null ? f.bytes(item.storedSizeBytes) : NO_VALUE,
    },
    {
      label: t('mon.backups.recordDetail.duration'),
      value: item.durationMs !== null ? f.duration(item.durationMs) : NO_VALUE,
    },
    { label: t('mon.backups.recordDetail.startedAt'), value: f.dateTime(item.startedAt, true) },
    {
      label: t('mon.backups.recordDetail.completedAt'),
      value: item.completedAt ? f.dateTime(item.completedAt, true) : NO_VALUE,
    },
    {
      label: t('mon.backups.recordDetail.expiresAt'),
      value: item.expiresAt ? f.dateTime(item.expiresAt, false) : NO_VALUE,
    },
  ];

  const cryptoItems: KeyValueItem[] = [
    {
      label: t('mon.backups.recordDetail.encryptionAlg'),
      value: item.encrypted
        ? item.encryptionAlgorithm ?? t('mon.backups.kpi.encryptedBadge')
        : t('mon.backups.kpi.plainBadge'),
      mono: true,
    },
    {
      label: t('mon.backups.recordDetail.compressed'),
      value: item.compressed ? t('mon.backups.recordDetail.yes') : t('mon.backups.recordDetail.no'),
    },
    {
      label: t('mon.backups.recordDetail.lastVerifiedAt'),
      value: item.lastVerifiedAt ? f.dateTime(item.lastVerifiedAt, true) : NO_VALUE,
    },
    {
      label: t('mon.backups.recordDetail.plaintextSha256'),
      value: item.plaintextSha256 ? (
        <span className="inline-flex items-center gap-1 break-all">
          <span>{item.plaintextSha256}</span>
          <CopyButton value={item.plaintextSha256} />
        </span>
      ) : (
        NO_VALUE
      ),
      mono: true,
    },
    {
      label: t('mon.backups.recordDetail.artifactSha256'),
      value: item.artifactSha256 ? (
        <span className="inline-flex items-center gap-1 break-all">
          <span>{item.artifactSha256}</span>
          <CopyButton value={item.artifactSha256} />
        </span>
      ) : (
        NO_VALUE
      ),
      mono: true,
    },
  ];

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('mon.backups.recordDetail.title', { code: item.backupCode })}
      subtitle={item.storageKey ?? undefined}
      status={{ tone: sTone, label: t(`mon.backups.recordStatus.${item.status}`) }}
      width="lg"
      actions={
        <>
          <Badge tone={vTone} size="xs">
            {t(`mon.backups.verifyStatus.${item.verifyStatus}`)}
          </Badge>
          <Button
            size="xs"
            variant="secondary"
            disabled={!canAction}
            onClick={() => onVerify(item)}
          >
            <ShieldCheck className="size-3.5" />
            <span>{t('mon.backups.records.verifyDrillBtn')}</span>
          </Button>
          <Button
            size="xs"
            variant="primary"
            disabled={!canAction}
            onClick={() => onRestore(item)}
          >
            <RotateCcw className="size-3.5" />
            <span>{t('mon.backups.records.restoreBtn')}</span>
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 px-5 py-4">
        {item.errorMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-crit-border bg-crit-bg px-3 py-2.5 text-xs text-crit-fg">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold">{t('mon.backups.recordDetail.errorTitle')}</div>
              <div className="mt-0.5 break-words font-mono">{item.errorMessage}</div>
            </div>
          </div>
        )}

        {item.status === 'SUCCESS' && item.verifyStatus !== 'PASSED' && (
          <div className="flex items-start gap-2 rounded-lg border border-warn-border bg-warn-bg px-3 py-2.5 text-xs text-warn-fg">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{t('mon.backups.recordDetail.notVerifiedHint')}</span>
          </div>
        )}

        <DetailSection title={t('mon.backups.recordDetail.sectionSummary')}>
          <KeyValueGrid items={summaryItems} columns={2} />
        </DetailSection>

        <DetailSection title={t('mon.backups.recordDetail.sectionIntegrity')}>
          <KeyValueGrid items={cryptoItems} columns={1} />
        </DetailSection>

        {item.verifySummary && (
          <DetailSection title={t('mon.backups.recordDetail.sectionVerify')}>
            <JsonView value={item.verifySummary} />
          </DetailSection>
        )}

        {item.metadata && (
          <DetailSection title={t('mon.backups.recordDetail.sectionMetadata')}>
            <JsonView value={item.metadata} />
          </DetailSection>
        )}
      </div>
    </DetailSheet>
  );
};
