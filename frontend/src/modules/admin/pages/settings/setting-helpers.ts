import type { SystemSettingSummary } from '../../../settings/types/settings.types';

export const SETTING_ENVIRONMENTS: readonly string[] = [
  'GLOBAL',
  'development',
  'staging',
  'production',
];

export const SETTING_VALUE_TYPES: ReadonlyArray<{
  code: 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'JSON';
  label: string;
}> = [
  { code: 'TEXT', label: 'TEXT' },
  { code: 'NUMBER', label: 'NUMBER' },
  { code: 'BOOLEAN', label: 'BOOLEAN' },
  { code: 'JSON', label: 'JSON' },
];

export function formatSettingValuePreview(value: unknown, isSensitive = false): string {
  if (isSensitive) return '••••••••';
  if (value === undefined || value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

export function serializeEditableSetting(value: unknown, typeName: SystemSettingSummary['valueTypeName']): string {
  if (value === undefined || value === null) return '';
  if (typeName === 'JSON' && typeof value === 'object') {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

export function parseSubmittedSetting(
  raw: unknown,
  typeName: SystemSettingSummary['valueTypeName'],
): unknown {
  if (typeName === 'BOOLEAN') {
    if (typeof raw === 'boolean') return raw;
    return String(raw).toLowerCase() === 'true';
  }
  if (typeName === 'NUMBER') {
    return Number(raw);
  }
  if (typeName === 'JSON') {
    if (typeof raw === 'object' && raw !== null) return raw;
    return JSON.parse(String(raw));
  }
  return String(raw ?? '');
}
