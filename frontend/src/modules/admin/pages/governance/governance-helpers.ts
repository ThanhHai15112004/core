import type {
  VendorCategory,
  AssessmentApprovalStatus,
  ComplianceDueStatus,
  ComplianceRiskLevel,
  ControlCheckResult,
  DataClassificationLevel,
  EvidenceStatus,
} from '../../services/admin-governance.api';

export const ALL_FILTER = '__all__';

export const VENDOR_CATEGORIES: readonly VendorCategory[] = [
  'EMAIL',
  'SMS',
  'CLOUD',
  'PAYMENT',
  'AI',
  'OTHER',
];

/** Mục đang chờ xác nhận xóa ở tab tuân thủ */
export interface ComplianceDeleteTarget {
  kind: 'control' | 'evidence' | 'vendor' | 'assessment';
  id: number;
  label: string;
}

export type BadgeTone = 'ok' | 'warn' | 'crit' | 'info' | 'unknown';

export function severityTone(severity: string): BadgeTone {
  const s = severity.toUpperCase();
  if (s === 'CRITICAL' || s === 'HIGH') return 'crit';
  if (s === 'WARNING' || s === 'MEDIUM') return 'warn';
  if (s === 'INFO' || s === 'LOW') return 'info';
  return 'unknown';
}

export function classificationTone(level: DataClassificationLevel): BadgeTone {
  if (level === 'RESTRICTED') return 'crit';
  if (level === 'CONFIDENTIAL') return 'warn';
  if (level === 'INTERNAL') return 'info';
  return 'ok';
}

export function dueStatusTone(status: ComplianceDueStatus): BadgeTone {
  if (status === 'OVERDUE') return 'crit';
  if (status === 'DUE_SOON') return 'warn';
  if (status === 'ON_TRACK') return 'ok';
  return 'unknown';
}

export function checkResultTone(result: ControlCheckResult | null | undefined): BadgeTone {
  if (result === 'PASS') return 'ok';
  if (result === 'PARTIAL') return 'warn';
  if (result === 'FAIL') return 'crit';
  return 'unknown';
}

export function evidenceStatusTone(status: EvidenceStatus): BadgeTone {
  if (status === 'VALID') return 'ok';
  if (status === 'EXPIRED') return 'warn';
  return 'crit';
}

export function riskLevelTone(level: ComplianceRiskLevel): BadgeTone {
  if (level === 'CRITICAL' || level === 'HIGH') return 'crit';
  if (level === 'MEDIUM') return 'warn';
  return 'ok';
}

export function approvalStatusTone(status: AssessmentApprovalStatus): BadgeTone {
  if (status === 'APPROVED') return 'ok';
  if (status === 'CONDITIONAL' || status === 'PENDING') return 'warn';
  return 'crit';
}

export function dsarStatusTone(status: number, statusName: string): BadgeTone {
  const upper = statusName.toUpperCase();
  if (status === 4 || upper === 'COMPLETED') return 'ok';
  if (status === 6 || status === 7 || upper === 'REJECTED' || upper === 'BLOCKED_LEGAL_HOLD') {
    return 'crit';
  }
  if (status === 2 || status === 5 || upper.includes('PENDING') || upper.includes('PARTIAL')) {
    return 'warn';
  }
  if (status === 3 || upper === 'APPROVED') return 'info';
  return 'unknown';
}

export function legalHoldStatusTone(holdStatus: number, statusName: string): BadgeTone {
  const upper = statusName.toUpperCase();
  if (holdStatus === 1 || upper === 'ACTIVE') return 'warn';
  if (holdStatus === 2 || upper === 'RELEASED') return 'ok';
  return 'unknown';
}

export function extractDsarDownloadToken(downloadUrl: string | null): string | null {
  if (!downloadUrl) return null;
  const parts = downloadUrl.split('/').filter(Boolean);
  const last = parts[parts.length - 1];
  return last ? decodeURIComponent(last) : null;
}

export function parseCsvTokens(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function translateEnumLabel(
  t: (key: string, params?: Record<string, string | number>) => string,
  group: string,
  value: string | null | undefined,
): string {
  if (!value) return t('admin.governance.common.none');
  const key = `admin.governance.${group}.${value}`;
  const translated = t(key);
  return translated === key ? value : translated;
}
