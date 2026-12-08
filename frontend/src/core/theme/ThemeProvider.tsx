import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ThemeContext,
  isTheme,
  isThemeAccent,
  type Theme,
  type ThemeAccent,
  type ThemeSurface,
} from './theme-context';
import {
  ADMIN_ACCENT_STORAGE_KEY,
  DEFAULT_ADMIN_ACCENT,
  DEFAULT_SYSTEM_THEME,
  SYSTEM_THEME_CONFIG,
  SYSTEM_THEME_STORAGE_KEY,
} from './theme.config';

interface ThemeProviderProps {
  children: React.ReactNode;
  /** Khoá localStorage lưu lựa chọn sáng/tối của người dùng. */
  storageKey?: string;
  /** Theme khi người dùng chưa chọn; `system` = theo `prefers-color-scheme`. */
  defaultTheme?: Theme | 'system';
  /** Bề mặt token CSS (`monitoring` = mặc định cũ; `admin` = Minimalist Bento). */
  surface?: ThemeSurface;
  /** Khoá localStorage lưu bảng màu nhấn của Admin. */
  accentStorageKey?: string;
  /** Bảng màu nhấn mặc định cho bề mặt Admin. */
  defaultAccent?: ThemeAccent;
}

function readStored<T extends string>(key: string, guard: (v: unknown) => v is T): T | null {
  try {
    const v = localStorage.getItem(key);
    return guard(v) ? v : null;
  } catch {
    return null;
  }
}

function applyTheme(theme: Theme, surface: ThemeSurface, accent: ThemeAccent): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.surface = surface;
  root.dataset.accent = accent;
  const palette = SYSTEM_THEME_CONFIG[theme];
  root.style.setProperty('--theme-primary', palette.primary);
  root.style.setProperty('--theme-primary-hover', palette.primaryHover);
  root.style.setProperty('--theme-primary-light', palette.primaryLight);
  root.style.setProperty('--theme-secondary', palette.secondary);
  root.style.setProperty('--theme-secondary-light', palette.secondaryLight);
  root.style.setProperty('--theme-accent', palette.accent);
  root.style.setProperty('--theme-accent-light', palette.accentLight);
  root.style.setProperty('--theme-bg', palette.background);
  root.style.setProperty('--theme-surface', palette.surface);
  root.style.setProperty('--theme-surface-elevated', palette.surfaceElevated);
  root.style.setProperty('--theme-surface-glass', palette.surfaceGlass);
  root.style.setProperty('--theme-text', palette.text);
  root.style.setProperty('--theme-text-secondary', palette.textSecondary);
  root.style.setProperty('--theme-text-muted', palette.textMuted);
  root.style.setProperty('--theme-border', palette.border);
  root.style.setProperty('--theme-border-strong', palette.borderStrong);
}

function systemTheme(): Theme {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Đặt `data-theme`, `data-surface`, `data-accent` và biến CSS hệ thống lên `<html>`.
 */
export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  storageKey = SYSTEM_THEME_STORAGE_KEY,
  defaultTheme = DEFAULT_SYSTEM_THEME,
  surface = 'monitoring',
  accentStorageKey = ADMIN_ACCENT_STORAGE_KEY,
  defaultAccent = DEFAULT_ADMIN_ACCENT,
}) => {
  const [theme, setThemeState] = useState<Theme>(() => {
    return readStored(storageKey, isTheme) ?? (defaultTheme === 'system' ? systemTheme() : defaultTheme);
  });

  const [accent, setAccentState] = useState<ThemeAccent>(() => {
    return readStored(accentStorageKey, isThemeAccent) ?? defaultAccent;
  });

  const setTheme = useCallback(
    (next: Theme) => {
      applyTheme(next, surface, accent);
      setThemeState(next);
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        /* storage bị chặn: chỉ đổi trong phiên */
      }
    },
    [accent, storageKey, surface],
  );

  const setAccent = useCallback(
    (next: ThemeAccent) => {
      applyTheme(theme, surface, next);
      setAccentState(next);
      try {
        localStorage.setItem(accentStorageKey, next);
      } catch {
        /* storage bị chặn: chỉ đổi trong phiên */
      }
    },
    [accentStorageKey, surface, theme],
  );

  const toggleTheme = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme]);

  useEffect(() => {
    applyTheme(theme, surface, accent);
  }, [theme, surface, accent]);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme, surface, accent, setAccent }),
    [theme, setTheme, toggleTheme, surface, accent, setAccent],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
