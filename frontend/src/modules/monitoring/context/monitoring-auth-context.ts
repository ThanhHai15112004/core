import { createContext, useContext } from 'react';
import type {
  MonitoringLoginOutcome,
  MonitoringMfaMethod,
  MonitoringUser,
} from '../types/monitoring-auth.types';

export type MonitoringAuthStatus = 'checking' | 'authenticated' | 'unauthenticated';

export interface MonitoringAuthContextValue {
  readonly status: MonitoringAuthStatus;
  readonly user: MonitoringUser | null;
  readonly login: (identifier: string, password: string) => Promise<MonitoringLoginOutcome>;
  readonly verifyMfa: (payload: {
    mfaChallengeToken: string;
    method: MonitoringMfaMethod;
    code: string;
  }) => Promise<MonitoringLoginOutcome>;
  readonly logout: () => Promise<void>;
}

export const MonitoringAuthContext = createContext<MonitoringAuthContextValue | null>(null);

export function useMonitoringAuth(): MonitoringAuthContextValue {
  const ctx = useContext(MonitoringAuthContext);
  if (!ctx) {
    throw new Error('useMonitoringAuth must be used within MonitoringAuthProvider');
  }
  return ctx;
}
