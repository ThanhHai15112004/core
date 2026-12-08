import type { FeatureFlagSummary } from '../../services/admin-feature-flags.api';

export const ALL_FILTER = '__all__';
export const FLAG_KEY_REGEX = /^[a-z0-9][a-z0-9._-]*\.[a-z0-9._-]+$/i;

export type FlagScheduleState = 'always' | 'inWindow' | 'scheduled' | 'expired';

/** Tách chuỗi CSV thành danh sách giá trị sạch. */
export function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Chuyển chuỗi ISO sang định dạng `datetime-local`. */
export function toDateTimeLocal(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Chuyển giá trị `datetime-local` về ISO string hoặc null. */
export function fromDateTimeLocal(local: string): string | null {
  const trimmed = local.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Xác định trạng thái khung thời gian áp dụng của cờ. */
export function resolveScheduleState(flag: FeatureFlagSummary): FlagScheduleState {
  if (!flag.startsAt && !flag.endsAt) return 'always';
  if (flag.isExpired) return 'expired';
  if (flag.isCurrentlyInWindow) return 'inWindow';
  return 'scheduled';
}

/** Kiểm tra cờ có quy tắc rollout hoặc nhắm mục tiêu cụ thể không. */
export function hasTargetingRules(flag: FeatureFlagSummary): boolean {
  return (
    flag.rolloutPercentage < 100 ||
    flag.targetUserIds.length > 0 ||
    flag.targetRoles.length > 0 ||
    flag.targetOrganizationUnitIds.length > 0 ||
    Boolean(flag.startsAt || flag.endsAt)
  );
}

function formatStateField(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return value.length > 0 ? `[${value.join(', ')}]` : '[]';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

const TRACKED_DIFF_FIELDS = [
  'isEnabled',
  'rolloutPercentage',
  'status',
  'targetRoles',
  'targetUserIds',
  'targetOrganizationUnitIds',
  'startsAt',
  'endsAt',
] as const;

/** Tóm tắt thay đổi giữa trạng thái cũ và mới trong lịch sử cờ. */
export function formatFlagStateDiff(
  oldState: Record<string, unknown> | null,
  newState: Record<string, unknown>,
): string {
  if (!oldState) {
    return `isEnabled=${formatStateField(newState.isEnabled)} · rollout=${formatStateField(newState.rolloutPercentage)}%`;
  }
  const diffs: string[] = [];
  for (const field of TRACKED_DIFF_FIELDS) {
    const prev = formatStateField(oldState[field]);
    const next = formatStateField(newState[field]);
    if (prev !== next) {
      diffs.push(`${field}: ${prev} → ${next}`);
    }
  }
  if (diffs.length === 0) {
    return `isEnabled=${formatStateField(newState.isEnabled)} · rollout=${formatStateField(newState.rolloutPercentage)}%`;
  }
  return diffs.join(' · ');
}
