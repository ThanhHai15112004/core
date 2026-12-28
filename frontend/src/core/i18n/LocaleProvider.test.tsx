import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLocale } from './locale-context';
import { LocaleProvider } from './LocaleProvider';
import { loadAppDictionary, translate } from './translate';

const Probe = () => {
  const { t, toggleLocale } = useLocale();
  return <button onClick={toggleLocale}>{t('admin.shell.checkingSession')}</button>;
};

describe('LocaleProvider', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('nạp chữ của app cho đúng ngôn ngữ đang chọn, và nạp thêm khi đổi ngôn ngữ', async () => {
    await loadAppDictionary('admin');
    const vietnamese = translate('vi', 'admin.shell.checkingSession');
    expect(vietnamese).not.toBe('admin.shell.checkingSession');
    expect(translate('en', 'admin.shell.checkingSession')).toBe('admin.shell.checkingSession');

    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: vietnamese }));

    await waitFor(() => {
      const english = translate('en', 'admin.shell.checkingSession');
      expect(english).not.toBe('admin.shell.checkingSession');
      expect(screen.getByRole('button').textContent).toBe(english);
    });
  });
});
