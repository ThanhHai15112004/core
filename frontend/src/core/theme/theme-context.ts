import { createContext, useContext } from 'react';

export const THEMES = ['dark', 'light'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_SURFACES = ['monitoring', 'admin'] as const;
export type ThemeSurface = (typeof THEME_SURFACES)[number];

export const THEME_ACCENTS = ['neutral', 'blue', 'teal', 'violet'] as const;
export type ThemeAccent = (typeof THEME_ACCENTS)[number];

export interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  surface: ThemeSurface;
  accent: ThemeAccent;
  setAccent: (accent: ThemeAccent) => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
};

export const isTheme = (v: unknown): v is Theme => typeof v === 'string' && (THEMES as readonly string[]).includes(v);

export const isThemeSurface = (v: unknown): v is ThemeSurface =>
  typeof v === 'string' && (THEME_SURFACES as readonly string[]).includes(v);

export const isThemeAccent = (v: unknown): v is ThemeAccent =>
  typeof v === 'string' && (THEME_ACCENTS as readonly string[]).includes(v);
