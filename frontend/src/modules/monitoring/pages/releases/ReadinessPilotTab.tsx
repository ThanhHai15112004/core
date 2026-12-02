import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, XCircle } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useAppMutation, useLiveQuery } from '@core/data';
import { cn } from '@core/lib/cn';
import type { Tone } from '@core/theme';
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
} from '@core/ui/primitives';
import { DataTable, DetailSection, DetailSheet, Panel, PanelState, type ColumnDef } from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type {
  CreatePilotFeedbackInput,
  PilotFeedbackCategory,
  PilotFeedbackItemDto,
  PilotFeedbackSeverity,
  PilotFeedbackStatus,
  ReleaseReadinessDto,
} from '../../types/system-ops.types';

const SEVERITIES: readonly PilotFeedbackSeverity[] = ['blocker', 'major', 'minor', 'enhancement'];
const CATEGORIES: readonly PilotFeedbackCategory[] = ['bug', 'rbac', 'integration', 'performance', 'ux', 'ops', 'docs'];
const STATUSES: readonly PilotFeedbackStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'WONT_FIX'];

const SEV_TONE: Record<PilotFeedbackSeverity, Tone> = {
  blocker: 'crit',
  major: 'warn',
  minor: 'info',
  enhancement: 'unknown',
};

const STATUS_TONE: Record<PilotFeedbackStatus, Tone> = {
  OPEN: 'warn',
  IN_PROGRESS: 'info',
  RESOLVED: 'ok',
  WONT_FIX: 'unknown',
};

