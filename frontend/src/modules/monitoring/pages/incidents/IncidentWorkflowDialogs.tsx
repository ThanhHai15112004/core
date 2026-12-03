import React, { useState } from 'react';
import { useLocale } from '@core/i18n/index';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from '@core/ui/primitives';
import type { IncidentView } from '../../types/incidents-ops.types';

export type IncidentWorkflowDialogMode =
  | 'ack'
  | 'mitigate'
  | 'resolve'
  | 'close'
  | 'assign'
  | null;

interface IncidentWorkflowDialogsProps {
  incident: Pick<
    IncidentView,
    'id' | 'incidentCode' | 'ownerUserId' | 'mitigationSummary' | 'rootCause'
  > | null;
  mode: IncidentWorkflowDialogMode;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
  onAck: (id: number, note?: string) => void;
  onMitigate: (id: number, mitigationSummary: string) => void;
  onResolve: (
    id: number,
    payload: { rootCause: string; mitigationSummary: string; resolutionNote?: string },
  ) => void;
  onCloseIncident: (id: number, note?: string) => void;
  onAssignOwner: (id: number, ownerUserId: number, note?: string) => void;
}

const DialogFormInner: React.FC<{
  incident: Pick<
    IncidentView,
    'id' | 'incidentCode' | 'ownerUserId' | 'mitigationSummary' | 'rootCause'
  >;
  mode: Exclude<IncidentWorkflowDialogMode, null>;
  loading: boolean;
  onCancel: () => void;
  onAck: (id: number, note?: string) => void;
  onMitigate: (id: number, mitigationSummary: string) => void;
  onResolve: (
    id: number,
    payload: { rootCause: string; mitigationSummary: string; resolutionNote?: string },
  ) => void;
  onCloseIncident: (id: number, note?: string) => void;
  onAssignOwner: (id: number, ownerUserId: number, note?: string) => void;
}> = ({
  incident,
  mode,
  loading,
  onCancel,
  onAck,
  onMitigate,
  onResolve,
  onCloseIncident,
  onAssignOwner,
}) => {
  const { t } = useLocale();
  const [note, setNote] = useState('');
  const [mitigationSummary, setMitigationSummary] = useState(
    incident.mitigationSummary ?? '',
  );
  const [rootCause, setRootCause] = useState(incident.rootCause ?? '');
  const [resolutionNote, setResolutionNote] = useState('');
  const [ownerUserId, setOwnerUserId] = useState(String(incident.ownerUserId));

  const titleKey =
    mode === 'ack'
      ? 'mon.incidents.dialogs.ackTitle'
      : mode === 'mitigate'
        ? 'mon.incidents.dialogs.mitigateTitle'
        : mode === 'resolve'
          ? 'mon.incidents.dialogs.resolveTitle'
          : mode === 'close'
            ? 'mon.incidents.dialogs.closeTitle'
            : 'mon.incidents.dialogs.assignTitle';

  const descKey =
    mode === 'ack'
      ? 'mon.incidents.dialogs.ackDesc'
      : mode === 'mitigate'
        ? 'mon.incidents.dialogs.mitigateDesc'
        : mode === 'resolve'
          ? 'mon.incidents.dialogs.resolveDesc'
          : mode === 'close'
            ? 'mon.incidents.dialogs.closeDesc'
            : 'mon.incidents.dialogs.assignDesc';

  const parsedOwner = Number(ownerUserId);
  const isValidOwner =
    Number.isInteger(parsedOwner) && parsedOwner > 0;

  const canSubmit =
    !loading &&
    (mode === 'ack' ||
      mode === 'close' ||
      (mode === 'mitigate' && mitigationSummary.trim().length >= 3) ||
      (mode === 'resolve' &&
        rootCause.trim().length >= 3 &&
        mitigationSummary.trim().length >= 3) ||
      (mode === 'assign' && isValidOwner));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (mode === 'ack') {
      onAck(incident.id, note.trim() || undefined);
    } else if (mode === 'mitigate') {
      onMitigate(incident.id, mitigationSummary.trim());
    } else if (mode === 'resolve') {
      onResolve(incident.id, {
        rootCause: rootCause.trim(),
        mitigationSummary: mitigationSummary.trim(),
        ...(resolutionNote.trim() ? { resolutionNote: resolutionNote.trim() } : {}),
      });
    } else if (mode === 'close') {
      onCloseIncident(incident.id, note.trim() || undefined);
    } else {
      onAssignOwner(incident.id, parsedOwner, note.trim() || undefined);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogHeader>
        <DialogTitle>{t(titleKey, { code: incident.incidentCode })}</DialogTitle>
        <DialogDescription>{t(descKey)}</DialogDescription>
      </DialogHeader>

      <DialogBody className="flex flex-col gap-3">
        {mode === 'assign' && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            <span>{t('mon.incidents.dialogs.ownerUserIdLabel')}</span>
            <Input
              type="number"
              min={1}
              value={ownerUserId}
              onChange={(e) => setOwnerUserId(e.target.value)}
              required
              autoFocus
            />
          </label>
        )}

        {(mode === 'mitigate' || mode === 'resolve') && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            <span>{t('mon.incidents.dialogs.mitigationSummaryLabel')}</span>
            <textarea
              value={mitigationSummary}
              onChange={(e) => setMitigationSummary(e.target.value)}
              placeholder={t('mon.incidents.dialogs.mitigationSummaryPlaceholder')}
              rows={3}
              required
              minLength={3}
              maxLength={4000}
              className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-sm text-fg placeholder:text-faint focus-visible:border-focus focus-visible:outline-none"
            />
          </label>
        )}

        {mode === 'resolve' && (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              <span>{t('mon.incidents.dialogs.rootCauseLabel')}</span>
              <textarea
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value)}
                placeholder={t('mon.incidents.dialogs.rootCausePlaceholder')}
                rows={3}
                required
                minLength={3}
                maxLength={4000}
                className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 text-sm text-fg placeholder:text-faint focus-visible:border-focus focus-visible:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              <span>{t('mon.incidents.dialogs.resolutionNoteLabel')}</span>
              <Input
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder={t('mon.incidents.dialogs.notePlaceholder')}
                maxLength={2000}
              />
            </label>
          </>
        )}

        {(mode === 'ack' || mode === 'close' || mode === 'assign') && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            <span>{t('mon.incidents.dialogs.noteLabel')}</span>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('mon.incidents.dialogs.notePlaceholder')}
              maxLength={500}
              autoFocus={mode !== 'assign'}
            />
          </label>
        )}
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="secondary" disabled={loading} onClick={onCancel}>
          <span>{t('mon.incidents.common.cancel')}</span>
        </Button>
        <Button type="submit" variant="primary" disabled={!canSubmit}>
          <span>
            {mode === 'ack'
              ? t('mon.incidents.dialogs.confirmAck')
              : mode === 'mitigate'
                ? t('mon.incidents.dialogs.confirmMitigate')
                : mode === 'resolve'
                  ? t('mon.incidents.dialogs.confirmResolve')
                  : mode === 'close'
                    ? t('mon.incidents.dialogs.confirmClose')
                    : t('mon.incidents.dialogs.confirmAssign')}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
};

export const IncidentWorkflowDialogs: React.FC<IncidentWorkflowDialogsProps> = ({
  incident,
  mode,
  loading,
  onOpenChange,
  onAck,
  onMitigate,
  onResolve,
  onCloseIncident,
  onAssignOwner,
}) => {
  return (
    <Dialog open={Boolean(incident && mode)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        {incident && mode && (
          <DialogFormInner
            key={`${incident.id}-${mode}`}
            incident={incident}
            mode={mode}
            loading={loading}
            onCancel={() => onOpenChange(false)}
            onAck={onAck}
            onMitigate={onMitigate}
            onResolve={onResolve}
            onCloseIncident={onCloseIncident}
            onAssignOwner={onAssignOwner}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
