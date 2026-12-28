import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitCommitHorizontal,
  History,
  Play,
  Rocket,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Switch,
} from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  StatusDot,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';
import type {
  BackfillDefinitionDto,
  BackfillJobDto,
  MigrationInfo,
  MigrationPreflightSummaryDto,
  MigrationRolloutHistoryDto,
  PostMigrationVerificationReport,
  RunBackfillInput,
  SafeMigrationDeployInput,
} from '../../types/database-ops.types';

interface DatabaseMigrationsTabProps {
  active: boolean;
}

export const DatabaseMigrationsTab: React.FC<DatabaseMigrationsTabProps> = ({ active }) => {
  const { t } = useLocale();
  const f = useFormat();

  const [preflightResult, setPreflightResult] = useState<MigrationPreflightSummaryDto | null>(null);
  const [verifyResult, setVerifyResult] = useState<PostMigrationVerificationReport | null>(null);

  const [deployOpen, setDeployOpen] = useState(false);
  const [dryRun, setDryRun] = useState(true);
  const [autoBackup, setAutoBackup] = useState(true);
  const [allowBreaking, setAllowBreaking] = useState(false);
  const [releaseVersion, setReleaseVersion] = useState('');
  const [approvalTicket, setApprovalTicket] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const [lockTimeoutMs, setLockTimeoutMs] = useState('5000');
  const [confirmText, setConfirmText] = useState('');

  const [backfillTarget, setBackfillTarget] = useState<BackfillDefinitionDto | null>(null);
  const [batchSize, setBatchSize] = useState('500');
  const [throttleMs, setThrottleMs] = useState('100');
  const [backfillDryRun, setBackfillDryRun] = useState(true);

  const migrationsQuery = useLiveQuery(
    DATABASE_OPS_KEYS.migrations,
    databaseOpsApi.getMigrations,
    { tier: 'slow', enabled: active },
  );

  const historyQuery = useLiveQuery(
    DATABASE_OPS_KEYS.migrationHistory(25),
    () => databaseOpsApi.getMigrationHistory(25),
    { tier: 'slow', enabled: active },
  );

  const backfillsQuery = useLiveQuery(
    DATABASE_OPS_KEYS.backfills(30),
    () => databaseOpsApi.getBackfills(30),
    { tier: 'live', enabled: active },
  );

  const preflightMut = useAppMutation({
    mutationFn: () => databaseOpsApi.runPreflight(false),
    success: false,
    error: t('mon.database.migrations.preflightError'),
    onSuccess: (res) => setPreflightResult(res),
  });

  const deployMut = useAppMutation({
    mutationFn: (payload: SafeMigrationDeployInput) => databaseOpsApi.deployMigrations(payload),
    invalidate: [DATABASE_OPS_KEYS.migrations, DATABASE_OPS_KEYS.migrationHistory(25), DATABASE_OPS_KEYS.all],
    success: (res) => t('mon.database.migrations.deploySuccess', { status: res.status }),
    error: t('mon.database.migrations.deployError'),
    onSuccess: (res) => {
      setDeployOpen(false);
      setConfirmText('');
      if (res.postCheck) setVerifyResult(res.postCheck);
    },
  });

  const verifyMut = useAppMutation({
    mutationFn: () => databaseOpsApi.verifyMigrations(),
    success: t('mon.database.migrations.verifySuccess'),
    error: t('mon.database.migrations.verifyError'),
    onSuccess: (res) => setVerifyResult(res),
  });

  const runBackfillMut = useAppMutation({
    mutationFn: (payload: RunBackfillInput) => databaseOpsApi.runBackfill(payload),
    invalidate: [DATABASE_OPS_KEYS.backfills(30)],
    success: (res) =>
      t('mon.database.backfills.runSuccess', {
        code: res.job.jobCode,
        mode: res.executionMode,
      }),
    error: t('mon.database.backfills.runError'),
    onSuccess: () => setBackfillTarget(null),
  });

  const cancelBackfillMut = useAppMutation({
    mutationFn: (id: number) => databaseOpsApi.cancelBackfill(id),
    invalidate: [DATABASE_OPS_KEYS.backfills(30)],
    success: t('mon.database.backfills.cancelSuccess'),
    error: t('mon.database.backfills.cancelError'),
  });

  const migrations = migrationsQuery.data;

  const migrationColumns = useMemo<ColumnDef<MigrationInfo>[]>(
    () => [
      {
        id: 'name',
        header: t('mon.database.migrations.colMigrationName'),
        accessorKey: 'name',
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-fg">{row.original.name}</span>
        ),
      },
      {
        id: 'status',
        header: t('mon.database.migrations.colStatus'),
        accessorKey: 'status',
        meta: { width: '125px' },
        cell: ({ row }) => (
          <Badge tone={row.original.status === 'applied' ? 'ok' : 'warn'} size="xs">
            <StatusDot tone={row.original.status === 'applied' ? 'ok' : 'warn'} size="xs" />
            <span>
              {t(
                row.original.status === 'applied'
                  ? 'mon.database.migrations.statusApplied'
                  : 'mon.database.migrations.statusPending',
              )}
            </span>
          </Badge>
        ),
      },
      {
        id: 'integrity',
        header: t('mon.database.migrations.colIntegrity'),
        accessorFn: (r) => r.integrity ?? '',
        meta: { width: '165px' },
        cell: ({ row }) => {
          const intg = row.original.integrity;
          if (!intg) return <span className="text-xs text-faint">{NO_VALUE}</span>;
          const tone = intg === 'tampered' ? 'crit' : intg === 'verified' ? 'ok' : 'unknown';
          const key =
            intg === 'tampered'
              ? 'mon.database.migrations.integrityTampered'
              : intg === 'verified'
                ? 'mon.database.migrations.integrityVerified'
                : 'mon.database.migrations.integrityNoChecksum';
          return (
            <Badge tone={tone} size="xs">
              {t(key)}
            </Badge>
          );
        },
      },
      {
        id: 'appliedAt',
        header: t('mon.database.migrations.colAppliedAt'),
        accessorFn: (r) => r.appliedAt ?? '',
        meta: { align: 'right', width: '140px' },
        cell: ({ row }) =>
          row.original.appliedAt ? (
            <RelativeTime value={row.original.appliedAt} className="text-xs text-fg-2" />
          ) : (
            <span className="text-xs text-faint">{NO_VALUE}</span>
          ),
      },
    ],
    [t],
  );

  const rolloutColumns = useMemo<ColumnDef<MigrationRolloutHistoryDto>[]>(
    () => [
      {
        id: 'rolloutCode',
        header: t('mon.database.migrations.colRolloutCode'),
        accessorKey: 'rolloutCode',
        meta: { mono: true, width: '170px' },
      },
      {
        id: 'release',
        header: t('mon.database.migrations.colRelease'),
        accessorKey: 'releaseVersion',
        meta: { mono: true, width: '120px' },
      },
      {
        id: 'status',
        header: t('mon.database.migrations.colStatus'),
        accessorKey: 'status',
        meta: { width: '120px' },
        cell: ({ row }) => {
          const st = row.original.status;
          const tone =
            st === 'SUCCEEDED'
              ? 'ok'
              : st === 'FAILED' || st === 'BLOCKED'
                ? 'crit'
                : 'warn';
          return (
            <Badge tone={tone} size="xs" className="font-mono">
              {st}
            </Badge>
          );
        },
      },
      {
        id: 'risk',
        header: t('mon.database.migrations.colRisk'),
        accessorKey: 'riskLevel',
        meta: { width: '100px' },
        cell: ({ row }) => {
          const rk = row.original.riskLevel;
          const tone =
            rk === 'CRITICAL' || rk === 'HIGH' ? 'crit' : rk === 'MEDIUM' ? 'warn' : 'ok';
          return (
            <Badge tone={tone} size="xs" className="font-mono">
              {rk}
            </Badge>
          );
        },
      },
      {
        id: 'duration',
        header: t('mon.database.migrations.colDuration'),
        accessorKey: 'durationMs',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => f.duration(row.original.durationMs),
      },
      {
        id: 'startedAt',
        header: t('mon.database.migrations.colAppliedAt'),
        accessorKey: 'startedAt',
        meta: { align: 'right', width: '130px' },
        cell: ({ row }) => <RelativeTime value={row.original.startedAt} className="text-xs text-fg-2" />,
      },
    ],
    [t, f],
  );

  const backfillJobColumns = useMemo<ColumnDef<BackfillJobDto>[]>(
    () => [
      {
        id: 'job',
        header: t('mon.database.backfills.colJob'),
        accessorKey: 'jobName',
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.jobName}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.jobCode}</div>
          </div>
        ),
      },
      {
        id: 'status',
        header: t('mon.database.backfills.colStatus'),
        accessorKey: 'status',
        meta: { width: '120px' },
        cell: ({ row }) => {
          const st = row.original.status;
          const tone =
            st === 'COMPLETED'
              ? 'ok'
              : st === 'FAILED'
                ? 'crit'
                : st === 'CANCELLED'
                  ? 'unknown'
                  : 'info';
          return (
            <Badge tone={tone} size="xs" className="font-mono">
              {st}
            </Badge>
          );
        },
      },
      {
        id: 'progress',
        header: t('mon.database.backfills.colProgress'),
        accessorKey: 'percent',
        meta: { width: '210px' },
        cell: ({ row }) => {
          const j = row.original;
          return (
            <div className="flex flex-col gap-1">
              <UsageBar percent={j.percent} tone={toneOf(j.status)} />
              <span className="font-mono text-2xs tabular-nums text-muted">
                {t('mon.database.backfills.rowsProgress', {
                  processed: f.compact(j.processedRows),
                  total: j.totalRows !== null ? f.compact(j.totalRows) : NO_VALUE,
                })}
              </span>
            </div>
          );
        },
      },
      {
        id: 'params',
        header: t('mon.database.backfills.colParams'),
        meta: { width: '140px', mono: true },
        cell: ({ row }) =>
          `${row.original.batchSize} / ${row.original.throttleMs}ms`,
      },
      {
        id: 'actions',
        header: t('mon.database.backfills.colActions'),
        meta: { align: 'right', width: '110px' },
        cell: ({ row }) => {
          const j = row.original;
          if (j.status !== 'PENDING' && j.status !== 'RUNNING') return null;
          return (
            <Button
              size="xs"
              variant="destructive-outline"
              disabled={cancelBackfillMut.isPending}
              onClick={() => cancelBackfillMut.mutate(j.id)}
            >
              <XCircle className="size-3.5" />
              <span>{t('mon.database.backfills.cancelBtn')}</span>
            </Button>
          );
        },
      },
    ],
    [t, f, cancelBackfillMut],
  );

  const openBackfillDialog = (def: BackfillDefinitionDto) => {
    setBackfillTarget(def);
    setBatchSize(String(def.defaultBatchSize));
    setThrottleMs(String(def.defaultThrottleMs));
    setBackfillDryRun(true);
  };

  const handleDeploySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmText !== 'MIGRATE') return;
    const lockMs = Number(lockTimeoutMs);
    deployMut.mutate({
      confirm: 'MIGRATE',
      dryRun,
      autoBackup,
      allowBreaking,
      releaseVersion: releaseVersion.trim() || undefined,
      approvalTicket: approvalTicket.trim() || undefined,
      approvedBy: approvedBy.trim() || undefined,
      lockTimeoutMs: Number.isFinite(lockMs) && lockMs >= 500 ? lockMs : undefined,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 1. 3-Step Safe Rollout Pipeline */}
      <Panel
        title={t('mon.database.migrations.stepperTitle')}
        icon={<Rocket className="size-4" />}
        hint={t('mon.database.migrations.stepperHint')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="xs"
              variant="secondary"
              disabled={preflightMut.isPending}
              onClick={() => preflightMut.mutate()}
            >
              <ShieldCheck className="size-3.5" />
              <span>{t('mon.database.migrations.stepPreflightBtn')}</span>
            </Button>
            <Button
              size="xs"
              variant="destructive-outline"
              onClick={() => setDeployOpen(true)}
            >
              <Rocket className="size-3.5" />
              <span>{t('mon.database.migrations.stepDeployBtn')}</span>
            </Button>
            <Button
              size="xs"
              variant="secondary"
              disabled={verifyMut.isPending}
              onClick={() => verifyMut.mutate()}
            >
              <CheckCircle2 className="size-3.5" />
              <span>{t('mon.database.migrations.stepVerifyBtn')}</span>
            </Button>
          </div>
        }
      >
        {migrations && !migrations.enabled && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-warn-border/70 border-l-[3px] border-l-warn bg-warn-bg/50 px-3.5 py-2.5 text-xs text-warn-fg">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{t('mon.database.migrations.migrationsDisabledWarning')}</span>
          </div>
        )}

        {/* Preflight Report */}
        {preflightResult && (
          <div className="mb-3 rounded-xl border border-border bg-panel-2 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge tone={preflightResult.report.passed ? 'ok' : 'crit'} size="xs">
                  {t(
                    preflightResult.report.passed
                      ? 'mon.database.migrations.preflightPassed'
                      : 'mon.database.migrations.preflightFailed',
                  )}
                </Badge>
                <Badge tone="unknown" size="xs" className="font-mono">
                  {t('mon.database.migrations.preflightRisk', {
                    risk: preflightResult.report.overallRiskLevel,
                  })}
                </Badge>
              </div>
              <Badge
                tone={preflightResult.backupReadiness.satisfied ? 'ok' : 'warn'}
                size="xs"
              >
                {preflightResult.backupReadiness.satisfied
                  ? t('mon.database.migrations.preflightBackupOk', {
                      code: preflightResult.backupReadiness.latestBackupCode ?? '',
                    })
                  : t('mon.database.migrations.preflightBackupMissing')}
              </Badge>
            </div>
            {preflightResult.report.findings.length > 0 && (
              <ul className="mt-2.5 flex flex-col gap-1.5">
                {preflightResult.report.findings.map((fd, i) => (
                  <li
                    key={`${fd.code}-${i}`}
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-panel px-2.5 py-1.5"
                  >
                    <Badge
                      tone={
                        fd.severity === 'error'
                          ? 'crit'
                          : fd.severity === 'warning'
                            ? 'warn'
                            : 'info'
                      }
                      size="xs"
                      className="font-mono"
                    >
                      {fd.code}
                    </Badge>
                    <span className="font-mono text-2xs text-muted">{fd.migrationName}</span>
                    <span className="text-fg-2">{fd.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Post-Verification Report */}
        {verifyResult && (
          <div className="mb-3 rounded-xl border border-border bg-panel-2 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-fg">
                {t('mon.database.migrations.verifyResultTitle')}
              </span>
              <Badge tone={verifyResult.passed ? 'ok' : 'crit'} size="xs">
                {t(
                  verifyResult.passed
                    ? 'mon.database.migrations.verifyPassed'
                    : 'mon.database.migrations.verifyFailed',
                )}
              </Badge>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {verifyResult.checks.map((ck, i) => (
                <div
                  key={`${ck.name}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-panel px-2.5 py-1.5"
                >
                  <span className="truncate font-medium text-fg">{ck.name}</span>
                  <Badge tone={ck.passed ? 'ok' : 'crit'} size="xs">
                    {ck.category}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Migrations List */}
        {migrationsQuery.isPending && !migrations ? (
          <PanelState status="loading" skeleton="rows" />
        ) : (
          <DataTable
            data={migrations?.items ?? []}
            columns={migrationColumns}
            getRowId={(r) => r.name}
            rowTone={(r) =>
              r.integrity === 'tampered'
                ? 'crit'
                : r.status === 'pending'
                  ? 'warn'
                  : undefined
            }
            maxHeight={340}
            emptyMessage={t('mon.database.migrations.listEmpty')}
          />
        )}
      </Panel>

      {/* 2. Rollout History */}
      <Panel
        title={t('mon.database.migrations.historyTitle')}
        icon={<History className="size-4" />}
      >
        {historyQuery.isPending && !historyQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : (
          <DataTable
            data={historyQuery.data ?? []}
            columns={rolloutColumns}
            getRowId={(r) => String(r.id)}
            emptyMessage={t('mon.database.migrations.historyEmpty')}
          />
        )}
      </Panel>

      {/* 3. Backfill Scripts & Jobs */}
      <Panel
        title={t('mon.database.backfills.title')}
        icon={<GitCommitHorizontal className="size-4" />}
        hint={t('mon.database.backfills.hint')}
      >
        <div className="flex flex-col gap-4">
          {/* Scripts */}
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
              {t('mon.database.backfills.scriptsTitle')}
            </h4>
            {!backfillsQuery.data?.definitions.length ? (
              <PanelState
                status="empty"
                compact
                message={t('mon.database.backfills.scriptsEmpty')}
              />
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {backfillsQuery.data.definitions.map((def) => (
                  <div
                    key={def.name}
                    className="flex items-start justify-between gap-3 rounded-xl border border-border bg-panel-2 p-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-mono font-semibold text-fg">{def.name}</div>
                      <p className="mt-0.5 text-fg-2">{def.description}</p>
                      <div className="mt-1.5 font-mono text-2xs text-muted">
                        {`${def.defaultBatchSize} rows · ${def.defaultThrottleMs}ms`}
                      </div>
                    </div>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => openBackfillDialog(def)}
                    >
                      <Play className="size-3.5" />
                      <span>{t('mon.database.backfills.runBtn')}</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Jobs Progress Table */}
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
              {t('mon.database.backfills.jobsTitle')}
            </h4>
            <DataTable
              data={backfillsQuery.data?.jobs ?? []}
              columns={backfillJobColumns}
              getRowId={(r) => String(r.id)}
              emptyMessage={t('mon.database.backfills.jobsEmpty')}
            />
          </div>
        </div>
      </Panel>

      {/* Safe Migration Deploy Dialog */}
      <Dialog open={deployOpen} onOpenChange={setDeployOpen}>
        <DialogContent>
          <form onSubmit={handleDeploySubmit}>
            <DialogHeader>
              <DialogTitle>{t('mon.database.migrations.deployDialogTitle')}</DialogTitle>
              <DialogDescription>{t('mon.database.migrations.deployDialogDesc')}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-panel-2 px-3 py-2 text-xs font-medium text-fg">
                <span>{t('mon.database.migrations.deployDryRunLabel')}</span>
                <Switch checked={dryRun} onCheckedChange={setDryRun} />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-panel-2 px-3 py-2 text-xs font-medium text-fg">
                <span>{t('mon.database.migrations.deployAutoBackupLabel')}</span>
                <Switch checked={autoBackup} onCheckedChange={setAutoBackup} />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-panel-2 px-3 py-2 text-xs font-medium text-fg">
                <span>{t('mon.database.migrations.deployAllowBreakingLabel')}</span>
                <Switch checked={allowBreaking} onCheckedChange={setAllowBreaking} />
              </label>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-fg-2" htmlFor="db-deploy-release">
                    {t('mon.database.migrations.deployReleaseLabel')}
                  </label>
                  <Input
                    id="db-deploy-release"
                    value={releaseVersion}
                    onChange={(e) => setReleaseVersion(e.target.value)}
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-fg-2" htmlFor="db-deploy-lock">
                    {t('mon.database.migrations.deployLockTimeoutLabel')}
                  </label>
                  <Input
                    id="db-deploy-lock"
                    type="number"
                    min={500}
                    max={300000}
                    value={lockTimeoutMs}
                    onChange={(e) => setLockTimeoutMs(e.target.value)}
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-fg-2" htmlFor="db-deploy-ticket">
                    {t('mon.database.migrations.deployTicketLabel')}
                  </label>
                  <Input
                    id="db-deploy-ticket"
                    value={approvalTicket}
                    onChange={(e) => setApprovalTicket(e.target.value)}
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-fg-2" htmlFor="db-deploy-approver">
                    {t('mon.database.migrations.deployApproverLabel')}
                  </label>
                  <Input
                    id="db-deploy-approver"
                    value={approvedBy}
                    onChange={(e) => setApprovedBy(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1 pt-1">
                <label className="text-xs font-semibold text-crit-fg" htmlFor="db-deploy-confirm">
                  {t('mon.database.migrations.deployConfirmLabel')}
                </label>
                <Input
                  id="db-deploy-confirm"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setDeployOpen(false)}
              >
                {t('mon.database.common.cancel')}
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="destructive"
                disabled={confirmText !== 'MIGRATE' || deployMut.isPending}
              >
                {t('mon.database.migrations.deploySubmitBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Run Backfill Dialog */}
      <Dialog
        open={Boolean(backfillTarget)}
        onOpenChange={(o) => {
          if (!o) setBackfillTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('mon.database.backfills.runDialogTitle', {
                name: backfillTarget?.name ?? '',
              })}
            </DialogTitle>
            <DialogDescription>{t('mon.database.backfills.runDialogDesc')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-fg-2" htmlFor="db-bf-batch">
                  {t('mon.database.backfills.batchSizeLabel')}
                </label>
                <Input
                  id="db-bf-batch"
                  type="number"
                  min={1}
                  max={10000}
                  value={batchSize}
                  onChange={(e) => setBatchSize(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-fg-2" htmlFor="db-bf-throttle">
                  {t('mon.database.backfills.throttleLabel')}
                </label>
                <Input
                  id="db-bf-throttle"
                  type="number"
                  min={0}
                  max={60000}
                  value={throttleMs}
                  onChange={(e) => setThrottleMs(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-panel-2 px-3 py-2 text-xs font-medium text-fg">
              <span>{t('mon.database.backfills.dryRunLabel')}</span>
              <Switch checked={backfillDryRun} onCheckedChange={setBackfillDryRun} />
            </label>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setBackfillTarget(null)}
            >
              {t('mon.database.common.cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={runBackfillMut.isPending}
              onClick={() => {
                if (!backfillTarget) return;
                runBackfillMut.mutate({
                  jobName: backfillTarget.name,
                  batchSize: Number(batchSize) || undefined,
                  throttleMs: Number(throttleMs) >= 0 ? Number(throttleMs) : undefined,
                  dryRun: backfillDryRun,
                });
              }}
            >
              {t('mon.database.backfills.runConfirmBtn')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
