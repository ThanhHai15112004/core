import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Send, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { ApiError } from '@core/services/api';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import { DetailSection, DetailSheet, PanelState } from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { INCIDENTS_OPS_KEYS, incidentsOpsApi } from '../../services/incidents-ops.api';
import type {
  IncidentPostmortemView,
  IncidentView,
  PreventiveActionItem,
  PreventiveActionStatus,
  UpsertPostmortemInput,
} from '../../types/incidents-ops.types';
import { postmortemStatusTone } from './incidents-format';

interface PostmortemEditorDrawerProps {
  incidentId: number | null;
  incidentHint?: Pick<IncidentView, 'id' | 'incidentCode' | 'title' | 'rootCause'> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ACTION_STATUSES: readonly PreventiveActionStatus[] = ['OPEN', 'IN_PROGRESS', 'DONE'];

const PostmortemEditorForm: React.FC<{
  incidentId: number;
  incidentCode: string;
  initialPm: IncidentPostmortemView | null;
  initialTitle: string;
  initialRca: string;
}> = ({ incidentId, incidentCode, initialPm, initialTitle, initialRca }) => {
  const { t } = useLocale();

  const [title, setTitle] = useState(initialPm?.title ?? initialTitle);
  const [summary, setSummary] = useState(initialPm?.summary ?? '');
  const [impactSummary, setImpactSummary] = useState(initialPm?.impactSummary ?? '');
  const [rootCauseAnalysis, setRootCauseAnalysis] = useState(
    initialPm?.rootCauseAnalysis ?? initialRca,
  );
  const [lessonsLearned, setLessonsLearned] = useState(initialPm?.lessonsLearned ?? '');
  const [actions, setActions] = useState<PreventiveActionItem[]>(
    initialPm?.preventiveActions ?? [],
  );

  const saveMut = useAppMutation({
    mutationFn: (payload: UpsertPostmortemInput) =>
      incidentsOpsApi.upsertPostmortem(incidentId, payload),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: t('mon.incidents.postmortem.saveSuccess'),
    error: t('mon.incidents.postmortem.saveError'),
  });

  const publishMut = useAppMutation({
    mutationFn: () => incidentsOpsApi.publishPostmortem(incidentId),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: t('mon.incidents.postmortem.publishSuccess'),
    error: t('mon.incidents.postmortem.publishError'),
  });

  const isPublished = (saveMut.data?.status ?? initialPm?.status) === 'PUBLISHED';
  const hasSavedPm = Boolean(saveMut.data || initialPm);

  const canSave =
    title.trim().length >= 3 &&
    summary.trim().length >= 5 &&
    rootCauseAnalysis.trim().length >= 5 &&
    lessonsLearned.trim().length >= 5 &&
    !saveMut.isPending;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    saveMut.mutate({
      title: title.trim(),
      summary: summary.trim(),
      ...(impactSummary.trim() ? { impactSummary: impactSummary.trim() } : { impactSummary: null }),
      rootCauseAnalysis: rootCauseAnalysis.trim(),
      lessonsLearned: lessonsLearned.trim(),
      preventiveActions: actions
        .filter((a) => a.title.trim().length >= 2)
        .map((a) => ({
          id: a.id,
          title: a.title.trim(),
          ...(a.ownerUserId ? { ownerUserId: a.ownerUserId } : { ownerUserId: null }),
          ...(a.dueDate ? { dueDate: a.dueDate } : { dueDate: null }),
          status: a.status,
        })),
    });
  };

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge size="xs">
          <span className="font-mono">{incidentCode}</span>
        </Badge>
        {hasSavedPm && (
          <Badge tone={postmortemStatusTone(isPublished ? 'PUBLISHED' : 'DRAFT')} size="xs">
            <span>
              {t(
                `mon.incidents.postmortemStatus.${isPublished ? 'PUBLISHED' : 'DRAFT'}`,
              )}
            </span>
          </Badge>
        )}
      </div>

      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        <span>{t('mon.incidents.postmortem.fields.title')}</span>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={3}
          maxLength={240}
        />
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        <span>{t('mon.incidents.postmortem.fields.summary')}</span>
        <textarea
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          rows={3}
          required
          minLength={5}
          maxLength={4000}
          className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-sm text-fg focus-visible:border-focus focus-visible:outline-none"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        <span>{t('mon.incidents.postmortem.fields.impactSummary')}</span>
        <textarea
          value={impactSummary}
          onChange={(e) => setImpactSummary(e.target.value)}
          rows={2}
          maxLength={4000}
          className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-sm text-fg focus-visible:border-focus focus-visible:outline-none"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        <span>{t('mon.incidents.postmortem.fields.rootCauseAnalysis')}</span>
        <textarea
          value={rootCauseAnalysis}
          onChange={(e) => setRootCauseAnalysis(e.target.value)}
          rows={3}
          required
          minLength={5}
          maxLength={6000}
          className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-sm text-fg focus-visible:border-focus focus-visible:outline-none"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium text-muted">
        <span>{t('mon.incidents.postmortem.fields.lessonsLearned')}</span>
        <textarea
          value={lessonsLearned}
          onChange={(e) => setLessonsLearned(e.target.value)}
          rows={3}
          required
          minLength={5}
          maxLength={6000}
          className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-sm text-fg focus-visible:border-focus focus-visible:outline-none"
        />
      </label>

