import { ADMIN_ACCENT_STORAGE_KEY, ADMIN_THEME_STORAGE_KEY } from '@core/theme';

export const ADMIN_BASE_PATH = '/admin';
export const ADMIN_LOGIN_PATH = '/admin/login';
export const ADMIN_MONITORING_PATH = '/monitoring';
export const ADMIN_MODULES_PATH = '/admin/settings/modules';

export const ADMIN_STORAGE_KEYS = {
  theme: ADMIN_THEME_STORAGE_KEY,
  accent: ADMIN_ACCENT_STORAGE_KEY,
} as const;

export const SUPER_ADMIN_ROLES = new Set(['super_admin', 'superadmin']);
