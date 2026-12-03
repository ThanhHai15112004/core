import { describe, expect, it } from 'vitest';
import type {
  RuntimesOverviewDto,
  SidebarSummaryDto,
  SystemOverviewDto,
} from '../types/monitoring.types';
import {
  buildPlatformSignals,
  buildSidebarBadges,
  type MonitoringTranslateFn,
} from './sidebar-badges';

const mockT: MonitoringTranslateFn = (key, vars) => {
  if (!vars) return key;
  const suffix = Object.entries(vars)
    .map(([k, v]) => `${k}=${v}`)
    .join(',');
  return `${key}:${suffix}`;
};

function emptySummary(): SidebarSummaryDto {
  return {
    generatedAt: '2026-12-03T04:00:00.000Z',
    secrets: null,
    updates: null,
    packages: null,
    traffic: null,
    alerts: null,
    incidents: null,
    backups: null,
    dr: null,
    messaging: null,
    resilience: null,
    workers: null,
    scheduler: null,
    jobs: null,
    logs: null,
  };
}

describe('buildPlatformSignals', () => {
  it('returns null fields when summary or sub-sections are missing', () => {
    expect(buildPlatformSignals(undefined)).toEqual({
      totalSecrets: null,
      missingSecrets: null,
      upgradableCount: null,
      securityUpdateCount: null,
      errorPackages: null,
      warnPackages: null,
    });
  });

  it('maps secrets, updates, and packages counts from SidebarSummaryDto', () => {
    const signals = buildPlatformSignals({
      ...emptySummary(),
      secrets: { total: 12, missing: 3 },
      updates: { upgradableCount: 5, securityUpdateCount: 2 },
      packages: { errorCount: 1, warnCount: 4 },
    });

    expect(signals).toEqual({
      totalSecrets: 12,
      missingSecrets: 3,
      upgradableCount: 5,
      securityUpdateCount: 2,
      errorPackages: 1,
      warnPackages: 4,
    });
  });
});

