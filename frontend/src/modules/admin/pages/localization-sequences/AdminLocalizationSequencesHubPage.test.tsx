import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminLocalizationSequencesHubPage } from './AdminLocalizationSequencesHubPage';

const listLocalesMock = vi.fn();
const updateLocaleMock = vi.fn();
const listTimezonesMock = vi.fn();
const listTranslationsMock = vi.fn();
const listSequencesMock = vi.fn();
const previewSequenceMock = vi.fn();
const listOrgsMock = vi.fn();

vi.mock('../../services/admin-localization-sequences.api', () => ({
  adminLocalizationSequencesApi: {
    listLocales: () => listLocalesMock(),
    updateLocale: (code: string, payload: Record<string, unknown>) =>
      updateLocaleMock(code, payload),
    createLocale: vi.fn(),
    listTimezones: () => listTimezonesMock(),
    createTimezone: vi.fn(),
    updateTimezone: vi.fn(),
    listTranslations: () => listTranslationsMock(),
    upsertTranslation: vi.fn(),
    syncI18nCatalog: vi.fn(),
    listSequences: () => listSequencesMock(),
    syncSequences: vi.fn(),
    createSequenceRule: vi.fn(),
    updateSequenceRule: vi.fn(),
    previewSequence: (payload: Record<string, unknown>) => previewSequenceMock(payload),
    generateNextSequence: vi.fn(),
    listSequenceKeyHistory: () => Promise.resolve([]),
    listOrganizationUnits: () => listOrgsMock(),
  },
}));

vi.mock('../../context/admin-auth-context', () => ({
  useAdminAuth: () => ({
    user: { id: 1, fullName: 'Super Admin', username: 'superadmin' },
    isSuperAdmin: true,
    hasPermission: () => true,
  }),
}));

vi.mock('@core/i18n/index', () => ({
  useLocale: () => ({
    locale: 'vi',
    setLocale: vi.fn(),
    toggleLocale: vi.fn(),
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
    formatTime: () => '16:20',
    formatRelative: () => '1m',
  }),
}));

