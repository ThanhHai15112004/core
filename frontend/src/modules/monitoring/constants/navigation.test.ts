import { describe, expect, it } from 'vitest';
import {
  MONITORING_GROUPS,
  MONITORING_PAGES,
  getMonitoringPageDef,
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
});
