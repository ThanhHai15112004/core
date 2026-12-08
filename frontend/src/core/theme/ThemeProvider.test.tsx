import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  ADMIN_ACCENT_STORAGE_KEY,
  ADMIN_THEME_STORAGE_KEY,
  DEFAULT_ADMIN_THEME,
  SYSTEM_THEME_STORAGE_KEY,
  ThemeProvider,
  useTheme,
} from './index';
import { AccentPicker } from '../ui/layout/AccentPicker';
import { TooltipProvider } from '../ui/primitives/tooltip';

vi.mock('../i18n/index', () => ({
  useLocale: () => ({
    locale: 'vi',
    setLocale: vi.fn(),
    toggleLocale: vi.fn(),
    t: (key: string) => key,
  }),
}));

const Probe = () => {
  const { theme, surface, accent, toggleTheme, setAccent } = useTheme();
  return (
    <div>
      <span data-testid="state">{`${surface}:${theme}:${accent}`}</span>
      <button type="button" onClick={toggleTheme}>
        toggle-theme
      </button>
      <button type="button" onClick={() => setAccent('teal')}>
        set-teal
      </button>
    </div>
  );
};

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.surface;
  delete document.documentElement.dataset.accent;
});

afterEach(cleanup);

describe('ThemeProvider', () => {
  it('keeps monitoring as the default surface and toggles theme cleanly', () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('state').textContent).toBe('monitoring:light:neutral');
    expect(document.documentElement.dataset.surface).toBe('monitoring');
    expect(document.documentElement.dataset.theme).toBe('light');

    fireEvent.click(screen.getByText('toggle-theme'));

    expect(screen.getByTestId('state').textContent).toBe('monitoring:dark:neutral');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem(SYSTEM_THEME_STORAGE_KEY)).toBe('dark');
  });

  it('applies admin surface and persists accent selection to localStorage', () => {
    render(
      <ThemeProvider
        surface="admin"
        storageKey={ADMIN_THEME_STORAGE_KEY}
        defaultTheme={DEFAULT_ADMIN_THEME}
        accentStorageKey={ADMIN_ACCENT_STORAGE_KEY}
      >
        <Probe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('state').textContent).toBe('admin:light:neutral');
    expect(document.documentElement.dataset.surface).toBe('admin');
    expect(document.documentElement.dataset.accent).toBe('neutral');

    fireEvent.click(screen.getByText('set-teal'));

    expect(screen.getByTestId('state').textContent).toBe('admin:light:teal');
    expect(document.documentElement.dataset.accent).toBe('teal');
    expect(localStorage.getItem(ADMIN_ACCENT_STORAGE_KEY)).toBe('teal');
  });
});

describe('AccentPicker', () => {
  it('opens the swatch popover and updates active accent on click', () => {
    render(
      <ThemeProvider surface="admin" defaultTheme="light">
        <TooltipProvider>
          <AccentPicker />
          <Probe />
        </TooltipProvider>
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'ui.theme.accent' }));
    const blueSwatch = screen.getByRole('radio', { name: 'ui.theme.accents.blue' });
    fireEvent.click(blueSwatch);

    expect(document.documentElement.dataset.accent).toBe('blue');
    expect(screen.getByTestId('state').textContent).toBe('admin:light:blue');
  });
});
