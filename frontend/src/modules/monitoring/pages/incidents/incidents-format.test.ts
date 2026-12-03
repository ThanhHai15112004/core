import { describe, expect, it } from 'vitest';
import {
  canAcknowledge,
  canClose,
  canMitigate,
  canResolve,
  computeSlaState,
  formatMttrSeconds,
  incidentStatusTone,
  linesToSteps,
  postmortemStatusTone,
  preventiveActionTone,
  severityTone,
  siemStatusTone,
  stepsToLines,
  summarizePreventiveActions,
} from './incidents-format';

describe('incidents-format', () => {
  it('maps severity, incident status, SIEM, postmortem and action tones', () => {
    expect(severityTone('P1')).toBe('crit');
    expect(severityTone('P2')).toBe('warn');
    expect(severityTone('P3')).toBe('info');
    expect(severityTone('P4')).toBe('unknown');

    expect(incidentStatusTone('OPEN')).toBe('crit');
    expect(incidentStatusTone('ACKNOWLEDGED')).toBe('warn');
    expect(incidentStatusTone('MITIGATED')).toBe('warn');
    expect(incidentStatusTone('RESOLVED')).toBe('ok');
    expect(incidentStatusTone('CLOSED')).toBe('unknown');

    expect(siemStatusTone('SENT')).toBe('ok');
    expect(siemStatusTone('FAILED')).toBe('crit');
    expect(siemStatusTone('SKIPPED')).toBe('unknown');

    expect(postmortemStatusTone('PUBLISHED')).toBe('ok');
    expect(postmortemStatusTone('DRAFT')).toBe('warn');

    expect(preventiveActionTone('DONE')).toBe('ok');
    expect(preventiveActionTone('IN_PROGRESS')).toBe('info');
    expect(preventiveActionTone('OPEN')).toBe('warn');
  });

  it('computes SLA countdown and breach states across lifecycle', () => {
    const now = Date.parse('2026-01-01T00:30:00.000Z');
    expect(computeSlaState('2026-01-01T00:40:00.000Z', false, 'OPEN', now)).toEqual({
      kind: 'due_soon',
      minutes: 10,
    });
    expect(computeSlaState('2026-01-01T01:15:00.000Z', false, 'OPEN', now)).toEqual({
      kind: 'on_track',
      minutes: 45,
    });
    expect(computeSlaState('2026-01-01T00:20:00.000Z', false, 'OPEN', now)).toEqual({
      kind: 'breached',
      minutes: 10,
    });
    expect(computeSlaState('2026-01-01T00:40:00.000Z', false, 'RESOLVED', now)).toEqual({
      kind: 'met',
      minutes: null,
    });
    expect(computeSlaState(null, true, 'CLOSED', now)).toEqual({
      kind: 'breached',
      minutes: 0,
    });
  });

  it('enforces valid state transition checks', () => {
    expect(canAcknowledge('OPEN')).toBe(true);
    expect(canAcknowledge('ACKNOWLEDGED')).toBe(false);
    expect(canAcknowledge('RESOLVED')).toBe(false);

    expect(canMitigate('OPEN')).toBe(true);
    expect(canMitigate('ACKNOWLEDGED')).toBe(true);
    expect(canMitigate('MITIGATED')).toBe(false);
    expect(canMitigate('CLOSED')).toBe(false);

    expect(canResolve('OPEN')).toBe(true);
    expect(canResolve('MITIGATED')).toBe(true);
    expect(canResolve('RESOLVED')).toBe(false);

    expect(canClose('MITIGATED')).toBe(false);
    expect(canClose('RESOLVED')).toBe(true);
    expect(canClose('CLOSED')).toBe(false);
  });

  it('summarizes preventive actions and converts runbook steps lines', () => {
    expect(
      summarizePreventiveActions([
        { id: '1', title: 'Add index', status: 'DONE' },
        { id: '2', title: 'Add alert', status: 'IN_PROGRESS' },
        { id: '3', title: 'Audit query', status: 'OPEN' },
      ]),
    ).toEqual({ done: 1, inProgress: 1, open: 1, total: 3 });

    const raw = '  Step 1 \n\n Step 2 \r\n Step 3 ';
    expect(linesToSteps(raw)).toEqual(['Step 1', 'Step 2', 'Step 3']);
    expect(stepsToLines(['A', 'B'])).toBe('A\nB');

    expect(formatMttrSeconds(null)).toBeNull();
    expect(formatMttrSeconds(45)).toBe('45s');
    expect(formatMttrSeconds(300)).toBe('5m');
    expect(formatMttrSeconds(5400)).toBe('1h 30m');
  });
});
