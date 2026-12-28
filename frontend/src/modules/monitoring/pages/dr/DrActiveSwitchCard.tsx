import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitCompare,
  Lock,
  MessageSquarePlus,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useTicker } from '@core/hooks/useTicker';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@core/ui/primitives';
import { ConfirmDialog, Panel, RelativeTime, UsageBar } from '@core/ui/blocks';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import type {
  DrChecklistStepStatus,
  DrSwitchExecutionView,
} from '../../types/dr-ops.types';
import {
  drChecklistStepTone,
  evaluateChecklistProgress,
  formatSecondsCompact,
} from './dr-format';

interface DrActiveSwitchCardProps {
  activeSwitch: DrSwitchExecutionView;
  liveSwitchEnabled: boolean;
  onRunReconciliation: (switchId: number) => void;
}

export const DrActiveSwitchCard: React.FC<DrActiveSwitchCardProps> = ({
  activeSwitch,
  liveSwitchEnabled,
  onRunReconciliation,
}) => {
  const { t } = useLocale();
  const nowMs = useTicker(1000);

  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [selectedReconcileId, setSelectedReconcileId] = useState<string>(
    activeSwitch.reconciliationReportId
      ? String(activeSwitch.reconciliationReportId)
      : 'NONE',
  );
  const [completeConfirmOpen, setCompleteConfirmOpen] = useState(false);
  const [abortDialogOpen, setAbortDialogOpen] = useState(false);
  const [abortReason, setAbortReason] = useState('');
  const [abortError, setAbortError] = useState<string | null>(null);

  const detailQuery = useLiveQuery(
    DR_OPS_KEYS.switchDetail(activeSwitch.id),
    () => drOpsApi.getSwitch(activeSwitch.id),
  );

  const reconciliationsQuery = useLiveQuery(
    DR_OPS_KEYS.reconciliations({ page: 1, limit: 15 }),
    () => drOpsApi.listReconciliations({ page: 1, limit: 15 }),
  );

  const currentSwitch = detailQuery.data ?? activeSwitch;
  const progress = evaluateChecklistProgress(currentSwitch.checklist);
  const isLive = currentSwitch.mode === 'LIVE';

  const elapsedSeconds = Math.max(
    0,
    Math.round((nowMs - Date.parse(currentSwitch.startedAt)) / 1000),
  );
  const rtoExceeded = elapsedSeconds > currentSwitch.rtoTargetSeconds;

  const stepMut = useAppMutation({
    mutationFn: (payload: {
      stepKey: string;
      status: DrChecklistStepStatus;
      note?: string | null;
    }) =>
      drOpsApi.updateChecklistStep(currentSwitch.id, payload.stepKey, {
        status: payload.status,
        note: payload.note,
      }),
    invalidate: [DR_OPS_KEYS.all],
    success: false,
    error: t('mon.dr.switchTab.stepUpdateError'),
    onSuccess: () => {
      setEditingNoteKey(null);
      setNoteDraft('');
    },
  });

  const completeMut = useAppMutation({
    mutationFn: () =>
      drOpsApi.completeSwitch(currentSwitch.id, {
        confirm: isLive ? currentSwitch.direction : undefined,
        reconciliationReportId:
          selectedReconcileId !== 'NONE' ? Number(selectedReconcileId) : null,
      }),
    invalidate: [DR_OPS_KEYS.all],
    success: (res) => t('mon.dr.switchTab.completeSuccess', { code: res.switchCode }),
    error: t('mon.dr.switchTab.completeError'),
    onSuccess: () => setCompleteConfirmOpen(false),
  });

  const abortMut = useAppMutation({
    mutationFn: (reason: string) => drOpsApi.abortSwitch(currentSwitch.id, { reason }),
    invalidate: [DR_OPS_KEYS.all],
    success: (res) => t('mon.dr.switchTab.abortSuccess', { code: res.switchCode }),
    error: t('mon.dr.switchTab.abortError'),
    onSuccess: () => {
      setAbortDialogOpen(false);
      setAbortReason('');
      setAbortError(null);
    },
  });

  const completeBlocked = !progress.ready || (isLive && !liveSwitchEnabled);
  const reconciliations = reconciliationsQuery.data?.data ?? [];

  const handleAbortSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = abortReason.trim();
    if (trimmed.length < 5) {
      setAbortError(t('mon.dr.initiateSwitchDialog.validation.reasonTooShort'));
      return;
    }
    setAbortError(null);
    abortMut.mutate(trimmed);
  };

  return (
    <Panel
      className={cn(
        'border-2',
        isLive ? 'border-crit-border' : 'border-warn-border',
      )}
      title={t('mon.dr.switchTab.activeCardTitle', { code: currentSwitch.switchCode })}
      icon={
        isLive ? (
          <AlertOctagon className="size-4 text-crit-fg" />
        ) : (
          <ShieldAlert className="size-4 text-warn-fg" />
        )
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={isLive ? 'crit' : 'info'} size="xs">
            {t(`mon.dr.switchMode.${currentSwitch.mode}`)}
          </Badge>
          <Badge tone={rtoExceeded ? 'crit' : 'warn'} size="xs">
            <Clock className="size-3" />
            <span className="font-mono tabular-nums">
              {t('mon.dr.switchTab.elapsedVsRto', {
                elapsed: formatSecondsCompact(elapsedSeconds),
                target: formatSecondsCompact(currentSwitch.rtoTargetSeconds),
              })}
            </span>
          </Badge>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Reason & Progress */}
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-panel-2/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-fg">
              {t(`mon.dr.switchDirection.${currentSwitch.direction}`)}
            </span>
            <span className="text-muted">{currentSwitch.reason}</span>
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-fg-2">
              {t('mon.dr.switchTab.checklistProgress', {
                done: progress.requiredCompleted,
                total: progress.requiredTotal,
              })}
            </span>
            <span className="text-2xs text-muted">{t('mon.dr.switchTab.checklistHint')}</span>
          </div>
          <UsageBar
            percent={progress.percent}
            tone={progress.ready ? 'ok' : 'warn'}
          />
        </div>

        {/* Checklist Stepper */}
        <div className="flex flex-col gap-2">
          {currentSwitch.checklist.map((step) => {
            const isCompleted = step.status === 'COMPLETED';
            const isEditingNote = editingNoteKey === step.stepKey;
            const stepTone = drChecklistStepTone(step.status);

            return (
              <div
                key={step.stepKey}
                className={cn(
                  'rounded-xl border border-l-[3px] p-3 transition-colors',
                  isCompleted
                    ? 'border-border border-l-ok bg-ok-bg/20'
                    : step.status === 'FAILED'
                      ? 'border-crit-border border-l-crit bg-crit-bg/25'
                      : 'border-border border-l-warn bg-panel-2/60',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-panel-3 font-mono text-2xs font-semibold text-fg tabular-nums">
                        {step.order}
                      </span>
                      <span className="text-sm font-semibold text-fg">{step.title}</span>
                      <Badge tone="unknown" size="xs">
                        {t(`mon.dr.checklistCategory.${step.category}`)}
                      </Badge>
                      <Badge tone={step.required ? 'warn' : 'unknown'} size="xs">
                        {step.required
                          ? t('mon.dr.badge.required')
                          : t('mon.dr.badge.optional')}
                      </Badge>
                      <Badge tone={stepTone} size="xs">
                        {t(`mon.dr.checklistStatus.${step.status}`)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-fg-2">{step.description}</p>

                    {(step.completedBy || step.note) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-2xs text-muted">
                        {step.completedBy && (
                          <span>
                            {t('mon.dr.switchTab.stepCompletedMeta', {
                              actor: step.completedBy,
                            })}
                          </span>
                        )}
                        {step.completedAt && <RelativeTime value={step.completedAt} />}
                        {step.note && (
                          <span className="rounded bg-panel px-2 py-0.5 font-mono text-fg-2">
                            {step.note}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Step Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Button
                      size="xs"
                      variant={isCompleted ? 'secondary' : 'default'}
                      disabled={stepMut.isPending}
                      onClick={() =>
                        stepMut.mutate({
                          stepKey: step.stepKey,
                          status: isCompleted ? 'PENDING' : 'COMPLETED',
                        })
                      }
                    >
                      {isCompleted ? (
                        <RotateCcw className="size-3" />
                      ) : (
                        <CheckCircle2 className="size-3" />
                      )}
                      <span>
                        {isCompleted
                          ? t('mon.dr.switchTab.markPendingBtn')
                          : t('mon.dr.switchTab.markCompleteBtn')}
                      </span>
                    </Button>

                    {!step.required && step.status !== 'SKIPPED' && (
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={stepMut.isPending}
                        onClick={() =>
                          stepMut.mutate({
                            stepKey: step.stepKey,
                            status: 'SKIPPED',
                          })
                        }
                      >
                        <SkipForward className="size-3" />
                        <span>{t('mon.dr.switchTab.markSkipBtn')}</span>
                      </Button>
                    )}

                    {step.status !== 'FAILED' && (
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={stepMut.isPending}
                        onClick={() =>
                          stepMut.mutate({
                            stepKey: step.stepKey,
                            status: 'FAILED',
                          })
                        }
                      >
                        <XCircle className="size-3 text-crit-fg" />
                        <span>{t('mon.dr.switchTab.markFailedBtn')}</span>
                      </Button>
                    )}

                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        if (isEditingNote) {
                          setEditingNoteKey(null);
                        } else {
                          setEditingNoteKey(step.stepKey);
                          setNoteDraft(step.note ?? '');
                        }
                      }}
                    >
                      <MessageSquarePlus className="size-3" />
                      <span>{t('mon.dr.switchTab.addNoteBtn')}</span>
                    </Button>
                  </div>
                </div>

                {isEditingNote && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
                    <Input
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder={t('mon.dr.switchTab.notePlaceholder')}
                      className="h-8 flex-1 text-xs"
                    />
                    <Button
                      size="xs"
                      variant="default"
                      disabled={stepMut.isPending}
                      onClick={() =>
                        stepMut.mutate({
                          stepKey: step.stepKey,
                          status: step.status,
                          note: noteDraft.trim() || null,
                        })
                      }
                    >
                      <span>{t('mon.dr.switchTab.saveNoteBtn')}</span>
                    </Button>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => setEditingNoteKey(null)}
                    >
                      <span>{t('mon.dr.switchTab.cancelNoteBtn')}</span>
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Completion Guard Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel-2/70 p-3.5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="flex min-w-60 flex-1 flex-col gap-1 text-xs font-medium text-fg-2">
              <span>{t('mon.dr.switchTab.reconciliationLabel')}</span>
              <div className="flex items-center gap-2">
                <Select value={selectedReconcileId} onValueChange={setSelectedReconcileId}>
                  <SelectTrigger className="flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">
                      {t('mon.dr.switchTab.noReconcileOption')}
                    </SelectItem>
                    {reconciliations.map((rec) => (
                      <SelectItem key={rec.id} value={String(rec.id)}>
                        {`${rec.reportCode} (${t(`mon.dr.reconcileStatus.${rec.status}`)})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onRunReconciliation(currentSwitch.id)}
                >
                  <GitCompare className="size-3.5" />
                  <span>{t('mon.dr.switchTab.runReconcileShortcut')}</span>
                </Button>
              </div>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={abortMut.isPending || completeMut.isPending}
                onClick={() => setAbortDialogOpen(true)}
              >
                <XCircle className="size-3.5" />
                <span>{t('mon.dr.switchTab.abortBtn')}</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={completeBlocked || completeMut.isPending}
                onClick={() => setCompleteConfirmOpen(true)}
              >
                {completeBlocked ? (
                  <Lock className="size-3.5" />
                ) : (
                  <CheckCircle2 className="size-3.5" />
                )}
                <span>{t('mon.dr.switchTab.completeBtn')}</span>
              </Button>
            </div>
          </div>

          {!progress.ready && (
            <div className="flex items-center gap-2 text-xs text-warn-fg">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span>
                {t('mon.dr.switchTab.lockedHint', {
                  count: progress.pendingRequiredKeys.length,
                })}
              </span>
            </div>
          )}

          {isLive && !liveSwitchEnabled && (
            <div className="flex items-center gap-2 text-xs text-crit-fg">
              <Lock className="size-3.5 shrink-0" />
              <span>{t('mon.dr.switchTab.liveLockedHint')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Complete Confirmation Dialog */}
      <ConfirmDialog
        open={completeConfirmOpen}
        onOpenChange={setCompleteConfirmOpen}
        title={t('mon.dr.switchTab.completeConfirmTitle', {
          direction: currentSwitch.direction,
          mode: currentSwitch.mode,
        })}
        description={
          isLive
            ? t('mon.dr.switchTab.completeLiveDesc', { toSite: currentSwitch.toSite })
            : t('mon.dr.switchTab.completeConfirmDesc')
        }
        impact={[
          t('mon.dr.switchTab.completeImpactChecklist', { count: progress.requiredTotal }),
          t('mon.dr.switchTab.completeImpactDirection', {
            from: currentSwitch.fromSite,
            to: currentSwitch.toSite,
          }),
        ]}
        confirmLabel={t('mon.dr.switchTab.completeBtn')}
        tone={isLive ? 'danger' : 'primary'}
        typeToConfirm={isLive ? currentSwitch.direction : undefined}
        loading={completeMut.isPending}
        onConfirm={() => completeMut.mutate()}
      />

      {/* Abort Dialog */}
      <Dialog open={abortDialogOpen} onOpenChange={setAbortDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t('mon.dr.switchTab.abortDialogTitle', { code: currentSwitch.switchCode })}
            </DialogTitle>
            <DialogDescription>{t('mon.dr.switchTab.abortDialogDesc')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAbortSubmit}>
            <DialogBody className="flex flex-col gap-3">
              {abortError && (
                <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 text-xs text-crit-fg">
                  {abortError}
                </div>
              )}
              <label className="flex flex-col gap-1.5 text-xs font-medium text-fg-2">
                <span>{t('mon.dr.switchTab.abortReasonLabel')}</span>
                <Textarea
                  value={abortReason}
                  onChange={(e) => setAbortReason(e.target.value)}
                  placeholder={t('mon.dr.switchTab.abortReasonPlaceholder')}
                  rows={3}
                />
              </label>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setAbortDialogOpen(false)}
                disabled={abortMut.isPending}
              >
                {t('ui.action.cancel')}
              </Button>
              <Button type="submit" variant="destructive" disabled={abortMut.isPending}>
                <XCircle className="size-3.5" />
                <span>{t('mon.dr.switchTab.abortConfirmBtn')}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
};
