import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from '@core/router';
import { MonitoringRouter } from './MonitoringRouter';

vi.mock('./shell/MonitoringShell', () => ({
  MonitoringShell: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="monitoring-shell">{children}</div>
  ),
}));

vi.mock('./pages/overview/OverviewPage', () => ({
  OverviewPage: () => <LocationSpy label="page:overview" />,
}));
vi.mock('./pages/jobs/JobsPage', () => ({
  JobsPage: () => <LocationSpy label="page:jobs" />,
}));
vi.mock('./pages/traffic/TrafficPage', () => ({
  TrafficPage: () => <LocationSpy label="page:traffic" />,
}));
vi.mock('./pages/runtimes/RuntimesPage', () => ({
  RuntimesPage: () => <LocationSpy label="page:runtimes" />,
}));

function LocationSpy({ label }: { label: string }) {
  const { pathname, search } = useLocation();
  return (
    <div data-testid="route-view">
      <span>{label}</span>
      <span data-testid="location-full">{`${pathname}${search}`}</span>
    </div>
  );
}

function renderMonitoringAt(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/monitoring/*" element={<MonitoringRouter />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe('MonitoringRouter (react-router-dom)', () => {
  it('renders dedicated page lazily for matching URL route (/monitoring/jobs)', async () => {
    renderMonitoringAt('/monitoring/jobs?status=failed');
    expect(await screen.findByText('page:jobs')).toBeTruthy();
    expect(screen.getByTestId('location-full').textContent).toBe('/monitoring/jobs?status=failed');
  });

  it('supports wildcard subpaths under runtimes (/monitoring/runtimes/api)', async () => {
    renderMonitoringAt('/monitoring/runtimes/api');
    expect(await screen.findByText('page:runtimes')).toBeTruthy();
    expect(screen.getByTestId('location-full').textContent).toBe('/monitoring/runtimes/api');
  });

  it('redirects legacy alias preserving query string (/monitoring/http-traffic?range=1h)', async () => {
    renderMonitoringAt('/monitoring/http-traffic?range=1h');
    expect(await screen.findByText('page:traffic')).toBeTruthy();
    expect(screen.getByTestId('location-full').textContent).toBe('/monitoring/traffic?range=1h');
  });

  it('redirects /monitoring/overview and unknown routes back to /monitoring', async () => {
    renderMonitoringAt('/monitoring/overview');
    expect(await screen.findByText('page:overview')).toBeTruthy();
    expect(screen.getByTestId('location-full').textContent).toBe('/monitoring');

    cleanup();
    renderMonitoringAt('/monitoring/does-not-exist');
    expect(await screen.findByText('page:overview')).toBeTruthy();
    expect(screen.getByTestId('location-full').textContent).toBe('/monitoring');
  });
});
