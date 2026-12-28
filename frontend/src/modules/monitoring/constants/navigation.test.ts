import { describe, expect, it } from 'vitest';
import { MONITORING_MODULES } from '@core/hooks/useActiveModules';
import {
  LEGACY_SECTION_ALIAS,
  MONITORING_GROUPS,
  MONITORING_PAGES,
  getMonitoringPageDef,
  getMonitoringPagePath,
  resolveMonitoringPage,
} from './navigation';

describe('monitoring navigation registry', () => {
  it('registers 22 unique flat pages mapped to valid sidebar groups', () => {
    const groupIds = new Set(MONITORING_GROUPS.map((g) => g.id));
    const pageIds = new Set(MONITORING_PAGES.map((p) => p.id));

    expect(MONITORING_PAGES).toHaveLength(22);
    expect(pageIds.size).toBe(22);
    for (const page of MONITORING_PAGES) {
      expect(groupIds.has(page.group)).toBe(true);
      expect(getMonitoringPageDef(page.id).id).toBe(page.id);
    }
  });

  it('resolves direct page ids, subpaths, and backend legacy targetSection aliases', () => {
    expect(resolveMonitoringPage('database')).toBe('database');
    expect(resolveMonitoringPage('/logs?level=error')).toBe('logs');
    expect(resolveMonitoringPage('runtimes/api')).toBe('runtimes');

    expect(resolveMonitoringPage('http-traffic')).toBe('traffic');
    expect(resolveMonitoringPage('metrics-alerts')).toBe('alerts');
    expect(resolveMonitoringPage('http-client')).toBe('resilience');
    expect(resolveMonitoringPage('worker')).toBe('workers');
    expect(resolveMonitoringPage('packages')).toBe('releases');
    expect(resolveMonitoringPage('secrets')).toBe('security');

    expect(resolveMonitoringPage('')).toBe('overview');
    expect(resolveMonitoringPage(null)).toBe('overview');
    expect(resolveMonitoringPage('non-existent-route')).toBe('overview');
  });

  it('covers exactly the modules of the monitoring group, and keeps health always visible', () => {
    const pageModules = new Set(MONITORING_PAGES.flatMap((page) => page.modules));
    expect([...pageModules].sort()).toEqual([...MONITORING_MODULES].sort());
    expect(getMonitoringPageDef('health').modules).toEqual([]);
  });

  it('builds canonical URL paths and exposes legacy alias mappings', () => {
    expect(getMonitoringPagePath('overview')).toBe('/monitoring');
    expect(getMonitoringPagePath('jobs')).toBe('/monitoring/jobs');
    expect(getMonitoringPagePath('incidents')).toBe('/monitoring/incidents');
    expect(LEGACY_SECTION_ALIAS['http-traffic']).toBe('traffic');
    expect(LEGACY_SECTION_ALIAS['metrics-alerts']).toBe('alerts');
  });
});
