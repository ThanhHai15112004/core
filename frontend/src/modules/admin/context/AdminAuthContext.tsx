import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@core/router';
import {
  clearStoredAuthTokens,
  fetchApi,
  getStoredAccessToken,
  getStoredRefreshToken,
  IAM_AUTH_CHANGED_EVENT,
  setStoredAuthTokens,
} from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import type {
  AuthenticatedUserProfile,
  LoginResponseData,
  MfaMethodType,
} from '../../auth/types/auth.types';
import { ADMIN_LOGIN_PATH, SUPER_ADMIN_ROLES } from '../constants/admin.constants';
import {
  AdminAuthContext,
  type AdminAuthContextValue,
  type AdminAuthStatus,
  type AdminLoginOutcome,
} from './admin-auth-context';

function checkIsSuperAdmin(user: AuthenticatedUserProfile | null): boolean {
  if (!user) return false;
  if (user.roles.some((r) => SUPER_ADMIN_ROLES.has(r.trim().toLowerCase()))) return true;
  return user.permissions.includes('*');
}

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const routerNavigate = useNavigate();
  const navigateRef = useRef(routerNavigate);
  useEffect(() => {
    navigateRef.current = routerNavigate;
  }, [routerNavigate]);

  const [status, setStatus] = useState<AdminAuthStatus>(() =>
    getStoredAccessToken() || getStoredRefreshToken() ? 'checking' : 'unauthenticated',
  );
  const [user, setUser] = useState<AuthenticatedUserProfile | null>(null);

  const resetSession = useCallback(
    (redirectToLogin = false) => {
      clearStoredAuthTokens();
      queryClient.clear();
      setUser(null);
      setStatus('unauthenticated');
      if (redirectToLogin) {
        navigateRef.current(ADMIN_LOGIN_PATH, { replace: true });
      }
    },
    [queryClient],
  );

  const fetchMe = useCallback(async (): Promise<AuthenticatedUserProfile> => {
    return fetchApi<AuthenticatedUserProfile>(API_ROUTES.AUTH.ME);
  }, []);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      if (!getStoredAccessToken() && !getStoredRefreshToken()) {
        if (active) {
          setUser(null);
          setStatus('unauthenticated');
        }
        return;
      }

      try {
        const me = await fetchMe();
        if (!active) return;
        setUser(me);
        setStatus('authenticated');
      } catch {
        if (!active) return;
        resetSession(false);
      }
    };

    void bootstrap();

    const handleAuthChange = () => {
      if (!getStoredAccessToken() && !getStoredRefreshToken()) {
        setUser(null);
        setStatus('unauthenticated');
      }
    };

    window.addEventListener(IAM_AUTH_CHANGED_EVENT, handleAuthChange);
    return () => {
      active = false;
      window.removeEventListener(IAM_AUTH_CHANGED_EVENT, handleAuthChange);
    };
  }, [fetchMe, resetSession]);

  const finalizeAuth = useCallback(
    async (res: LoginResponseData): Promise<AdminLoginOutcome> => {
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
        throw new Error('Missing access token');
      }

      setStoredAuthTokens(res.accessToken, res.refreshToken);
      const profile = res.user ?? (await fetchMe());
      setUser(profile);
      setStatus('authenticated');
      return { status: 'authenticated', user: profile };
    },
    [fetchMe],
  );

  const login = useCallback(
    async (identifier: string, password: string): Promise<AdminLoginOutcome> => {
      const res = await fetchApi<LoginResponseData>(API_ROUTES.AUTH.LOGIN, {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      return finalizeAuth(res);
    },
    [finalizeAuth],
  );

  const verifyMfa = useCallback(
    async (challengeToken: string, method: MfaMethodType, code: string): Promise<AuthenticatedUserProfile> => {
      const res = await fetchApi<LoginResponseData>(API_ROUTES.AUTH.MFA_VERIFY, {
        method: 'POST',
        body: JSON.stringify({ mfaChallengeToken: challengeToken, method, code: code.trim() }),
      });
      const outcome = await finalizeAuth(res);
      if (outcome.status !== 'authenticated') {
        throw new Error('MFA verification incomplete');
      }
      return outcome.user;
    },
    [finalizeAuth],
  );

  const logout = useCallback(async () => {
    try {
      await fetchApi(API_ROUTES.AUTH.LOGOUT, { method: 'POST' });
    } catch {
      /* bỏ qua lỗi thu hồi phía server khi token đã hết hạn */
    } finally {
      resetSession(true);
    }
  }, [resetSession]);

  const refreshUser = useCallback(async () => {
    const me = await fetchMe();
    setUser(me);
  }, [fetchMe]);

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.permissions.includes('*')) return true;
      return user.permissions.includes(permission);
    },
    [user],
  );

  const isSuperAdmin = useMemo(() => checkIsSuperAdmin(user), [user]);

  const hasAnyPermission = useCallback(
    (permissions: readonly string[]) => {
      if (isSuperAdmin) return true;
      if (permissions.length === 0) return true;
      return permissions.some(hasPermission);
    },
    [hasPermission, isSuperAdmin],
  );

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      status,
      user,
      isSuperAdmin,
      hasPermission,
      hasAnyPermission,
      login,
      verifyMfa,
      logout,
      refreshUser,
    }),
    [
      status,
      user,
      isSuperAdmin,
      hasPermission,
      hasAnyPermission,
      login,
      verifyMfa,
      logout,
      refreshUser,
    ],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
};
