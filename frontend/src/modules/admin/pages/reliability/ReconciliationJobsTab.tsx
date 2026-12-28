import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseZap,
  Play,
  Plus,
  RefreshCw,
  Scale,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDate, formatDateTime, formatNumber } from '@core/lib/format';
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
  Switch,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminReliabilityApi,
  type ReconciliationAdapterMetadata,
  type ReconciliationJobItem,
} from '../../services/admin-reliability.api';
import { ReliabilityEmptyCard } from './ReliabilityEmptyCard';
import {
  getRunStatusLabel,
  getTriggerModeLabel,
  runStatusTone,
} from './reliability-helpers';

const CreateReconciliationJobDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adapters: readonly ReconciliationAdapterMetadata[];
  onCreated: () => void;
}> = ({ open, onOpenChange, adapters, onCreated }) => {
  const { t } = useLocale();
  const [name, setName] = useState('');
  const [jobCode, setJobCode] = useState('');
  const [adapterCode, setAdapterCode] = useState('');
  const [scheduleCron, setScheduleCron] = useState('');
  const [description, setDescription] = useState('');
  const [isEnabled, setIsEnabled] = useState(true);

  useEffect(() => {
    if (!open) return;
    setName('');
    setJobCode('');
    setAdapterCode(adapters[0]?.code ?? '');
    setScheduleCron('');
    setDescription('');
    setIsEnabled(true);
  }, [open, adapters]);

  const { mutate: runCreate, isPending } = useAppMutation({
    mutationFn: () =>
      adminReliabilityApi.createReconciliationJob({
        name: name.trim(),
        ...(jobCode.trim() ? { jobCode: jobCode.trim() } : {}),
        adapterCode,
        ...(scheduleCron.trim() ? { scheduleCron: scheduleCron.trim() } : {}),
        description: description.trim() || null,
        isEnabled,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.reliability.reconciliation.toasts.jobCreated'));
      onCreated();
      onOpenChange(false);
    },
  });

  const canSubmit = !isPending && name.trim().length >= 2 && Boolean(adapterCode);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('admin.reliability.reconciliation.createJobDialog.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.reliability.reconciliation.createJobDialog.name')}
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('admin.reliability.reconciliation.createJobDialog.namePlaceholder')}
              className="h-9 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.reliability.reconciliation.createJobDialog.adapterCode')}
              </label>
              <Select value={adapterCode} onValueChange={setAdapterCode}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {adapters.map((ad) => (
                    <SelectItem key={ad.code} value={ad.code}>
                      {ad.name} ({ad.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.reliability.reconciliation.createJobDialog.jobCode')}
              </label>
              <Input
                value={jobCode}
                onChange={(e) => setJobCode(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.reliability.reconciliation.createJobDialog.scheduleCron')}
            </label>
            <Input
              value={scheduleCron}
              onChange={(e) => setScheduleCron(e.target.value)}
              placeholder={t('admin.reliability.reconciliation.createJobDialog.schedulePlaceholder')}
              className="h-9 font-mono text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.reliability.reconciliation.createJobDialog.description')}
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
            <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
            <span>{t('admin.reliability.reconciliation.createJobDialog.isEnabled')}</span>
          </label>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.reliability.common.cancel')}
          </Button>
          <Button size="sm" disabled={!canSubmit} onClick={() => runCreate()}>
            {t('admin.reliability.common.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const TriggerReconciliationRunDialog: React.FC<{
  job: ReconciliationJobItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTriggered: () => void;
}> = ({ job, open, onOpenChange, onTriggered }) => {
  const { t } = useLocale();
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) return;
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    setPeriodStart(weekAgo.toISOString().slice(0, 10));
    setPeriodEnd(now.toISOString().slice(0, 10));
    setReason('');
  }, [open]);

  const { mutate: runTrigger, isPending } = useAppMutation({
    mutationFn: () => {
      if (!job) throw new Error('NO_JOB');
      return adminReliabilityApi.triggerReconciliationRun(job.id, {
        periodStart: `${periodStart}T00:00:00.000Z`,
        periodEnd: `${periodEnd}T23:59:59.999Z`,
        ...(reason.trim().length >= 3 ? { reason: reason.trim() } : {}),
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.reliability.reconciliation.toasts.runTriggered'));
      onTriggered();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('admin.reliability.reconciliation.triggerDialog.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div className="rounded-lg bg-surface-subtle px-3 py-2 text-xs">
            <div className="font-medium text-fg">{job?.name}</div>
            <div className="font-mono text-[11px] text-muted">
              {job?.jobCode} · {job?.adapterCode}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.reliability.reconciliation.triggerDialog.periodStart')}
              </label>
              <Input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.reliability.reconciliation.triggerDialog.periodEnd')}
              </label>
              <Input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.reliability.reconciliation.triggerDialog.reason')}
            </label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.reliability.common.cancel')}
          </Button>
          <Button
            size="sm"
            disabled={isPending || !periodStart || !periodEnd}
            onClick={() => runTrigger()}
          >
            {t('admin.reliability.reconciliation.triggerDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export const ReconciliationJobsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManageJob = isSuperAdmin || hasPermission('reconciliation.job.manage');
  const canExecuteRun =
    isSuperAdmin || hasPermission('reconciliation.run.execute') || canManageJob;

  const [createJobOpen, setCreateJobOpen] = useState(false);
  const [runJobTarget, setRunJobTarget] = useState<ReconciliationJobItem | null>(null);

  const { data: catalog } = useLiveQuery(['admin', 'reliability', 'reconcile-catalog'], () =>
    adminReliabilityApi.getReconciliationCatalog(),
  );

  const {
    data: jobsData,
    isFetching: fetchingJobs,
    refetch: refetchJobs,
  } = useLiveQuery(['admin', 'reliability', 'reconcile-jobs'], () =>
    adminReliabilityApi.listReconciliationJobs({ limit: 100 }),
  );

  const {
    data: runsData,
    isFetching: fetchingRuns,
    refetch: refetchRuns,
  } = useLiveQuery(['admin', 'reliability', 'reconcile-runs'], () =>
    adminReliabilityApi.listReconciliationRuns({ limit: 100 }),
  );

  const jobs = useMemo(() => jobsData ?? [], [jobsData]);
  const runs = useMemo(() => runsData ?? [], [runsData]);
  const adapters = useMemo(() => catalog?.adapters ?? [], [catalog]);

  const reloadAll = () => {
    void refetchJobs();
    void refetchRuns();
  };

  const totalMatched = useMemo(
    () => runs.reduce((acc, r) => acc + r.matchedCount, 0),
    [runs],
  );
  const totalDisc = useMemo(
    () => runs.reduce((acc, r) => acc + r.discrepancyCount, 0),
    [runs],
  );

  const kpiCards = [
    {
      label: t('admin.reliability.reconciliation.kpi.activeJobs'),
      value: jobs.filter((j) => j.isEnabled).length,
      icon: DatabaseZap,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.reliability.reconciliation.kpi.runs'),
      value: runs.length,
      icon: Scale,
      toneClass: 'text-info',
    },
    {
      label: t('admin.reliability.reconciliation.kpi.matched'),
      value: totalMatched,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.reliability.reconciliation.kpi.discrepancies'),
      value: totalDisc,
      icon: AlertTriangle,
      toneClass: 'text-warn',
    },
  ];

  const isFetching = fetchingJobs || fetchingRuns;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-border bg-surface p-3.5 shadow-xs"
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{card.label}</span>
                <Icon className={`size-4 ${card.toneClass}`} />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">
                {formatNumber(card.value, locale)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Jobs Section */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <DatabaseZap className="size-4 text-primary" />
            <span>{t('admin.reliability.reconciliation.jobsTitle')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={reloadAll}
              disabled={isFetching}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>{t('admin.reliability.common.refresh')}</span>
            </Button>
            {canManageJob && (
              <Button size="sm" onClick={() => setCreateJobOpen(true)} className="h-8 gap-1.5 text-xs">
                <Plus className="size-3.5" />
                <span>{t('admin.reliability.reconciliation.addJobButton')}</span>
              </Button>
            )}
          </div>
        </div>

        {jobs.length === 0 ? (
          <ReliabilityEmptyCard
            bordered
            icon={<DatabaseZap className="size-5 text-muted" />}
            title={t('admin.reliability.reconciliation.jobsEmptyTitle')}
            description={t('admin.reliability.reconciliation.jobsEmptyDesc')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-fg">{job.name}</div>
                      <div className="truncate font-mono text-[11px] text-muted">
                        {job.jobCode} · {job.adapterCode}
                      </div>
                    </div>
                    <Badge tone={job.isEnabled ? 'ok' : 'unknown'} variant="soft">
                      {job.isEnabled
                        ? t('admin.reliability.common.yes')
                        : t('admin.reliability.common.no')}
                    </Badge>
                  </div>
                  <div className="mt-2 font-mono text-[11px] text-muted">
                    {job.scheduleCron
                      ? t('admin.reliability.reconciliation.jobCard.schedule', {
                          cron: job.scheduleCron,
                        })
                      : t('admin.reliability.reconciliation.jobCard.manualOnly')}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-[11px]">
                  <span className="truncate font-mono text-muted">
                    {job.lastRunAt
                      ? formatDateTime(job.lastRunAt, locale)
                      : t('admin.reliability.common.none')}
                  </span>
                  {canExecuteRun && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setRunJobTarget(job)}
                      className="h-7 gap-1 px-2.5 text-xs"
                    >
                      <Play className="size-3" />
                      <span>{t('admin.reliability.reconciliation.runJobButton')}</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Runs History */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <Scale className="size-4 text-primary" />
          <span>{t('admin.reliability.reconciliation.runsTitle')}</span>
        </div>

        {runs.length === 0 ? (
          <ReliabilityEmptyCard
            bordered
            icon={<Scale className="size-5 text-muted" />}
            title={t('admin.reliability.reconciliation.runsEmptyTitle')}
            description={t('admin.reliability.reconciliation.runsEmptyDesc')}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
            <Table className="w-full table-fixed border-collapse text-left text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                  <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.reconciliation.runsTable.runCode')}
                  </TableHead>
                  <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.reconciliation.runsTable.adapterMode')}
                  </TableHead>
                  <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.reconciliation.runsTable.counts')}
                  </TableHead>
                  <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.reconciliation.runsTable.status')}
                  </TableHead>
                  <TableHead className="w-44 px-4 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.reconciliation.runsTable.startedAt')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {runs.map((run) => (
                  <TableRow key={run.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-4 py-2.5 font-mono">
                      <div className="truncate font-medium text-fg">{run.runCode}</div>
                      <div className="truncate text-[11px] text-muted">{run.jobCode}</div>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <div className="truncate font-mono text-fg">{run.adapterCode}</div>
                      <div className="text-[11px] text-muted">
                        {getTriggerModeLabel(t, run.triggerMode)}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-[11px]">
                      <div className="text-ok">
                        {t('admin.reliability.reconciliation.matchedCount', {
                          count: run.matchedCount,
                        })}
                      </div>
                      <div className={run.discrepancyCount > 0 ? 'text-warn' : 'text-muted'}>
                        {t('admin.reliability.reconciliation.mismatchCount', {
                          count: run.discrepancyCount,
                        })}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone={runStatusTone(run.statusName)} variant="soft">
                        {getRunStatusLabel(t, run.statusName)}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-[11px] text-muted">
                      <div>{formatDateTime(run.startedAt, locale)}</div>
                      <div>
                        {formatDate(run.periodStart, locale)} → {formatDate(run.periodEnd, locale)}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <CreateReconciliationJobDialog
        open={createJobOpen}
        onOpenChange={setCreateJobOpen}
        adapters={adapters}
        onCreated={reloadAll}
      />

      <TriggerReconciliationRunDialog
        job={runJobTarget}
        open={Boolean(runJobTarget)}
        onOpenChange={(open) => {
          if (!open) setRunJobTarget(null);
        }}
        onTriggered={reloadAll}
      />
    </div>
  );
};
