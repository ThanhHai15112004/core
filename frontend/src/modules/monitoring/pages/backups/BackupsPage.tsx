import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  History,
  ListChecks,
  Play,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { Badge, Button } from '@core/ui/primitives';
import {
  ConfirmDialog,
  PageHeader,
  PageTabs,
  PanelState,
  RelativeTime,
  type PageTab,
} from '@core/ui/blocks';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../../services/backup-ops.api';
import type {
  BackupPolicyView,
  BackupRecordView,
  BackupTargetType,
} from '../../types/backup-ops.types';
import { backupHealthTone } from './backup-format';
import { BackupPoliciesTab } from './BackupPoliciesTab';
import { BackupPolicyFormDrawer } from './BackupPolicyFormDrawer';
import { BackupRecordDetailDrawer } from './BackupRecordDetailDrawer';
import { BackupRecordsTab } from './BackupRecordsTab';
import { BackupRestoresTab } from './BackupRestoresTab';
import { RestoreActionDialog } from './RestoreActionDialog';
import { RunBackupDialog } from './RunBackupDialog';
import { VerifyDrillDialog } from './VerifyDrillDialog';

type BackupsTabId = 'policies' | 'records' | 'restores';

export const BackupsPage: React.FC = () => {
  const { t } = useLocale();
  const [activeTab, setActiveTab] = useState<BackupsTabId>('policies');
  const [recordsTargetFilter, setRecordsTargetFilter] = useState<'ALL' | BackupTargetType>('ALL');

  const [policyDrawerOpen, setPolicyDrawerOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<BackupPolicyView | null>(null);
  const [runDialogOpen, setRunDialogOpen] = useState(false);
  const [runPolicyTarget, setRunPolicyTarget] = useState<BackupPolicyView | null>(null);
  const [pruneConfirmOpen, setPruneConfirmOpen] = useState(false);
  const [versioningConfirmOpen, setVersioningConfirmOpen] = useState(false);

  const [detailRecord, setDetailRecord] = useState<BackupRecordView | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<BackupRecordView | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<BackupRecordView | null>(null);
  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false);

  const overviewQuery = useLiveQuery(BACKUP_OPS_KEYS.overview, backupOpsApi.getOverview);
  const policiesQuery = useLiveQuery(BACKUP_OPS_KEYS.policies, backupOpsApi.listPolicies);

  const pruneMut = useAppMutation({
    mutationFn: backupOpsApi.pruneExpired,
    invalidate: [BACKUP_OPS_KEYS.all],
    success: (res) =>
      t('mon.backups.header.pruneSuccess', {
        scanned: res.scannedCount,
        purged: res.purgedCount,
        kept: res.skippedLastGoodCount,
      }),
    error: t('mon.backups.header.pruneError'),
    onSuccess: () => setPruneConfirmOpen(false),
  });

  const versioningMut = useAppMutation({
    mutationFn: backupOpsApi.enableStorageVersioning,
    invalidate: [BACKUP_OPS_KEYS.all],
    success: (res) =>
      t('mon.backups.kpi.enableVersioningSuccess', {
        bucket: res.bucket ?? res.driver,
      }),
    error: t('mon.backups.kpi.enableVersioningError'),
    onSuccess: () => setVersioningConfirmOpen(false),
  });

  const overview = overviewQuery.data;
  const policies = policiesQuery.data ?? overview?.policies ?? [];

  const healthTone = backupHealthTone(overview?.healthStatus, overview?.stalePoliciesCount ?? 0);

  const latestGoodAt = useMemo(() => {
    const candidates = [overview?.latestDatabaseBackup, overview?.latestStorageBackup]
      .filter((r): r is BackupRecordView => Boolean(r && r.status === 'SUCCESS'))
      .map((r) => r.completedAt ?? r.startedAt);
    if (candidates.length === 0) return null;
    return candidates.sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
  }, [overview]);

  const tabs = useMemo<PageTab<BackupsTabId>[]>(
    () => [
      {
        id: 'policies',
        label: t('mon.backups.tabs.policies'),
        icon: ShieldCheck,
        count: overview && overview.stalePoliciesCount > 0 ? overview.stalePoliciesCount : undefined,
        countTone: 'crit',
      },
      {
        id: 'records',
        label: t('mon.backups.tabs.records'),
        icon: ListChecks,
        count: overview && overview.failedRecords24h > 0 ? overview.failedRecords24h : undefined,
        countTone: 'crit',
      },
      {
        id: 'restores',
        label: t('mon.backups.tabs.restores'),
        icon: History,
      },
    ],
    [t, overview],
  );

  if (overviewQuery.isError && !overview) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t('mon.backups.title')} icon={ArchiveRestore} />
        <PanelState
          status="error"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('mon.backups.title')}
        icon={ArchiveRestore}
        status={
          overview
            ? {
                tone: healthTone,
                label: t(`mon.backups.header.health.${overview.healthStatus}`),
              }
            : undefined
        }
        description={
          overview && (
            <span className="inline-flex flex-wrap items-center gap-2 text-xs">
              <span>
                {t('mon.backups.header.lastGood')}
                {': '}
                {latestGoodAt ? (
                  <RelativeTime value={latestGoodAt} className="font-medium text-fg" />
                ) : (
                  <span className="text-muted">{t('mon.backups.header.noBackupYet')}</span>
                )}
              </span>
              {overview.stalePoliciesCount > 0 && (
                <Badge tone="crit" size="xs">
                  {t('mon.backups.header.stalePill', { count: overview.stalePoliciesCount })}
                </Badge>
              )}
              <Badge
                tone={
                  !overview.encryptionEnabled
                    ? 'warn'
                    : overview.encryptionConfigured
                      ? 'ok'
                      : 'crit'
                }
                size="xs"
              >
                {!overview.encryptionEnabled
                  ? t('mon.backups.header.encryptionOff')
                  : overview.encryptionConfigured
                    ? t('mon.backups.header.encryptionOn')
                    : t('mon.backups.header.encryptionMissingKey')}
              </Badge>
              <Badge tone={overview.restoreExecutionEnabled ? 'ok' : 'unknown'} size="xs">
                {overview.restoreExecutionEnabled
                  ? t('mon.backups.header.restoreExecEnabled')
                  : t('mon.backups.header.restoreExecLocked')}
              </Badge>
            </span>
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={pruneMut.isPending}
              onClick={() => setPruneConfirmOpen(true)}
            >
              <Trash2 className="size-3.5" />
              <span>{t('mon.backups.header.pruneBtn')}</span>
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setRunPolicyTarget(null);
                setRunDialogOpen(true);
              }}
            >
              <Play className="size-3.5" />
              <span>{t('mon.backups.header.runNowBtn')}</span>
            </Button>
          </div>
        }
      />

      {overview && !overview.enabled && (
        <div className="flex items-start gap-2 rounded-xl border border-warn-border bg-warn-bg px-4 py-3 text-xs text-warn-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{t('mon.backups.header.disabledBanner')}</span>
        </div>
      )}

      {overview && overview.encryptionEnabled && !overview.encryptionConfigured && (
        <div className="flex items-start gap-2 rounded-xl border border-crit-border bg-crit-bg px-4 py-3 text-xs text-crit-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{t('mon.backups.header.noEncryptionKeyBanner')}</span>
        </div>
      )}

      <PageTabs tabs={tabs} value={activeTab} onChange={setActiveTab} />

      {activeTab === 'policies' && (
        <BackupPoliciesTab
          overview={overview}
          policies={policies}
          loading={overviewQuery.isPending || policiesQuery.isPending}
          onJumpToRecords={(targetType) => {
            setRecordsTargetFilter(targetType);
            setActiveTab('records');
          }}
          onEnableVersioning={() => setVersioningConfirmOpen(true)}
          onCreatePolicy={() => {
            setEditingPolicy(null);
            setPolicyDrawerOpen(true);
          }}
          onEditPolicy={(policy) => {
            setEditingPolicy(policy);
            setPolicyDrawerOpen(true);
          }}
          onRunPolicy={(policy) => {
            setRunPolicyTarget(policy);
            setRunDialogOpen(true);
          }}
        />
      )}

      {activeTab === 'records' && (
        <BackupRecordsTab
          targetFilter={recordsTargetFilter}
          onTargetFilterChange={setRecordsTargetFilter}
          onSelectRecord={setDetailRecord}
          onVerifyRecord={setVerifyTarget}
          onRestoreRecord={(rec) => {
            setRestoreTarget(rec);
            setRestoreDialogOpen(true);
          }}
        />
      )}

      {activeTab === 'restores' && (
        <BackupRestoresTab
          onOpenRestoreDialog={() => {
            setRestoreTarget(null);
            setRestoreDialogOpen(true);
          }}
        />
      )}

      <BackupPolicyFormDrawer
        open={policyDrawerOpen}
        onOpenChange={setPolicyDrawerOpen}
        policy={editingPolicy}
      />

      <BackupRecordDetailDrawer
        record={detailRecord}
        open={Boolean(detailRecord)}
        onOpenChange={(o) => {
          if (!o) setDetailRecord(null);
        }}
        onVerify={(rec) => setVerifyTarget(rec)}
        onRestore={(rec) => {
          setRestoreTarget(rec);
          setRestoreDialogOpen(true);
        }}
      />

      <RunBackupDialog
        open={runDialogOpen}
        onOpenChange={setRunDialogOpen}
        policies={policies}
        initialPolicy={runPolicyTarget}
      />

      <VerifyDrillDialog
        open={Boolean(verifyTarget)}
        onOpenChange={(o) => {
          if (!o) setVerifyTarget(null);
        }}
        record={verifyTarget}
      />

      <RestoreActionDialog
        open={restoreDialogOpen}
        onOpenChange={setRestoreDialogOpen}
        record={restoreTarget}
        restoreExecutionEnabled={Boolean(overview?.restoreExecutionEnabled)}
      />

      <ConfirmDialog
        open={pruneConfirmOpen}
        onOpenChange={setPruneConfirmOpen}
        title={t('mon.backups.header.pruneConfirmTitle')}
        description={t('mon.backups.header.pruneConfirmDesc')}
        confirmLabel={t('mon.backups.header.pruneBtn')}
        tone="danger"
        loading={pruneMut.isPending}
        onConfirm={() => pruneMut.mutate()}
      />

      <ConfirmDialog
        open={versioningConfirmOpen}
        onOpenChange={setVersioningConfirmOpen}
        title={t('mon.backups.kpi.enableVersioningTitle')}
        description={t('mon.backups.kpi.enableVersioningDesc', {
          bucket: overview?.storageVersioning.bucket ?? overview?.storageVersioning.driver ?? 'S3',
          keyword: 'ENABLE_VERSIONING',
        })}
        confirmLabel={t('mon.backups.kpi.enableVersioningBtn')}
        typeToConfirm="ENABLE_VERSIONING"
        loading={versioningMut.isPending}
        onConfirm={() => versioningMut.mutate()}
      />
    </div>
  );
};
