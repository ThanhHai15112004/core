import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import type {
  MonitoringLoginResponse,
  MonitoringMfaMethod,
  MonitoringUser,
} from '../types/monitoring-auth.types';
import { monitoringFetchApi } from './monitoring-http';

export const monitoringAuthApi = {
  login: (payload: { identifier: string; password: string }) =>
    monitoringFetchApi<MonitoringLoginResponse>(MONITORING_API_PATHS.AUTH.LOGIN, {
      method: 'POST',
      public: true,
      body: JSON.stringify({
        identifier: payload.identifier,
        password: payload.password,
        deviceName: 'Core Ops Monitoring Console',
      }),
    }),

  verifyMfa: (payload: {
    mfaChallengeToken: string;
    method: MonitoringMfaMethod;
    code: string;
  }) =>
    monitoringFetchApi<MonitoringLoginResponse>(MONITORING_API_PATHS.AUTH.MFA_VERIFY, {
      method: 'POST',
      public: true,
      body: JSON.stringify(payload),
    }),

  getMe: (accessTokenOverride?: string) =>
    monitoringFetchApi<MonitoringUser>(MONITORING_API_PATHS.AUTH.ME, {
      ...(accessTokenOverride
        ? { headers: { Authorization: `Bearer ${accessTokenOverride}` } }
        : {}),
    }),

  logout: (accessTokenOverride?: string) =>
    monitoringFetchApi<{ loggedOut: boolean }>(MONITORING_API_PATHS.AUTH.LOGOUT, {
      method: 'POST',
      body: JSON.stringify({}),
      ...(accessTokenOverride
        ? { headers: { Authorization: `Bearer ${accessTokenOverride}` } }
        : {}),
    }),
};
