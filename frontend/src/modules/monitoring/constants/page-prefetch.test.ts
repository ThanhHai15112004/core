import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { resolveTimeRange } from '@core/data';
import { OVERVIEW_RANGES } from './navigation';
import {
  SIDEBAR_PREFETCH_DELAY_MS,
  cancelMonitoringPagePrefetch,
  scheduleMonitoringPagePrefetch,
} from './page-prefetch';
import { MONITORING_KEYS } from '../context/monitoring-context';
import { PERFORMANCE_KEYS } from '../services/performance.api';
import { TRAFFIC_KEYS } from '../services/traffic.api';

afterEach(() => {
  cancelMonitoringPagePrefetch();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Monitoring query unification & sidebar prefetch', () => {
  it('shares identical React Query keys between Overview, Traffic, and Performance', () => {
    expect(MONITORING_KEYS.trafficSummary('1h', false)).toEqual(TRAFFIC_KEYS.summary('1h', false));
    expect(MONITORING_KEYS.trafficSeries('15m', 'requests', true)).toEqual(
      TRAFFIC_KEYS.timeseries('15m', 'requests', true),
    );
    expect(MONITORING_KEYS.slowEndpoints('1h', false)).toEqual(
      TRAFFIC_KEYS.endpoints('1h', 'p95', false),
    );
    expect(MONITORING_KEYS.perfOverview('1h')).toEqual(PERFORMANCE_KEYS.overview('1h'));
  });

  it('clamps unsupported global time ranges to the nearest allowed page range', () => {
    expect(resolveTimeRange('1h', OVERVIEW_RANGES)).toBe('1h');
    expect(resolveTimeRange('5m', OVERVIEW_RANGES)).toBe('15m');
    expect(resolveTimeRange('7d', OVERVIEW_RANGES)).toBe('24h');
  });

  it('debounces sidebar hover prefetch and cancels cleanly before timer fires', async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    const prefetchSpy = vi.spyOn(queryClient, 'prefetchQuery').mockResolvedValue(undefined);

    scheduleMonitoringPagePrefetch(queryClient, 'traffic', {
      range: '1h',
      includeInternal: false,
    });
    vi.advanceTimersByTime(SIDEBAR_PREFETCH_DELAY_MS - 30);
    cancelMonitoringPagePrefetch();
    await vi.runAllTimersAsync();
    expect(prefetchSpy).not.toHaveBeenCalled();

    scheduleMonitoringPagePrefetch(queryClient, 'traffic', {
      range: '1h',
      includeInternal: false,
    });
    await vi.advanceTimersByTimeAsync(SIDEBAR_PREFETCH_DELAY_MS);
    expect(prefetchSpy).toHaveBeenCalledTimes(1);
    expect(prefetchSpy.mock.calls[0]?.[0].queryKey).toEqual(TRAFFIC_KEYS.summary('1h', false));
  });
});
