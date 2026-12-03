import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@core/router';
import {
  isMonitoringAuthorizedUser,
  MONITORING_AUTH_EXPIRED_EVENT,
  MONITORING_LOGIN_PATH,
  MONITORING_STORAGE_KEYS,
} from '../constants/monitoring.constants';
import { monitoringAuthApi } from '../services/monitoring-auth.api';
import {
  clearMonitoringAuthTokens,
  getMonitoringAccessToken,
  getMonitoringRefreshToken,
  setMonitoringAuthTokens,
} from '../services/monitoring-http';
import type {
  MonitoringLoginOutcome,
  MonitoringLoginResponse,
  MonitoringMfaMethod,
  MonitoringUser,
} from '../types/monitoring-auth.types';
import {
  MonitoringAuthContext,
  type MonitoringAuthContextValue,
  type MonitoringAuthStatus,
} from './monitoring-auth-context';

export const MonitoringAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const routerNavigate = useNavigate();
  const navigateRef = useRef(routerNavigate);
  useEffect(() => {
    navigateRef.current = routerNavigate;
  }, [routerNavigate]);
  const [status, setStatus] = useState<MonitoringAuthStatus>(() =>
    getMonitoringAccessToken() || getMonitoringRefreshToken() ? 'checking' : 'unauthenticated',
  );
  const [user, setUser] = useState<MonitoringUser | null>(null);

  const resetToUnauthenticated = useCallback(
    (redirectToLogin = false) => {
      clearMonitoringAuthTokens();
      queryClient.clear();
      setUser(null);
      setStatus('unauthenticated');
      if (redirectToLogin) {
        navigateRef.current(MONITORING_LOGIN_PATH, { replace: true });
      }
    },
    [queryClient],
  );

  useEffect(() => {
    let active = true;

    const bootstrapSession = async () => {
      if (!getMonitoringAccessToken() && !getMonitoringRefreshToken()) {
        if (active) {
          setUser(null);
          setStatus('unauthenticated');
        }
        return;
      }

      try {
        const me = await monitoringAuthApi.getMe();
        if (!active) return;

        if (!isMonitoringAuthorizedUser(me.roles)) {
          await monitoringAuthApi.logout().catch(() => undefined);
          resetToUnauthenticated(false);
          return;
        }

        setUser(me);
        setStatus('authenticated');
      } catch {
        if (!active) return;
        resetToUnauthenticated(false);
      }
    };

    void bootstrapSession();

    const handleExpired = () => {
      resetToUnauthenticated(true);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === MONITORING_STORAGE_KEYS.accessToken && !event.newValue) {
        resetToUnauthenticated(true);
      }
    };

    window.addEventListener(MONITORING_AUTH_EXPIRED_EVENT, handleExpired);
    window.addEventListener('storage', handleStorage);
    return () => {
      active = false;
      window.removeEventListener(MONITORING_AUTH_EXPIRED_EVENT, handleExpired);
      window.removeEventListener('storage', handleStorage);
    };
  }, [resetToUnauthenticated]);

  const finalizeAuthResponse = useCallback(
    async (res: MonitoringLoginResponse): Promise<MonitoringLoginOutcome> => {
      if (res.mfaRequired && res.mfaChallengeToken) {
        return {
          status: 'mfa_required',
          challenge: {
            mfaChallengeToken: res.mfaChallengeToken,
            availableMethods: res.availableMfaMethods ?? ['TOTP'],
            maskedEmail: res.maskedEmail,
            maskedPhone: res.maskedPhone,
            devOtpCode: res.devOtpCode,
          },
        };
      }

      if (!res.accessToken) {
        throw new Error('Authentication response missing access token');
      }

      const resolvedUser = res.user ?? (await monitoringAuthApi.getMe(res.accessToken));
      if (!isMonitoringAuthorizedUser(resolvedUser.roles)) {
        await monitoringAuthApi.logout(res.accessToken).catch(() => undefined);
        clearMonitoringAuthTokens();
        return { status: 'forbidden' };
      }

      setMonitoringAuthTokens(res.accessToken, res.refreshToken);
      queryClient.clear();
      setUser(resolvedUser);
      setStatus('authenticated');
      return { status: 'authenticated' };
    },
    [queryClient],
  );

  const login = useCallback(
    async (identifier: string, password: string): Promise<MonitoringLoginOutcome> => {
      const res = await monitoringAuthApi.login({ identifier, password });
      return finalizeAuthResponse(res);
    },
    [finalizeAuthResponse],
  );

  const verifyMfa = useCallback(
    async (payload: {
      mfaChallengeToken: string;
      method: MonitoringMfaMethod;
      code: string;
    }): Promise<MonitoringLoginOutcome> => {
      const res = await monitoringAuthApi.verifyMfa(payload);
      return finalizeAuthResponse(res);
    },
    [finalizeAuthResponse],
  );

  const logout = useCallback(async () => {
    const token = getMonitoringAccessToken();
    if (token) {
      await monitoringAuthApi.logout(token).catch(() => undefined);
    }
    resetToUnauthenticated(true);
  }, [resetToUnauthenticated]);

  const value = useMemo<MonitoringAuthContextValue>(
    () => ({
      status,
      user,
      login,
      verifyMfa,
      logout,
    }),
    [status, user, login, verifyMfa, logout],
  );

  return <MonitoringAuthContext.Provider value={value}>{children}</MonitoringAuthContext.Provider>;
};
