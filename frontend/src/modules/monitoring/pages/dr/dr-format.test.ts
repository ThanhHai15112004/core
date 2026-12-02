import { describe, expect, it } from 'vitest';
import { NO_VALUE } from '@core/lib/format';
import type { DrChecklistItem } from '../../types/dr-ops.types';
import {
  canInitiateLiveSwitch,
  drComplianceTone,
  drHealthTone,
  evaluateChecklistProgress,
  formatSecondsCompact,
  isValidFiveFieldCron,
} from './dr-format';

function makeChecklistItem(
  stepKey: string,
  required: boolean,
  status: DrChecklistItem['status'],
): DrChecklistItem {
  return {
    stepKey,
    order: 1,
    title: stepKey,
    description: stepKey,
    category: 'PREPARATION',
    required,
    status,
    completedBy: null,
    completedAt: null,
    note: null,
  };
}

describe('dr-format helpers', () => {
  it('formats seconds compactly and returns NO_VALUE for null/negative', () => {
    expect(formatSecondsCompact(null)).toBe(NO_VALUE);
    expect(formatSecondsCompact(undefined)).toBe(NO_VALUE);
    expect(formatSecondsCompact(-1)).toBe(NO_VALUE);
    expect(formatSecondsCompact(45)).toBe('45s');
    expect(formatSecondsCompact(300)).toBe('5m 0s');
    expect(formatSecondsCompact(3660)).toBe('1h 1m');
  });

  it('evaluates checklist completion requiring only required steps to be COMPLETED', () => {
    const items = [
      makeChecklistItem('step_1', true, 'COMPLETED'),
      makeChecklistItem('step_2', true, 'PENDING'),
      makeChecklistItem('step_3', false, 'SKIPPED'),
    ];
    const progress = evaluateChecklistProgress(items);
    expect(progress.requiredTotal).toBe(2);
    expect(progress.requiredCompleted).toBe(1);
    expect(progress.pendingRequiredKeys).toEqual(['step_2']);
    expect(progress.optionalCompleted).toBe(1);
    expect(progress.ready).toBe(false);
    expect(progress.percent).toBe(50);

    const readyProgress = evaluateChecklistProgress([
      makeChecklistItem('step_1', true, 'COMPLETED'),
      makeChecklistItem('step_2', true, 'COMPLETED'),
      makeChecklistItem('step_3', false, 'PENDING'),
    ]);
    expect(readyProgress.ready).toBe(true);
    expect(readyProgress.percent).toBe(100);
  });

  it('validates live switch eligibility against flags and activeSite', () => {
    expect(
      canInitiateLiveSwitch({
        direction: 'FAILOVER',
        effectiveEnabled: false,
        liveSwitchEnabled: true,
        activeSite: 'PRIMARY',
      }),
    ).toEqual({ allowed: false, reasonKey: 'disabled' });

    expect(
      canInitiateLiveSwitch({
        direction: 'FAILOVER',
        effectiveEnabled: true,
        liveSwitchEnabled: false,
        activeSite: 'PRIMARY',
      }),
    ).toEqual({ allowed: false, reasonKey: 'liveLocked' });

    expect(
      canInitiateLiveSwitch({
        direction: 'FAILOVER',
        effectiveEnabled: true,
        liveSwitchEnabled: true,
        activeSite: 'DR',
      }),
    ).toEqual({ allowed: false, reasonKey: 'wrongSiteFailover' });

    expect(
      canInitiateLiveSwitch({
        direction: 'FAILBACK',
        effectiveEnabled: true,
        liveSwitchEnabled: true,
        activeSite: 'PRIMARY',
      }),
    ).toEqual({ allowed: false, reasonKey: 'wrongSiteFailback' });

    expect(
      canInitiateLiveSwitch({
        direction: 'FAILOVER',
        effectiveEnabled: true,
        liveSwitchEnabled: true,
        activeSite: 'PRIMARY',
      }),
    ).toEqual({ allowed: true, reasonKey: null });
  });

  it('maps health/compliance tones and validates 5-field crons', () => {
    expect(drHealthTone('healthy')).toBe('ok');
    expect(drHealthTone('warning')).toBe('warn');
    expect(drHealthTone('critical')).toBe('crit');
    expect(drHealthTone('disabled')).toBe('unknown');

    expect(drComplianceTone('MET')).toBe('ok');
    expect(drComplianceTone('BREACHED')).toBe('crit');
    expect(drComplianceTone('UNKNOWN')).toBe('unknown');

    expect(isValidFiveFieldCron('*/5 * * * *')).toBe(true);
    expect(isValidFiveFieldCron('0 */6 * * *')).toBe(true);
    expect(isValidFiveFieldCron('invalid cron')).toBe(false);
  });
});
