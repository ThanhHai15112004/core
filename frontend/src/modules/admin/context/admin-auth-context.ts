import { createContext, useContext } from 'react';
import type { AuthenticatedUserProfile, MfaMethodType } from '../../auth/types/auth.types';

export type AdminAuthStatus = 'checking' | 'authenticated' | 'unauthenticated';

export interface AdminMfaChallenge {
  mfaChallengeToken: string;
  availableMethods: MfaMethodType[];
  maskedEmail?: string;
  maskedPhone?: string;
  devOtpCode?: string;
}

export type AdminLoginOutcome =
  | { status: 'authenticated'; user: AuthenticatedUserProfile }
  | { status: 'mfa_required'; challenge: AdminMfaChallenge };

export interface AdminAuthContextValue {
  status: AdminAuthStatus;
  user: AuthenticatedUserProfile | null;
  isSuperAdmin: boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: readonly string[]) => boolean;
  login: (identifier: string, password: string) => Promise<AdminLoginOutcome>;
  verifyMfa: (challengeToken: string, method: MfaMethodType, code: string) => Promise<AuthenticatedUserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider');
  return ctx;
}
