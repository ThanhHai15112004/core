import type { MfaMethodType, MfaPolicyType } from '../../../auth/types/auth.types';

export const MFA_POLICY_OPTIONS: ReadonlyArray<{
  value: MfaPolicyType;
  labelKey: 'mfaOptional' | 'mfaRequiredAdmins' | 'mfaRequiredAll';
}> = [
  { value: 'OPTIONAL', labelKey: 'mfaOptional' },
  { value: 'REQUIRED_FOR_ADMINS', labelKey: 'mfaRequiredAdmins' },
  { value: 'REQUIRED_FOR_ALL', labelKey: 'mfaRequiredAll' },
];

export const MFA_METHOD_OPTIONS: readonly MfaMethodType[] = ['TOTP', 'EMAIL_OTP', 'SMS_OTP'];

export function parseCommaTokens(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function getAccessStatusBadgeClass(statusName: string): string {
  const key = statusName.trim().toUpperCase();
  if (key === 'ACTIVE' || key === 'SUCCESS' || key === 'COMPLETED') {
    return 'bg-pastel-mint-bg text-pastel-mint-fg';
  }
  if (key === 'DISABLED' || key === 'INACTIVE' || key === 'NOOP_DUPLICATE') {
    return 'bg-panel-2 text-muted';
  }
  if (key === 'PENDING' || key === 'CONFLICT' || key === 'DRY_RUN') {
    return 'bg-pastel-amber-bg text-pastel-amber-fg';
  }
  return 'bg-pastel-rose-bg text-pastel-rose-fg';
}
