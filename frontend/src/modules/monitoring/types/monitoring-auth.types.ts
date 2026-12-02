export type MonitoringMfaMethod = 'TOTP' | 'EMAIL_OTP' | 'SMS_OTP' | 'RECOVERY_CODE';

export interface MonitoringUser {
  readonly id: number;
  readonly username: string;
  readonly email: string;
  readonly fullName: string;
  readonly roles: readonly string[];
}

export interface MonitoringLoginResponse {
  readonly mfaRequired: boolean;
  readonly mfaChallengeToken?: string;
  readonly availableMfaMethods?: readonly MonitoringMfaMethod[];
  readonly maskedEmail?: string;
  readonly maskedPhone?: string;
  readonly devOtpCode?: string;
  readonly accessToken?: string;
  readonly refreshToken?: string;
  readonly expiresInSeconds?: number;
  readonly user?: MonitoringUser;
}

export interface MonitoringMfaChallenge {
  readonly mfaChallengeToken: string;
  readonly availableMethods: readonly MonitoringMfaMethod[];
  readonly maskedEmail?: string;
  readonly maskedPhone?: string;
  readonly devOtpCode?: string;
}

export type MonitoringLoginOutcome =
  | { readonly status: 'authenticated' }
  | { readonly status: 'forbidden' }
  | { readonly status: 'mfa_required'; readonly challenge: MonitoringMfaChallenge };
