export const ALL_FILTER = '__all__';
export const SEQUENCE_KEY_REGEX = /^[a-z0-9][a-z0-9._-]*\.[a-z0-9._-]+$/i;
export const LOCALE_CODE_REGEX = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})?$/;
export const UTC_OFFSET_REGEX = /^[+-]\d{2}:\d{2}$/;

export const SEQUENCE_DATE_FORMATS = [
  { code: 0, name: 'NONE' },
  { code: 1, name: 'YYYY' },
  { code: 2, name: 'YY' },
  { code: 3, name: 'YYYYMM' },
  { code: 4, name: 'YYMM' },
  { code: 5, name: 'YYYYMMDD' },
  { code: 6, name: 'YYMMDD' },
] as const;

export const SEQUENCE_RESET_POLICIES = [
  { code: 1, name: 'NEVER' },
  { code: 2, name: 'YEARLY' },
  { code: 3, name: 'MONTHLY' },
  { code: 4, name: 'DAILY' },
] as const;

/** Chuyển chuỗi `±HH:mm` sang tổng số phút chênh lệch UTC (hoặc null nếu sai định dạng). */
export function parseUtcOffsetMinutes(offset: string): number | null {
  const trimmed = offset.trim();
  if (!UTC_OFFSET_REGEX.test(trimmed)) return null;
  const sign = trimmed[0] === '-' ? -1 : 1;
  const hours = Number(trimmed.slice(1, 3));
  const minutes = Number(trimmed.slice(4, 6));
  if (hours > 14 || minutes > 59) return null;
  return sign * (hours * 60 + minutes);
}

function formatStateVal(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return String(val);
}

const SEQUENCE_DIFF_FIELDS = [
  'prefix',
  'suffix',
  'separator',
  'dateFormat',
  'templatePattern',
  'paddingLength',
  'startValue',
  'step',
  'resetPolicy',
  'scopeByUnit',
  'timezone',
  'status',
] as const;

/** Tóm tắt sự thay đổi cấu hình quy tắc sinh mã trong lịch sử. */
export function formatSequenceHistoryDiff(
  oldState: Record<string, unknown> | null,
  newState: Record<string, unknown>,
): string {
  if (!oldState) {
    return `template=${formatStateVal(newState.templatePattern)} · step=${formatStateVal(newState.step)}`;
  }
  const diffs: string[] = [];
  for (const field of SEQUENCE_DIFF_FIELDS) {
    const prev = formatStateVal(oldState[field]);
    const next = formatStateVal(newState[field]);
    if (prev !== next) {
      diffs.push(`${field}: ${prev} → ${next}`);
    }
  }
  return diffs.length > 0 ? diffs.join(' · ') : `status=${formatStateVal(newState.status)}`;
}