function renderLocSeqHub(initialPath = '/admin/localization-sequences') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route
                path="/admin/localization-sequences/*"
                element={<AdminLocalizationSequencesHubPage />}
              />
            </Routes>
          </TooltipProvider>
        </DataProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  listLocalesMock.mockResolvedValue([
    {
      id: 1,
      code: 'vi',
      bcp47Tag: 'vi-VN',
      name: 'Vietnamese',
      nativeName: 'Tiếng Việt',
      direction: 'ltr',
      dateFormat: 'dd/MM/yyyy',
      datetimeFormat: 'dd/MM/yyyy HH:mm:ss',
      currencyCode: 'VND',
      numberDecimalSeparator: ',',
      numberGroupSeparator: '.',
      isDefault: true,
      isSystem: true,
      sortOrder: 1,
      status: 1,
      statusName: 'ACTIVE',
      updatedAt: '2026-12-07T08:00:00Z',
    },
    {
      id: 2,
      code: 'en',
      bcp47Tag: 'en-US',
      name: 'English',
      nativeName: 'English',
      direction: 'ltr',
      dateFormat: 'yyyy-MM-dd',
      datetimeFormat: 'yyyy-MM-dd HH:mm:ss',
      currencyCode: 'USD',
      numberDecimalSeparator: '.',
      numberGroupSeparator: ',',
      isDefault: false,
      isSystem: true,
      sortOrder: 2,
      status: 1,
      statusName: 'ACTIVE',
      updatedAt: '2026-12-07T08:00:00Z',
    },
  ]);
  updateLocaleMock.mockResolvedValue({ code: 'en', isDefault: true });
  listTimezonesMock.mockResolvedValue([
    {
      id: 1,
      code: 'Asia/Ho_Chi_Minh',
      name: 'Giờ Việt Nam',
      labels: {},
      utcOffset: '+07:00',
      utcOffsetMinutes: 420,
      region: 'Asia',
      isDefault: true,
      isSystem: true,
      sortOrder: 1,
      status: 1,
      statusName: 'ACTIVE',
      updatedAt: '2026-12-07T08:00:00Z',
    },
  ]);
  listTranslationsMock.mockResolvedValue([
    {
      id: 1,
      locale: 'vi',
      namespace: 'auth',
      key: 'invalid_credentials',
      value: 'Sai tên đăng nhập hoặc mật khẩu',
      description: null,
      isSystem: true,
      status: 1,
      statusName: 'ACTIVE',
      updatedAt: '2026-12-07T08:00:00Z',
    },
  ]);
  listSequencesMock.mockResolvedValue([
    {
      id: 1,
      key: 'orders.order_code',
      module: 'orders',
      name: 'Mã đơn hàng',
      description: 'Sinh mã đơn hàng tự động',
      prefix: 'ORD',
      suffix: '',
      separator: '-',
      dateFormat: 1,
      dateFormatName: 'YYYY',
      templatePattern: null,
      resolvedTemplate: '{PREFIX}-{DATE}-{SEQ}',
      paddingLength: 6,
      startValue: 1,
      step: 1,
      resetPolicy: 2,
      resetPolicyName: 'YEARLY',
      scopeByUnit: false,
      timezone: 'Asia/Ho_Chi_Minh',
      samplePreview: 'ORD-2026-000001',
      currentPeriodKey: '2026',
      currentCounterValue: 5,
      counters: [],
      isSystem: true,
      status: 1,
      statusName: 'ACTIVE',
      updatedAt: '2026-12-07T08:00:00Z',
    },
  ]);
  previewSequenceMock.mockResolvedValue({
    sampleCode: 'ORD-2026-000006',
    nextSampleCodes: ['ORD-2026-000006', 'ORD-2026-000007', 'ORD-2026-000008'],
    resolvedTemplate: '{PREFIX}-{DATE}-{SEQ}',
    dateFormat: 1,
    dateFormatName: 'YYYY',
    resetPolicy: 2,
    resetPolicyName: 'YEARLY',
    periodKey: '2026',
    unitScopeKey: 'GLOBAL',
    dateSegment: '2026',
    paddingLength: 6,
    startValue: 1,
    step: 1,
  });
  listOrgsMock.mockResolvedValue([{ id: 1, name: 'Headquarters' }]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminLocalizationSequencesHubPage', () => {
  it('renders KPI counts, locales table and calls updateLocale when setting default', async () => {
    renderLocSeqHub('/admin/localization-sequences');

    expect(await screen.findByText('Tiếng Việt')).toBeTruthy();
    expect(screen.getByText('English · en-US')).toBeTruthy();

    const defaultBtn = screen.getByRole('button', {
      name: 'admin.localizationSequences.actions.setDefault',
    });
    fireEvent.click(defaultBtn);
    await waitFor(() => {
      expect(updateLocaleMock).toHaveBeenCalledWith('en', { isDefault: true });
    });
  });

  it('renders timezones table in timezones sub-tab', async () => {
    renderLocSeqHub('/admin/localization-sequences/timezones');

    expect(await screen.findByText('Giờ Việt Nam')).toBeTruthy();
    expect(screen.getByText('Asia/Ho_Chi_Minh')).toBeTruthy();
    expect(screen.getByText('UTC +07:00')).toBeTruthy();
  });

  it('renders translations table and opens upsert modal', async () => {
    renderLocSeqHub('/admin/localization-sequences/translations');

    expect(await screen.findByText('invalid_credentials')).toBeTruthy();
    expect(screen.getByText('Sai tên đăng nhập hoặc mật khẩu')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.localizationSequences.actions.upsertTranslation' }),
    );
    expect(
      await screen.findByText('admin.localizationSequences.translations.dialogTitle'),
    ).toBeTruthy();
  });

  it('renders sequences table and previews next sample codes in Preview & Generate sheet', async () => {
    renderLocSeqHub('/admin/localization-sequences/sequences');

    expect(await screen.findByText('Mã đơn hàng')).toBeTruthy();
    expect(screen.getByText('ORD-2026-000001')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.localizationSequences.actions.previewGenerate' }),
    );
    expect(await screen.findByText('ORD-2026-000007')).toBeTruthy();
    expect(screen.getByText('ORD-2026-000008')).toBeTruthy();
  });
});
