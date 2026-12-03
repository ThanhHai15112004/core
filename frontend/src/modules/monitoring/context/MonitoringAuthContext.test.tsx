import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Link, MemoryRouter, useLocation } from '@core/router';
import { MonitoringAuthProvider } from './MonitoringAuthContext';
import { useMonitoringAuth } from './monitoring-auth-context';
import { monitoringAuthApi } from '../services/monitoring-auth.api';

vi.mock('../services/monitoring-http', () => ({
  getMonitoringAccessToken: vi.fn(() => 'test-access-token'),
  getMonitoringRefreshToken: vi.fn(() => null),
  setMonitoringAuthTokens: vi.fn(),
  clearMonitoringAuthTokens: vi.fn(),
}));

vi.mock('../services/monitoring-auth.api', () => ({
  monitoringAuthApi: {
    getMe: vi.fn(async () => ({
      id: 1,
      username: 'superadmin',
      email: 'superadmin@core.local',
      fullName: 'Super Admin',
      roles: ['super_admin'],
    })),
    login: vi.fn(),
    verifyMfa: vi.fn(),
    logout: vi.fn(async () => undefined),
  },
}));

const ProbeConsumer: React.FC = () => {
  const { status } = useMonitoringAuth();
  const { pathname } = useLocation();
  return (
    <div>
      <span data-testid="auth-status">{status}</span>
      <span data-testid="current-path">{pathname}</span>
      <Link to="/monitoring/jobs">go-jobs</Link>
      <Link to="/monitoring/logs">go-logs</Link>
    </div>
  );
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MonitoringAuthContext navigation stability', () => {
  it('calls GET /auth/me only once even across multiple route transitions', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <MemoryRouter initialEntries={['/monitoring']}>
        <QueryClientProvider client={queryClient}>
          <MonitoringAuthProvider>
            <ProbeConsumer />
          </MonitoringAuthProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status').textContent).toBe('authenticated');
    });

    fireEvent.click(screen.getByText('go-jobs'));
    expect(screen.getByTestId('current-path').textContent).toBe('/monitoring/jobs');

    fireEvent.click(screen.getByText('go-logs'));
    expect(screen.getByTestId('current-path').textContent).toBe('/monitoring/logs');

    expect(monitoringAuthApi.getMe).toHaveBeenCalledTimes(1);
  });
});