describe('buildSidebarBadges', () => {
  it('merges badges across all sidebar sections preserving severity precedence', () => {
    const summary: SidebarSummaryDto = {
      ...emptySummary(),
      secrets: { total: 10, missing: 2 },
      updates: { upgradableCount: 3, securityUpdateCount: 1 },
      packages: { errorCount: 0, warnCount: 2 },
      traffic: {
        errorRatePercent: 6.5,
        errorRateWarnPercent: 1,
        errorRateCritPercent: 5,
        problemsCount: 2,
        hasCriticalProblem: true,
      },
      alerts: { total: 4, critical: 2, warning: 1, info: 1 },
      incidents: { openTotal: 5, openP1P2: 2, slaBreachedCount: 1 },
      backups: {
        healthStatus: 'warning',
        failedRecords24h: 0,
        latestDatabaseFailed: false,
        latestStorageFailed: false,
        stalePoliciesCount: 2,
      },
      dr: {
        effectiveEnabled: true,
        activeSwitchMode: 'LIVE',
        activeSite: 'PRIMARY',
        healthStatus: 'critical',
        rpoBreached: false,
        rtoBreached: false,
        drillOverdue: false,
      },
      messaging: {
        healthStatus: 'degraded',
        deadLetter: 4,
        balanceState: 'growing',
        requiredFailures: 0,
      },
      resilience: {
        status: 'warning',
        serviceCount: 4,
        openCircuits: 2,
        halfOpenCircuits: 1,
        activeRetryStorms: 1,
        hasCriticalStorm: false,
        errorRatePercent: 3.1,
      },
      workers: {
        healthStatus: 'degraded',
        noConsumerCount: 1,
        stalled: 2,
        failed: 3,
        ratesState: 'growing',
      },
      scheduler: {
        healthStatus: 'degraded',
        missedCount: 3,
        failedToday: 1,
        concentrationCount: 0,
      },
      jobs: {
        status: 'critical',
        stalled: 2,
        failedNow: 5,
        problemsCount: 1,
      },
      logs: {
        status: 'degraded',
        fatal: 0,
        errors: 9,
        hasDebugOverride: true,
      },
    };

    const overview = {
      healthMap: [
        {
          id: 'db',
          name: 'Database',
          category: 'infrastructure',
          status: 'warning',
          subtext: 'Slow pool',
          targetSection: 'database',
        },
      ],
      migrationStatus: {
        status: 'degraded',
        enabled: true,
        upToDate: false,
        applied: 10,
        pending: 2,
        tampered: 0,
      },
    } as unknown as SystemOverviewDto;

    const runtimes = {
      summary: { total: 4, healthy: 3, warnings: 0, down: 1 },
    } as unknown as RuntimesOverviewDto;

    const signals = buildPlatformSignals(summary);
    const badges = buildSidebarBadges({ overview, runtimes, summary, signals, t: mockT });

    expect(badges.incidents).toEqual({ tone: 'crit', text: 'mon.badge.slaBreach:count=1', tooltip: undefined });
    expect(badges.alerts).toEqual({ tone: 'crit', text: '2', tooltip: undefined });
    expect(badges.database).toEqual({ tone: 'warn', text: 'mon.badge.mig:count=2', tooltip: 'Slow pool' });
    expect(badges.backups).toEqual({ tone: 'crit', text: 'mon.badge.stale', tooltip: undefined });
    expect(badges.dr).toEqual({ tone: 'crit', text: 'mon.badge.drSwitching', tooltip: undefined });
    expect(badges.messaging).toEqual({ tone: 'crit', text: 'mon.badge.dlq:count=4', tooltip: undefined });
    expect(badges.runtimes).toEqual({ tone: 'crit', text: 'mon.badge.down:count=1', tooltip: undefined });
    expect(badges.traffic).toEqual({ tone: 'crit', text: 'mon.badge.err:count=2', tooltip: undefined });
    expect(badges.security).toEqual({ tone: 'warn', text: 'mon.badge.miss:count=2', tooltip: undefined });
    expect(badges.releases).toEqual({ tone: 'crit', text: 'mon.badge.sec:count=1', tooltip: undefined });
    expect(badges.resilience).toEqual({ tone: 'crit', text: 'mon.badge.cbOpen:count=2', tooltip: undefined });
    expect(badges.workers).toEqual({ tone: 'crit', text: 'mon.badge.noWorker:count=1', tooltip: undefined });
    expect(badges.scheduler).toEqual({ tone: 'crit', text: 'mon.badge.missed:count=3', tooltip: undefined });
    expect(badges.jobs).toEqual({ tone: 'crit', text: 'mon.badge.stalled:count=2', tooltip: undefined });
    expect(badges.logs).toEqual({ tone: 'crit', text: 'mon.badge.err:count=9', tooltip: undefined });
  });

  it('falls back to overview incidents and backupStatus when summary fields are null', () => {
    const overview = {
      healthMap: [],
      incidents: [{ id: '1', severity: 'critical', title: 'Outage', description: '', targetSection: 'incidents' }],
      backupStatus: {
        status: 'critical',
        lastBackupAt: null,
        lastStatus: 'failed',
        sizeBytes: null,
        provider: null,
        stale: true,
      },
    } as unknown as SystemOverviewDto;

    const badges = buildSidebarBadges({
      overview,
      runtimes: undefined,
      summary: undefined,
      signals: buildPlatformSignals(undefined),
      t: mockT,
    });

    expect(badges.incidents).toEqual({ tone: 'crit', text: '1', tooltip: undefined });
    expect(badges.backups).toEqual({ tone: 'crit', text: 'mon.badge.stale', tooltip: undefined });
  });

  it('handles lower-priority branches (p1p2/open incidents, ok resilience, debug logs override)', () => {
    const summary: SidebarSummaryDto = {
      ...emptySummary(),
      incidents: { openTotal: 3, openP1P2: 2, slaBreachedCount: 0 },
      resilience: {
        status: 'healthy',
        serviceCount: 3,
        openCircuits: 0,
        halfOpenCircuits: 0,
        activeRetryStorms: 0,
        hasCriticalStorm: false,
        errorRatePercent: 0,
      },
      logs: {
        status: 'streaming',
        fatal: 0,
        errors: 4,
        hasDebugOverride: true,
      },
    };

    const badges = buildSidebarBadges({
      overview: undefined,
      runtimes: undefined,
      summary,
      signals: buildPlatformSignals(summary),
      t: mockT,
    });

    expect(badges.incidents).toEqual({ tone: 'crit', text: 'mon.badge.p1p2:count=2', tooltip: undefined });
    expect(badges.resilience).toEqual({ tone: 'ok', text: 'mon.badge.cbClosed', tooltip: undefined });
    expect(badges.logs).toEqual({ tone: 'warn', text: 'mon.badge.debugLevel', tooltip: undefined });
  });
});