export const ReadinessPilotTab: React.FC<{
  readiness: ReleaseReadinessDto | undefined;
  readinessLoading: boolean;
}> = ({ readiness, readinessLoading }) => {
  const { t } = useLocale();
  const [sevFilter, setSevFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [activeFeedback, setActiveFeedback] = useState<PilotFeedbackItemDto | null>(null);

  // Create form state
  const [projectCode, setProjectCode] = useState('core-backend');
  const [moduleName, setModuleName] = useState('');
  const [severity, setSeverity] = useState<PilotFeedbackSeverity>('minor');
  const [category, setCategory] = useState<PilotFeedbackCategory>('ux');
  const [reporter, setReporter] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Update form state
  const [nextStatus, setNextStatus] = useState<PilotFeedbackStatus>('IN_PROGRESS');
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolvedBy, setResolvedBy] = useState('');

  const labelWithFallback = useMemo(
    () => (prefix: string, code: string) => {
      const key = `${prefix}.${code}`;
      const translated = t(key);
      return translated === key ? code : translated;
    },
    [t],
  );

  const feedbackQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.pilotFeedback(
      sevFilter === 'all' ? undefined : sevFilter,
      statusFilter === 'all' ? undefined : statusFilter,
    ),
    () =>
      systemOpsApi.getPilotFeedback({
        ...(sevFilter !== 'all' ? { severity: sevFilter } : {}),
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      }),
    { tier: 'slow' },
  );

  const createMut = useAppMutation({
    mutationFn: (payload: CreatePilotFeedbackInput) => systemOpsApi.createPilotFeedback(payload),
    invalidate: [SYSTEM_OPS_KEYS.pilotFeedback(), SYSTEM_OPS_KEYS.readiness],
    success: t('mon.releases.readiness.createSuccess'),
    onSuccess: () => {
      setTitle('');
      setDescription('');
      setModuleName('');
      setCreateOpen(false);
    },
  });

  const updateMut = useAppMutation({
    mutationFn: ({ id, status, note, actor }: { id: string | number; status: PilotFeedbackStatus; note: string; actor: string }) =>
      systemOpsApi.updatePilotFeedback(id, {
        status,
        resolutionNote: note.trim() || null,
        resolvedBy: actor.trim() || null,
      }),
    invalidate: [SYSTEM_OPS_KEYS.pilotFeedback(), SYSTEM_OPS_KEYS.readiness],
    success: t('mon.releases.readiness.updateSuccess'),
    onSuccess: () => setActiveFeedback(null),
  });

  const openUpdateDrawer = (item: PilotFeedbackItemDto) => {
    setActiveFeedback(item);
    setNextStatus(item.status);
    setResolutionNote(item.resolutionNote ?? '');
    setResolvedBy(item.resolvedBy ?? '');
  };

  const columns: ColumnDef<PilotFeedbackItemDto>[] = useMemo(
    () => [
      {
        accessorKey: 'feedbackCode',
        header: t('mon.releases.readiness.colCode'),
        meta: { mono: true, width: '130px' },
      },
      {
        accessorKey: 'title',
        header: t('mon.releases.readiness.colFeedbackTitle'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-fg">{row.original.title}</div>
            <div className="truncate font-mono text-2xs text-faint">
              {row.original.moduleName ? `${row.original.projectCode} · ${row.original.moduleName}` : row.original.projectCode}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'severity',
        header: t('mon.releases.readiness.colSeverity'),
        meta: { width: '130px' },
        cell: ({ row }) => (
          <Badge tone={SEV_TONE[row.original.severity]} size="xs">
            {labelWithFallback('mon.releases.readiness.severities', row.original.severity)}
          </Badge>
        ),
      },
      {
        accessorKey: 'category',
        header: t('mon.releases.readiness.colCategory'),
        meta: { width: '130px' },
        cell: ({ row }) => labelWithFallback('mon.releases.readiness.categories', row.original.category),
      },
      {
        accessorKey: 'reporter',
        header: t('mon.releases.readiness.colReporter'),
        meta: { truncate: true, width: '120px' },
      },
      {
        accessorKey: 'status',
        header: t('mon.releases.readiness.colFeedbackStatus'),
        meta: { align: 'right', width: '120px' },
        cell: ({ row }) => (
          <Badge tone={STATUS_TONE[row.original.status]} size="xs">
            {labelWithFallback('mon.releases.readiness.statuses', row.original.status)}
          </Badge>
        ),
      },
    ],
    [t, labelWithFallback],
  );

  if (readinessLoading && !readiness) {
    return <PanelState status="loading" skeleton="rows" />;
  }

  const summary = readiness?.summary;
  const totalScope =
    (summary?.stableIncludedCount ?? 0) +
    (summary?.optionalEnterpriseCount ?? 0) +
    (summary?.sampleProjectModulesCount ?? 0) +
    (summary?.excludedCount ?? 0);

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Readiness Status + 7 Gates */}
      {readiness && (
        <Panel
          title={t('mon.releases.readiness.gatesTitle')}
          actions={
            <div className="flex items-center gap-2">
              <span className="font-mono text-2xs text-muted">
                {t('mon.releases.readiness.freezeDate', { date: readiness.freezeDate })}
              </span>
              <Badge tone={readiness.readyForStable ? 'ok' : 'warn'} size="xs">
                {readiness.readyForStable
                  ? t('mon.releases.readiness.bannerReady')
                  : t('mon.releases.readiness.bannerNotReady', { count: readiness.blockingFailures.length })}
              </Badge>
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {readiness.gates.map((gate) => (
              <div
                key={gate.id}
                className={cn(
                  'flex items-start justify-between gap-2.5 rounded-md border p-3 text-xs',
                  gate.passed
                    ? 'border-border bg-bg'
                    : gate.blocking
                      ? 'border-crit-border bg-crit-bg'
                      : 'border-warn-border bg-warn-bg',
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  {gate.passed ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok-fg" />
                  ) : (
                    <XCircle className={cn('mt-0.5 size-4 shrink-0', gate.blocking ? 'text-crit-fg' : 'text-warn-fg')} />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-fg">{gate.name}</div>
                    <p className="mt-0.5 line-clamp-2 text-muted" title={gate.detail}>
                      {gate.detail}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={gate.passed ? 'ok' : gate.blocking ? 'crit' : 'warn'} size="xs" className="font-mono">
                    {t(gate.passed ? 'mon.releases.readiness.gatePass' : 'mon.releases.readiness.gateFail')}
                  </Badge>
                  <span className="font-mono text-2xs text-faint">
                    {t(gate.blocking ? 'mon.releases.readiness.gateBlocking' : 'mon.releases.readiness.gateAdvisory')}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Scope Distribution Bar */}
          {summary && totalScope > 0 && (
            <div className="mt-4 border-t border-border pt-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-muted">{t('mon.releases.readiness.scopeTitle')}</span>
                <div className="flex flex-wrap items-center gap-3 font-mono text-2xs">
                  <span className="text-ok-fg">{`${t('mon.releases.readiness.scopeStable')}: ${summary.stableIncludedCount}`}</span>
                  <span className="text-info-fg">{`${t('mon.releases.readiness.scopeOptional')}: ${summary.optionalEnterpriseCount}`}</span>
                  <span className="text-warn-fg">{`${t('mon.releases.readiness.scopeProject')}: ${summary.sampleProjectModulesCount}`}</span>
                  <span className="text-muted">{`${t('mon.releases.readiness.scopeExcluded')}: ${summary.excludedCount}`}</span>
                </div>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-panel-3">
                <div className="bg-ok" style={{ width: `${(summary.stableIncludedCount / totalScope) * 100}%` }} />
                <div className="bg-info" style={{ width: `${(summary.optionalEnterpriseCount / totalScope) * 100}%` }} />
                <div className="bg-warn" style={{ width: `${(summary.sampleProjectModulesCount / totalScope) * 100}%` }} />
                <div className="bg-unknown" style={{ width: `${(summary.excludedCount / totalScope) * 100}%` }} />
              </div>
            </div>
          )}
        </Panel>
      )}

      {/* 2. Pilot Feedback */}
      <Panel
        flush
        title={t('mon.releases.readiness.feedbackTitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={sevFilter} onValueChange={setSevFilter}>
              <SelectTrigger className="h-7 w-32 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('mon.releases.readiness.feedbackSeverityAll')}</SelectItem>
                {SEVERITIES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {labelWithFallback('mon.releases.readiness.severities', s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-7 w-32 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('mon.releases.readiness.feedbackStatusAll')}</SelectItem>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {labelWithFallback('mon.releases.readiness.statuses', s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="xs" variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus />
              <span>{t('mon.releases.readiness.feedbackAddBtn')}</span>
            </Button>
          </div>
        }
      >
        <DataTable
          data={feedbackQuery.data?.items ?? []}
          columns={columns}
          getRowId={(r) => String(r.id)}
          onRowClick={openUpdateDrawer}
          activeRowId={activeFeedback ? String(activeFeedback.id) : null}
          emptyMessage={t('mon.releases.readiness.feedbackEmpty')}
        />
      </Panel>

      {/* Create Feedback Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim().length < 3 || !reporter.trim() || !projectCode.trim()) return;
              createMut.mutate({
                projectCode: projectCode.trim(),
                moduleName: moduleName.trim() || null,
                severity,
                category,
                reporter: reporter.trim(),
                title: title.trim(),
                description: description.trim() || null,
              });
            }}
          >
            <DialogHeader>
              <DialogTitle>{t('mon.releases.readiness.createTitle')}</DialogTitle>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                  {t('mon.releases.readiness.createProjectCode')}
                  <Input value={projectCode} onChange={(e) => setProjectCode(e.target.value)} className="font-mono" required />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                  {t('mon.releases.readiness.createModule')}
                  <Input value={moduleName} onChange={(e) => setModuleName(e.target.value)} className="font-mono" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                  {t('mon.releases.readiness.createSeverity')}
                  <Select value={severity} onValueChange={(v) => setSeverity(v as PilotFeedbackSeverity)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SEVERITIES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {labelWithFallback('mon.releases.readiness.severities', s)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                  {t('mon.releases.readiness.createCategory')}
                  <Select value={category} onValueChange={(v) => setCategory(v as PilotFeedbackCategory)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {labelWithFallback('mon.releases.readiness.categories', c)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              </div>
              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                {t('mon.releases.readiness.createReporter')}
                <Input value={reporter} onChange={(e) => setReporter(e.target.value)} required />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                {t('mon.releases.readiness.createTitleLabel')}
                <Input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                {t('mon.releases.readiness.createDesc')}
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-sm text-fg focus-visible:border-focus focus-visible:outline-none"
                />
              </label>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                {t('ui.action.cancel')}
              </Button>
              <Button type="submit" variant="primary" disabled={createMut.isPending}>
                {t('mon.releases.readiness.createSubmit')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Update Feedback Drawer */}
      <DetailSheet
        open={Boolean(activeFeedback)}
        onOpenChange={(open) => {
          if (!open) setActiveFeedback(null);
        }}
        title={activeFeedback?.title ?? ''}
        subtitle={activeFeedback?.feedbackCode}
        status={
          activeFeedback
            ? {
                tone: STATUS_TONE[activeFeedback.status],
                label: labelWithFallback('mon.releases.readiness.statuses', activeFeedback.status),
              }
            : undefined
        }
        width="md"
      >
        {activeFeedback && (
          <div className="flex flex-col gap-4">
            {activeFeedback.description && (
              <p className="rounded-md border border-border bg-bg p-3 text-xs leading-relaxed text-fg-2">
                {activeFeedback.description}
              </p>
            )}
            <DetailSection title={t('mon.releases.readiness.updateTitle')}>
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  updateMut.mutate({
                    id: activeFeedback.id,
                    status: nextStatus,
                    note: resolutionNote,
                    actor: resolvedBy,
                  });
                }}
              >
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                  {t('mon.releases.readiness.updateStatus')}
                  <Select value={nextStatus} onValueChange={(v) => setNextStatus(v as PilotFeedbackStatus)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {labelWithFallback('mon.releases.readiness.statuses', s)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                  {t('mon.releases.readiness.updateResolvedBy')}
                  <Input value={resolvedBy} onChange={(e) => setResolvedBy(e.target.value)} />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                  {t('mon.releases.readiness.updateNote')}
                  <textarea
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-sm text-fg focus-visible:border-focus focus-visible:outline-none"
                  />
                </label>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="sm" disabled={updateMut.isPending}>
                    {t('mon.releases.readiness.updateSubmit')}
                  </Button>
                </div>
              </form>
            </DetailSection>
          </div>
        )}
      </DetailSheet>
    </div>
  );
};
