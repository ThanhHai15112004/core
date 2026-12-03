import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { MonitoringLoginPage } from './MonitoringLoginPage';

const loginMock = vi.fn();
const verifyMfaMock = vi.fn();
const pingHealthMock = vi.fn();

vi.mock('../../context/monitoring-auth-context', () => ({
  useMonitoringAuth: () => ({
    login: loginMock,
    verifyMfa: verifyMfaMock,
  }),
}));

vi.mock('../../services/monitoring.api', () => ({
  monitoringApi: {
    pingHealth: () => pingHealthMock(),
  },
}));

vi.mock('@core/i18n/index', () => ({
  useLocale: () => ({
    locale: 'vi',
    setLocale: vi.fn(),
    toggleLocale: vi.fn(),
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
  }),
}));

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <MonitoringLoginPage />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  pingHealthMock.mockResolvedValue({
    result: { status: 'ok', ready: true, live: true, uptime: 125, timestamp: '2026-12-03T07:00:00Z' },
    latencyMs: 12,
  });
});

afterEach(cleanup);

describe('MonitoringLoginPage', () => {
  it('hiển thị trạng thái gateway từ BE và báo lỗi khi bỏ trống thông tin', async () => {
    renderPage();

    expect(await screen.findAllByText('12 ms')).toHaveLength(2);
    expect(screen.getByText('2m 5s')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /mon\.auth\.submit/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('mon.auth.error.requiredFields');
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('gọi login và chuyển sang bước MFA khi BE yêu cầu MFA', async () => {
    loginMock.mockResolvedValueOnce({
      status: 'mfa_required',
      challenge: {
        mfaChallengeToken: 'mfa-tok-1',
        availableMethods: ['TOTP', 'EMAIL_OTP'],
        maskedEmail: 'su***@example.com',
      },
    });
    verifyMfaMock.mockResolvedValueOnce({ status: 'authenticated' });

    renderPage();

    fireEvent.change(screen.getByLabelText('mon.auth.identifierLabel'), {
      target: { value: 'superadmin' },
    });
    fireEvent.change(screen.getByLabelText('mon.auth.passwordLabel'), {
      target: { value: 'StrongPass1!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /mon\.auth\.submit/i }));

    await waitFor(() => expect(loginMock).toHaveBeenCalledWith('superadmin', 'StrongPass1!'));
    expect(await screen.findByText('mon.auth.mfaTitle')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('mon.auth.mfaCodeLabel'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /mon\.auth\.mfaVerify/i }));

    await waitFor(() =>
      expect(verifyMfaMock).toHaveBeenCalledWith({
        mfaChallengeToken: 'mfa-tok-1',
        method: 'TOTP',
        code: '123456',
      }),
    );
  });

  it('hiển thị lỗi từ chối quyền khi tài khoản không phải SUPER_ADMIN', async () => {
    loginMock.mockResolvedValueOnce({ status: 'forbidden' });

    renderPage();

    fireEvent.change(screen.getByLabelText('mon.auth.identifierLabel'), {
      target: { value: 'viewer' },
    });
    fireEvent.change(screen.getByLabelText('mon.auth.passwordLabel'), {
      target: { value: 'StrongPass1!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /mon\.auth\.submit/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('mon.auth.error.superAdminRequired');
  });
});