      <DetailSection
        title={t('mon.incidents.postmortem.fields.preventiveActions')}
        actions={
          <Button
            type="button"
            size="xs"
            variant="secondary"
            onClick={() =>
              setActions((prev) => [
                ...prev,
                {
                  id: `pa-${Date.now()}-${prev.length + 1}`,
                  title: '',
                  ownerUserId: null,
                  dueDate: null,
                  status: 'OPEN',
                },
              ])
            }
          >
            <Plus className="size-3.5" />
            <span>{t('mon.incidents.postmortem.addActionBtn')}</span>
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          {actions.map((act, idx) => (
            <div
              key={act.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-panel-2/50 p-2"
            >
              <Input
                value={act.title}
                onChange={(e) =>
                  setActions((prev) =>
                    prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)),
                  )
                }
                placeholder={t('mon.incidents.postmortem.actionTitlePlaceholder')}
                className="min-w-48 flex-1"
              />
              <Input
                type="number"
                min={1}
                value={act.ownerUserId ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  setActions((prev) =>
                    prev.map((x, i) =>
                      i === idx
                        ? { ...x, ownerUserId: val ? Number(val) : null }
                        : x,
                    ),
                  );
                }}
                placeholder={t('mon.incidents.postmortem.actionOwnerPlaceholder')}
                className="w-24"
              />
              <Input
                value={act.dueDate ?? ''}
                onChange={(e) =>
                  setActions((prev) =>
                    prev.map((x, i) =>
                      i === idx ? { ...x, dueDate: e.target.value || null } : x,
                    ),
                  )
                }
                placeholder={t('mon.incidents.postmortem.actionDuePlaceholder')}
                className="w-32 font-mono"
              />
              <div className="w-36">
                <Select
                  value={act.status}
                  onValueChange={(v) =>
                    setActions((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? { ...x, status: v as PreventiveActionStatus }
                          : x,
                      ),
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACTION_STATUSES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {t(`mon.incidents.actionStatus.${st}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                onClick={() =>
                  setActions((prev) => prev.filter((_, i) => i !== idx))
                }
              >
                <Trash2 className="size-3.5 text-crit-fg" />
              </Button>
            </div>
          ))}
        </div>
      </DetailSection>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        <Button type="submit" size="sm" variant="primary" disabled={!canSave}>
          <span>{t('mon.incidents.postmortem.saveDraftBtn')}</span>
        </Button>
        {hasSavedPm && !isPublished && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={publishMut.isPending}
            onClick={() => publishMut.mutate()}
          >
            <Send className="size-3.5" />
            <span>{t('mon.incidents.postmortem.publishBtn')}</span>
          </Button>
        )}
      </div>
    </form>
  );
};

export const PostmortemEditorDrawer: React.FC<PostmortemEditorDrawerProps> = ({
  incidentId,
  incidentHint,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();

  const detailQuery = useLiveQuery(
    INCIDENTS_OPS_KEYS.detail(incidentId ?? 0),
    () => incidentsOpsApi.getDetail(incidentId!),
    { enabled: Boolean(open && incidentId) },
  );

  const pmQuery = useQuery({
    queryKey: INCIDENTS_OPS_KEYS.postmortem(incidentId ?? 0),
    queryFn: () => incidentsOpsApi.getPostmortem(incidentId!),
    enabled: Boolean(open && incidentId),
    retry: false,
  });

  const is404 = pmQuery.error instanceof ApiError && pmQuery.error.status === 404;
  const incident = detailQuery.data ?? incidentHint;
  const code = pmQuery.data?.incidentCode ?? incident?.incidentCode ?? `#${incidentId ?? ''}`;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={t('mon.incidents.postmortem.editorTitle', { code })}
      subtitle={t('mon.incidents.postmortem.editorSubtitle')}
    >
      {pmQuery.isPending && !is404 ? (
        <PanelState status="loading" skeleton="rows" />
      ) : pmQuery.isError && !is404 ? (
        <PanelState
          status="error"
          error={pmQuery.error}
          onRetry={() => void pmQuery.refetch()}
        />
      ) : incidentId ? (
        <PostmortemEditorForm
          key={`${incidentId}-${pmQuery.data?.updatedAt ?? 'new'}`}
          incidentId={incidentId}
          incidentCode={code}
          initialPm={is404 ? null : (pmQuery.data ?? null)}
          initialTitle={incident?.title ?? ''}
          initialRca={incident?.rootCause ?? ''}
        />
      ) : null}
    </DetailSheet>
  );
};
