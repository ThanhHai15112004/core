import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  ShieldCheck,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { Badge, Button } from '@core/ui/primitives';
import {
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
  Timeline,
  UsageBar,
  type TimelineItem,
} from '@core/ui/blocks';
import { INCIDENTS_OPS_KEYS, incidentsOpsApi } from '../../services/incidents-ops.api';
import type { IncidentDetailView, IncidentRunbookView } from '../../types/incidents-ops.types';
import type { IncidentWorkflowDialogMode } from './IncidentWorkflowDialogs';
import {
  canAcknowledge,
  canClose,
  canMitigate,
  canResolve,
  computeSlaState,
  formatMttrSeconds,
  incidentStatusTone,
  postmortemStatusTone,
  severityTone,
  summarizePreventiveActions,
  timelineActionTone,
} from './incidents-format';

interface IncidentWarRoomDrawerProps {
  incidentId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenWorkflow: (incident: IncidentDetailView, mode: Exclude<IncidentWorkflowDialogMode, null>) => void;
  onOpenPostmortem: (incident: IncidentDetailView) => void;
  onManageRunbooks: () => void;
}

const RunbookChecklist: React.FC<{ runbook: IncidentRunbookView; incidentId: number }> = ({
  runbook,
  incidentId,
}) => {
  const { t } = useLocale();
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(() => new Set());

  const totalSteps =
    runbook.triageSteps.length +
    runbook.mitigationSteps.length +
    runbook.verificationSteps.length;
  const doneSteps = checkedKeys.size;
  const pct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;

  const toggle = (key: string) => {
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderPhase = (
    phaseKey: 'triage' | 'mitigation' | 'verification',
    steps: readonly string[],
  ) => {
    if (steps.length === 0) return null;
    return (
      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-semibold text-fg">
          {t(`mon.incidents.warRoom.runbookPhases.${phaseKey}`)}
        </div>
        {steps.map((step, idx) => {
          const itemKey = `${incidentId}-${runbook.id}-${phaseKey}-${idx}`;
          const isChecked = checkedKeys.has(itemKey);
          return (
            <label
              key={itemKey}
              className={cn(
                'flex cursor-pointer items-start gap-2 rounded-md border border-border bg-panel px-2.5 py-2 text-xs transition-colors hover:bg-panel-2',
                isChecked && 'border-ok-border bg-ok-bg/40',
              )}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggle(itemKey)}
                className="mt-0.5 size-3.5 shrink-0 accent-ok-fg"
              />
              <span className={cn('leading-relaxed', isChecked ? 'line-through text-muted' : 'text-fg-2')}>
                {step}
              </span>
            </label>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel-2/40 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-fg">{runbook.title}</div>
          <div className="font-mono text-2xs text-muted">{runbook.code}</div>
        </div>
        <Badge tone={severityTone(runbook.defaultSeverity)} size="xs">
          <span className="font-mono">{runbook.defaultSeverity}</span>
        </Badge>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-2xs text-muted">
          <span>
            {t('mon.incidents.warRoom.runbookProgress', {
              done: doneSteps,
              total: totalSteps,
            })}
          </span>
        </div>
        <UsageBar percent={pct} />
      </div>

      {renderPhase('triage', runbook.triageSteps)}
      {renderPhase('mitigation', runbook.mitigationSteps)}
      {renderPhase('verification', runbook.verificationSteps)}
    </div>
  );
};

export const IncidentWarRoomDrawer: React.FC<IncidentWarRoomDrawerProps> = ({
  incidentId,
  open,
  onOpenChange,
  onOpenWorkflow,
  onOpenPostmortem,
  onManageRunbooks,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    INCIDENTS_OPS_KEYS.detail(incidentId ?? 0),
    () => incidentsOpsApi.getDetail(incidentId!),
    { enabled: Boolean(open && incidentId) },
  );

  const d = detailQuery.data;

  const timelineItems = useMemo<TimelineItem[]>(() => {
    if (!d) return [];
    return d.timeline.map((entry, idx) => ({
      id: `${entry.at}-${entry.action}-${idx}`,
      tone: timelineActionTone(entry.action),
      time: f.dateTime(entry.at, true),
      title: entry.action,
      detail:
        entry.note || entry.actorUserId ? (
          <div className="flex flex-col gap-0.5">
            {entry.actorUserId && (
              <span className="font-mono text-2xs text-muted">
                {t('mon.incidents.activeTab.ownerValue', { id: entry.actorUserId })}
              </span>
            )}
            {entry.note && <span className="text-xs text-fg-2">{entry.note}</span>}
          </div>
        ) : undefined,
    }));
  }, [d, f, t]);

  const slaState = d ? computeSlaState(d.slaDueAt, d.slaBreached, d.status) : null;
  const pmSummary = d?.postmortem
    ? summarizePreventiveActions(d.postmortem.preventiveActions)
    : null;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={
        d
          ? t('mon.incidents.warRoom.title', {
              code: d.incidentCode,
              title: d.title,
            })
          : `#${incidentId ?? ''}`
      }
      subtitle={
        d
          ? t('mon.incidents.warRoom.subtitle', {
              source: t(`mon.incidents.source.${d.source}`),
              alertCode: d.alertCode,
            })
          : undefined
      }
      status={
        d
          ? {
              tone: incidentStatusTone(d.status),
              label: t(`mon.incidents.status.${d.status}`),
            }
          : undefined
      }
      actions={
        d ? (
          <>
            <Button
              size="xs"
              variant="secondary"
              disabled={!canAcknowledge(d.status)}
              onClick={() => onOpenWorkflow(d, 'ack')}
            >
              <CheckCircle2 className="size-3.5" />
              <span>{t('mon.incidents.warRoom.actions.acknowledge')}</span>
            </Button>
            <Button
              size="xs"
              variant="secondary"
              disabled={!canMitigate(d.status)}
              onClick={() => onOpenWorkflow(d, 'mitigate')}
            >
              <Wrench className="size-3.5" />
              <span>{t('mon.incidents.warRoom.actions.mitigate')}</span>
            </Button>
            <Button
              size="xs"
              variant="primary"
              disabled={!canResolve(d.status)}
              onClick={() => onOpenWorkflow(d, 'resolve')}
            >
              <ShieldCheck className="size-3.5" />
              <span>{t('mon.incidents.warRoom.actions.resolve')}</span>
            </Button>
            <Button
              size="xs"
              variant="secondary"
              disabled={!canClose(d.status)}
              onClick={() => onOpenWorkflow(d, 'close')}
            >
              <XCircle className="size-3.5" />
              <span>{t('mon.incidents.warRoom.actions.close')}</span>
            </Button>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => onOpenWorkflow(d, 'assign')}
            >
              <UserCheck className="size-3.5" />
              <span>{t('mon.incidents.warRoom.actions.assignOwner')}</span>
            </Button>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => onOpenPostmortem(d)}
            >
              <FileText className="size-3.5" />
              <span>{t('mon.incidents.warRoom.actions.postmortem')}</span>
            </Button>
          </>
        ) : undefined
      }
    >
      {detailQuery.isPending && !d ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.isError && !d ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : d ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
          {/* Left Column: Summary & Timeline */}
          <div className="flex flex-col gap-5">
            <DetailSection title={t('mon.incidents.warRoom.summarySection')}>
              <KeyValueGrid
                columns={2}
                items={[
                  {
                    label: t('mon.incidents.warRoom.fields.source'),
                    value: t(`mon.incidents.source.${d.source}`),
                  },
                  {
                    label: t('mon.incidents.warRoom.fields.alertCode'),
                    value: d.alertCode,
                    mono: true,
                  },
                  {
                    label: t('mon.incidents.warRoom.fields.owner'),
                    value: t('mon.incidents.activeTab.ownerValue', { id: d.ownerUserId }),
                    mono: true,
                  },
                  {
                    label: t('mon.incidents.warRoom.fields.occurrences'),
                    value: t('mon.incidents.activeTab.repeatsFormat', {
                      occ: d.occurrenceCount,
                      sup: d.suppressedCount,
                    }),
                    mono: true,
                  },
                  {
                    label: t('mon.incidents.warRoom.fields.firstSeenAt'),
                    value: f.dateTime(d.firstSeenAt, true),
                    mono: true,
                  },
                  {
                    label: t('mon.incidents.warRoom.fields.lastSeenAt'),
                    value: f.dateTime(d.lastSeenAt, true),
                    mono: true,
                  },
                  {
                    label: t('mon.incidents.warRoom.fields.slaState'),
                    value: slaState ? (
                      <Badge
                        tone={
                          slaState.kind === 'breached'
                            ? 'crit'
                            : slaState.kind === 'due_soon'
                              ? 'warn'
                              : slaState.kind === 'met'
                                ? 'ok'
                                : 'info'
                        }
                        size="xs"
                      >
                        <span>
                          {slaState.kind === 'breached'
                            ? t('mon.incidents.sla.breached', { min: slaState.minutes ?? 0 })
                            : slaState.kind === 'due_soon' || slaState.kind === 'on_track'
                              ? t('mon.incidents.sla.dueIn', { min: slaState.minutes ?? 0 })
                              : slaState.kind === 'met'
                                ? t('mon.incidents.sla.met')
                                : t('mon.incidents.sla.none')}
                        </span>
                      </Badge>
                    ) : (
                      NO_VALUE
                    ),
                  },
                  {
                    label: t('mon.incidents.warRoom.fields.recoverySeconds'),
                    value: formatMttrSeconds(d.recoverySeconds) ?? NO_VALUE,
                    mono: true,
                  },
                ]}
              />

              {d.description && (
                <div className="mt-3 rounded-md border border-border bg-panel-2/50 p-2.5 text-xs text-fg-2">
                  <div className="mb-1 text-2xs font-semibold uppercase text-muted">
                    {t('mon.incidents.warRoom.fields.description')}
                  </div>
                  <div className="whitespace-pre-wrap">{d.description}</div>
                </div>
              )}

              {(d.mitigationSummary || d.rootCause) && (
                <div className="mt-3 flex flex-col gap-2">
                  {d.mitigationSummary && (
                    <div className="rounded-md border border-border bg-panel-2/50 p-2.5 text-xs text-fg-2">
                      <div className="mb-1 text-2xs font-semibold uppercase text-muted">
                        {t('mon.incidents.warRoom.fields.mitigationSummary')}
                      </div>
                      <div className="whitespace-pre-wrap">{d.mitigationSummary}</div>
                    </div>
                  )}
                  {d.rootCause && (
                    <div className="rounded-md border border-border bg-panel-2/50 p-2.5 text-xs text-fg-2">
                      <div className="mb-1 text-2xs font-semibold uppercase text-muted">
                        {t('mon.incidents.warRoom.fields.rootCause')}
                      </div>
                      <div className="whitespace-pre-wrap">{d.rootCause}</div>
                    </div>
                  )}
                </div>
              )}
            </DetailSection>

            <DetailSection title={t('mon.incidents.warRoom.timelineSection')}>
              <Timeline
                items={timelineItems}
                emptyMessage={t('mon.incidents.warRoom.timelineEmpty')}
              />
            </DetailSection>
          </div>

          {/* Right Column: Auto-matched Runbook Checklist + Post-mortem */}
          <div className="flex flex-col gap-5">
            <DetailSection title={t('mon.incidents.warRoom.runbookSection')}>
              {d.runbook ? (
                <RunbookChecklist
                  key={`${d.id}-${d.runbook.id}`}
                  runbook={d.runbook}
                  incidentId={d.id}
                />
              ) : (
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-panel-2/50 p-3 text-xs text-muted">
                  <span>
                    {t('mon.incidents.warRoom.runbookEmpty', { code: d.alertCode })}
                  </span>
                  <div>
                    <Button size="xs" variant="secondary" onClick={onManageRunbooks}>
                      <ClipboardCheck className="size-3.5" />
                      <span>{t('mon.incidents.warRoom.manageRunbooksBtn')}</span>
                    </Button>
                  </div>
                </div>
              )}
            </DetailSection>

            <DetailSection title={t('mon.incidents.warRoom.postmortemSection')}>
              {d.postmortem && pmSummary ? (
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-panel-2/50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-fg">{d.postmortem.title}</span>
                    <Badge tone={postmortemStatusTone(d.postmortem.status)} size="xs">
                      <span>{t(`mon.incidents.postmortemStatus.${d.postmortem.status}`)}</span>
                    </Badge>
                  </div>
                  <p className="text-muted">{d.postmortem.summary}</p>
                  {pmSummary.total > 0 && (
                    <div className="text-2xs text-fg-2">
                      {t('mon.incidents.warRoom.postmortemActionsProgress', {
                        done: pmSummary.done,
                        total: pmSummary.total,
                      })}
                    </div>
                  )}
                  <div>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => onOpenPostmortem(d)}
                    >
                      <FileText className="size-3.5" />
                      <span>{t('mon.incidents.warRoom.postmortemEditBtn')}</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-panel-2/50 p-3 text-xs text-muted">
                  <span>{t('mon.incidents.warRoom.postmortemEmpty')}</span>
                  <div>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => onOpenPostmortem(d)}
                    >
                      <FileText className="size-3.5" />
                      <span>{t('mon.incidents.warRoom.postmortemCreateBtn')}</span>
                    </Button>
                  </div>
                </div>
              )}
            </DetailSection>
          </div>
        </div>
      ) : null}
    </DetailSheet>
  );
};
