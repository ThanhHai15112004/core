import React, { useMemo } from 'react';
import {
  CheckCircle2,
  Database,
  HardDrive,
  Lock,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { toneOf, type Tone } from '@core/theme';
import { Badge, Button, Switch } from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  StatGrid,
  StatTile,
  type ColumnDef,
} from '@core/ui/blocks';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../../services/backup-ops.api';
import type {
  BackupOverviewView,
  BackupPolicyView,
  BackupRecordView,
  BackupTargetType,
} from '../../types/backup-ops.types';
import {
  describeCronExpression,
  isPolicyStale,
  recordStatusTone,
  verifyStatusTone,
  versioningStatusTone,
} from './backup-format';

interface BackupPoliciesTabProps {
  overview: BackupOverviewView | undefined;
  policies: BackupPolicyView[];
  loading: boolean;
  onJumpToRecords: (targetType: BackupTargetType) => void;
  onEnableVersioning: () => void;
  onCreatePolicy: () => void;
  onEditPolicy: (policy: BackupPolicyView) => void;
  onRunPolicy: (policy: BackupPolicyView) => void;
}

export const BackupPoliciesTab: React.FC<BackupPoliciesTabProps> = ({
  overview,
  policies,
  loading,
  onJumpToRecords,
  onEnableVersioning,
  onCreatePolicy,
  onEditPolicy,
  onRunPolicy,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const toggleMut = useAppMutation({
    mutationFn: (payload: { id: number; isEnabled: boolean; code: string }) =>
      backupOpsApi.updatePolicy(payload.id, { isEnabled: payload.isEnabled }),
    invalidate: [BACKUP_OPS_KEYS.all],
    success: (_res, vars) => t('mon.backups.policies.toggleSuccess', { code: vars.code }),
    error: t('mon.backups.policies.toggleError'),
  });

  const renderLatestTile = (
    title: string,
    icon: React.ReactNode,
    record: BackupRecordView | null | undefined,
    targetType: BackupTargetType,
  ) => {
    const tone: Tone = !record
      ? 'unknown'
      : record.status === 'FAILED'
        ? 'crit'
        : record.verifyStatus === 'PASSED'
          ? 'ok'
          : 'warn';

    const statusBadgeText = record ? t(`mon.backups.verifyStatus.${record.verifyStatus}`) : undefined;
    const sizeText =
      record && record.storedSizeBytes !== null ? f.bytes(record.storedSizeBytes) : NO_VALUE;

    return (
      <StatTile
        icon={icon}
        iconTone={tone === 'unknown' ? 'info' : tone}
        tone={tone}
        label={title}
        value={
          record ? (
            <RelativeTime value={record.completedAt ?? record.startedAt} />
          ) : (
            t('mon.backups.kpi.noRecord')
          )
        }
        inlineNote={statusBadgeText}
        inlineNoteTone={record ? verifyStatusTone(record.verifyStatus) : 'unknown'}
        sub={
          record ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-2xs">{sizeText}</span>
              <Badge tone={record.encrypted ? 'ok' : 'warn'} size="xs">
                {record.encrypted
                  ? t('mon.backups.kpi.encryptedBadge')
                  : t('mon.backups.kpi.plainBadge')}
              </Badge>
              <Badge tone={recordStatusTone(record.status)} size="xs">
                {t(`mon.backups.recordStatus.${record.status}`)}
              </Badge>
            </span>
          ) : (
            NO_VALUE
          )
        }
        loading={loading && !overview}
        onClick={() => onJumpToRecords(targetType)}
      />
    );
  };

  const ver = overview?.storageVersioning;
  const verTone: Tone = ver ? versioningStatusTone(ver.status) : 'unknown';
  const canEnableVersioning = Boolean(ver?.supported && ver.status !== 'enabled');

  const drillPct =
    overview && overview.drillTotalCount > 0
      ? Math.round((overview.drillPassedCount / overview.drillTotalCount) * 100)
      : null;
  const drillTone: Tone =
    drillPct === null ? 'unknown' : drillPct >= 90 ? 'ok' : drillPct >= 60 ? 'warn' : 'crit';

  const columns = useMemo<ColumnDef<BackupPolicyView, unknown>[]>(
    () => [
      {
        id: 'policy',
        header: t('mon.backups.policies.cols.policy'),
        accessorFn: (row) => row.name,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-medium text-fg">{p.name}</div>
              <div className="flex flex-wrap items-center gap-1.5 text-2xs font-mono text-muted">
                <span>{p.code}</span>
                <span>{'·'}</span>
                <span>{p.storagePrefix}</span>
              </div>
            </div>
          );
        },
      },
      {
        id: 'targetType',
        header: t('mon.backups.policies.cols.target'),
        accessorFn: (row) => row.targetType,
        cell: ({ row }) => (
          <Badge tone={row.original.targetType === 'DATABASE' ? 'info' : 'unknown'} size="xs">
            {t(`mon.backups.target.${row.original.targetType}`)}
          </Badge>
        ),
      },
      {
        id: 'schedule',
        header: t('mon.backups.policies.cols.schedule'),
        accessorFn: (row) => row.scheduleCron,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="min-w-0">
              <div className="text-xs font-medium text-fg">
                {describeCronExpression(p.scheduleCron, t)}
              </div>
              <div className="font-mono text-2xs text-muted">
                {`${p.scheduleCron} · ${p.timezone}`}
              </div>
            </div>
          );
        },
      },
      {
        id: 'retention',
        header: t('mon.backups.policies.cols.retention'),
        accessorFn: (row) => row.retentionDays,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="text-xs tabular-nums">
              <div className="text-fg">
                {t('mon.backups.policies.retentionVal', {
                  days: p.retentionDays,
                  count: p.maxKeepCount,
                })}
              </div>
              <div className="text-2xs text-muted">
                {t('mon.backups.policies.staleRule', { hours: p.staleThresholdHours })}
              </div>
            </div>
          );
        },
      },
      {
        id: 'protection',
        header: t('mon.backups.policies.cols.protection'),
        enableSorting: false,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex flex-wrap gap-1">
              {p.encryptionEnabled && (
                <Badge tone="ok" size="xs">
                  {t('mon.backups.policies.flagEncrypted')}
                </Badge>
              )}
              {p.compressionEnabled && (
                <Badge tone="unknown" size="xs">
                  {t('mon.backups.policies.flagCompressed')}
                </Badge>
              )}
              {p.autoVerifyDrill && (
                <Badge tone="info" size="xs">
                  {t('mon.backups.policies.flagAutoDrill')}
                </Badge>
              )}
              {p.alertOnFailure && (
                <Badge tone="warn" size="xs">
                  {t('mon.backups.policies.flagAlert')}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'lastNext',
        header: t('mon.backups.policies.cols.lastNext'),
        accessorFn: (row) => row.lastRunAt ?? '',
        cell: ({ row }) => {
          const p = row.original;
          const stale = isPolicyStale(p);
          return (
            <div className="flex flex-col gap-0.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {p.lastRunAt ? (
                  <RelativeTime value={p.lastRunAt} className="font-medium text-fg" />
                ) : (
                  <span className="text-muted">{t('mon.backups.policies.neverRun')}</span>
                )}
                {p.lastStatus && (
                  <Badge tone={toneOf(p.lastStatus)} size="xs">
                    {p.lastStatus}
                  </Badge>
                )}
                {stale && (
                  <Badge tone="crit" size="xs">
                    {t('mon.backups.policies.staleBadge', { hours: p.staleThresholdHours })}
                  </Badge>
                )}
              </div>
              {p.nextRunAt && (
                <div className="text-2xs text-muted">
                  {t('mon.backups.policies.nextRunLabel', {
                    time: f.dateTime(p.nextRunAt, false),
                  })}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'isEnabled',
        header: t('mon.backups.policies.cols.enabled'),
        accessorFn: (row) => (row.isEnabled ? 1 : 0),
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Switch
                checked={p.isEnabled}
                disabled={toggleMut.isPending}
                onCheckedChange={(checked) =>
                  toggleMut.mutate({ id: p.id, isEnabled: checked, code: p.code })
                }
                aria-label={p.code}
              />
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: t('mon.backups.policies.cols.actions'),
        meta: { align: 'right' },
        enableSorting: false,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <Button size="xs" variant="secondary" onClick={() => onRunPolicy(p)}>
                <Play className="size-3" />
                <span>{t('mon.backups.policies.runBtn')}</span>
              </Button>
              <Button size="xs" variant="ghost" onClick={() => onEditPolicy(p)}>
                <Pencil className="size-3" />
                <span>{t('mon.backups.policies.editBtn')}</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [t, f, toggleMut, onRunPolicy, onEditPolicy],
  );

  return (
    <div className="flex flex-col gap-4">
      <StatGrid columns={4}>
        {renderLatestTile(
          t('mon.backups.kpi.lastDbTitle'),
          <Database className="size-5" />,
          overview?.latestDatabaseBackup,
          'DATABASE',
        )}

        {renderLatestTile(
          t('mon.backups.kpi.lastStorageTitle'),
          <HardDrive className="size-5" />,
          overview?.latestStorageBackup,
          'STORAGE',
        )}

        <StatTile
          icon={<Lock className="size-5" />}
          iconTone={verTone === 'unknown' ? 'info' : verTone}
          tone={verTone}
          label={t('mon.backups.kpi.versioningTitle')}
          value={
            ver
              ? t(`mon.backups.kpi.versioningStatus.${ver.status}`)
              : NO_VALUE
          }
          sub={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="truncate">
                {ver
                  ? ver.bucket
                    ? t('mon.backups.kpi.versioningSub', {
                        driver: ver.driver,
                        bucket: ver.bucket,
                      })
                    : t('mon.backups.kpi.versioningNoBucket', { driver: ver.driver })
                  : NO_VALUE}
              </span>
              {canEnableVersioning && (
                <Button size="xs" variant="primary" onClick={onEnableVersioning}>
                  {t('mon.backups.kpi.enableVersioningBtn')}
                </Button>
              )}
            </div>
          }
          loading={loading && !overview}
        />

        <StatTile
          icon={
            drillTone === 'ok' ? (
              <CheckCircle2 className="size-5" />
            ) : (
              <ShieldCheck className="size-5" />
            )
          }
          iconTone={drillTone === 'unknown' ? 'info' : drillTone}
          tone={drillTone}
          label={t('mon.backups.kpi.drillsTitle')}
          value={drillPct !== null ? `${drillPct}%` : NO_VALUE}
          inlineNote={
            overview
              ? `${overview.drillPassedCount}/${overview.drillTotalCount}`
              : undefined
          }
          inlineNoteTone={drillTone}
          sub={
            overview
              ? t('mon.backups.kpi.drillsSub', {
                  passed: overview.drillPassedCount,
                  total: overview.drillTotalCount,
                  bytes: f.bytes(overview.totalStoredBytes),
                  success: f.compact(overview.successfulRecords),
                })
              : NO_VALUE
          }
          loading={loading && !overview}
        />
      </StatGrid>

      <Panel
        title={t('mon.backups.policies.panelTitle')}
        hint={t('mon.backups.policies.panelHint')}
        actions={
          <Button size="xs" variant="primary" onClick={onCreatePolicy}>
            <Plus className="size-3.5" />
            <span>{t('mon.backups.policies.newBtn')}</span>
          </Button>
        }
        flush
      >
        {loading && policies.length === 0 ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : (
          <DataTable
            data={policies}
            columns={columns}
            getRowId={(row) => String(row.id)}
            onRowClick={onEditPolicy}
            rowTone={(row) =>
              isPolicyStale(row) ? 'warn' : row.lastStatus === 'FAILED' ? 'crit' : undefined
            }
            emptyMessage={t('mon.backups.policies.empty')}
          />
        )}
      </Panel>
    </div>
  );
};
