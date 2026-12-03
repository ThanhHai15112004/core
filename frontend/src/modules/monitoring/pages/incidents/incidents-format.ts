import type { Tone } from '@core/theme';
import type {
  IncidentSeverity,
  IncidentStatus,
  PostmortemStatus,
  PreventiveActionItem,
  PreventiveActionStatus,
  SiemDispatchStatus,
} from '../../types/incidents-ops.types';

export function severityTone(severity: IncidentSeverity): Tone {
  switch (severity) {
    case 'P1':
      return 'crit';
    case 'P2':
      return 'warn';
    case 'P3':
      return 'info';
    case 'P4':
      return 'unknown';
  }
}

export function incidentStatusTone(status: IncidentStatus): Tone {
  switch (status) {
    case 'OPEN':
      return 'crit';
    case 'ACKNOWLEDGED':
    case 'MITIGATED':
      return 'warn';
    case 'RESOLVED':
      return 'ok';
    case 'CLOSED':
      return 'unknown';
  }
}

export function siemStatusTone(status: SiemDispatchStatus): Tone {
  switch (status) {
    case 'SENT':
      return 'ok';
    case 'FAILED':
      return 'crit';
    case 'SKIPPED':
      return 'unknown';
  }
}

export function postmortemStatusTone(status: PostmortemStatus): Tone {
  return status === 'PUBLISHED' ? 'ok' : 'warn';
}

export function preventiveActionTone(status: PreventiveActionStatus): Tone {
  switch (status) {
    case 'DONE':
      return 'ok';
    case 'IN_PROGRESS':
      return 'info';
    case 'OPEN':
      return 'warn';
  }
}

export function timelineActionTone(action: string): Tone {
  const upper = action.toUpperCase();
  if (upper.includes('RESOLVED') || upper.includes('PUBLISHED')) return 'ok';
  if (upper.includes('BREACH') || upper.includes('FAIL')) return 'crit';
  if (upper.includes('CREATED') || upper.includes('REPEATED') || upper.includes('ESCALAT')) {
    return 'warn';
  }
  return 'info';
}

export interface SlaDisplayState {
  kind: 'breached' | 'due_soon' | 'on_track' | 'met' | 'none';
  minutes: number | null;
}

export function computeSlaState(
  slaDueAt: string | null,
  slaBreached: boolean,
  status: IncidentStatus,
  nowMs = Date.now(),
): SlaDisplayState {
  if (status === 'RESOLVED' || status === 'CLOSED') {
    if (slaBreached) return { kind: 'breached', minutes: 0 };
    return slaDueAt ? { kind: 'met', minutes: null } : { kind: 'none', minutes: null };
  }

  if (!slaDueAt) {
    return slaBreached ? { kind: 'breached', minutes: 0 } : { kind: 'none', minutes: null };
  }

  const dueMs = Date.parse(slaDueAt);
  if (!Number.isFinite(dueMs)) {
    return slaBreached ? { kind: 'breached', minutes: 0 } : { kind: 'none', minutes: null };
  }

  const diffMin = Math.round((dueMs - nowMs) / 60_000);
  if (slaBreached || diffMin < 0) {
    return { kind: 'breached', minutes: Math.max(0, Math.abs(diffMin)) };
  }

  if (diffMin <= 15) {
    return { kind: 'due_soon', minutes: diffMin };
  }

  return { kind: 'on_track', minutes: diffMin };
}

export function canAcknowledge(status: IncidentStatus): boolean {
  return status !== 'RESOLVED' && status !== 'CLOSED' && status !== 'ACKNOWLEDGED';
}

export function canMitigate(status: IncidentStatus): boolean {
  return status !== 'RESOLVED' && status !== 'CLOSED' && status !== 'MITIGATED';
}

export function canResolve(status: IncidentStatus): boolean {
  return status !== 'RESOLVED' && status !== 'CLOSED';
}

export function canClose(status: IncidentStatus): boolean {
  return status === 'RESOLVED';
}

export function summarizePreventiveActions(actions: readonly PreventiveActionItem[]): {
  done: number;
  inProgress: number;
  open: number;
  total: number;
} {
  let done = 0;
  let inProgress = 0;
  let open = 0;
  for (const a of actions) {
    if (a.status === 'DONE') done++;
    else if (a.status === 'IN_PROGRESS') inProgress++;
    else open++;
  }
  return { done, inProgress, open, total: actions.length };
}

export function linesToSteps(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function stepsToLines(steps: readonly string[]): string {
  return steps.join('\n');
}

export function formatMttrSeconds(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
}
