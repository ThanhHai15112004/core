import { fetchApi } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import { organizationsApi } from '../../organizations/services/organizations.api';
import type {
  I18nLocaleSummary,
  I18nTimezoneSummary,
  I18nTranslationSummary,
  SequenceRuleSummary,
} from '../../settings/types/settings.types';

export type {
  I18nLocaleSummary,
  I18nTimezoneSummary,
  I18nTranslationSummary,
  SequenceRuleSummary,
};

export interface SyncI18nResult {
  readonly totalLocales: number;
  readonly totalTimezones: number;
  readonly totalTranslations: number;
}

export interface SyncSequencesResult {
  readonly syncedModules: string[];
  readonly totalSequences: number;
}

export interface AdminSequencePreviewResult {
  readonly sampleCode: string;
  readonly nextSampleCodes: string[];
  readonly resolvedTemplate: string;
  readonly dateFormat: number;
  readonly dateFormatName: string;
  readonly resetPolicy: number;
  readonly resetPolicyName: string;
  readonly periodKey: string;
  readonly unitScopeKey: string;
  readonly dateSegment: string;
  readonly paddingLength: number;
  readonly startValue: number;
  readonly step: number;
}

export interface AdminSequenceGeneratedResult {
  readonly key: string;
  readonly module: string;
  readonly code: string;
  readonly sequenceNumber: number;
  readonly paddedSequence: string;
  readonly periodKey: string;
  readonly unitScopeKey: string;
  readonly organizationUnitId: number | null;
  readonly dateSegment: string;
  readonly generatedAt: string;
}

export interface AdminSequenceHistoryRecord {
  readonly id: number;
  readonly sequenceId: number;
  readonly sequenceKey: string;
  readonly action: 'CREATE' | 'UPDATE' | 'RESET_COUNTER' | 'ARCHIVE';
  readonly oldState: Record<string, unknown> | null;
  readonly newState: Record<string, unknown>;
  readonly actorUserId: number | null;
  readonly actorIdentifier: string | null;
  readonly reason: string | null;
  readonly createdAt: string;
}

export interface CreateLocalePayload {
  readonly code: string;
  readonly bcp47Tag?: string;
  readonly name: string;
  readonly nativeName: string;
  readonly direction?: 'ltr' | 'rtl';
  readonly dateFormat?: string;
  readonly datetimeFormat?: string;
  readonly currencyCode?: string;
  readonly numberDecimalSeparator?: string;
  readonly numberGroupSeparator?: string;
  readonly isDefault?: boolean;
  readonly status?: number;
}

export interface UpdateLocalePayload {
  readonly bcp47Tag?: string;
  readonly name?: string;
  readonly nativeName?: string;
  readonly direction?: 'ltr' | 'rtl';
  readonly dateFormat?: string;
  readonly datetimeFormat?: string;
  readonly currencyCode?: string;
  readonly numberDecimalSeparator?: string;
  readonly numberGroupSeparator?: string;
  readonly isDefault?: boolean;
  readonly status?: number;
}

export interface CreateTimezonePayload {
  readonly code: string;
  readonly name: string;
  readonly utcOffset: string;
  readonly utcOffsetMinutes: number;
  readonly region?: string;
  readonly isDefault?: boolean;
  readonly status?: number;
}

export interface UpdateTimezonePayload {
  readonly name?: string;
  readonly utcOffset?: string;
  readonly utcOffsetMinutes?: number;
  readonly region?: string;
  readonly isDefault?: boolean;
  readonly status?: number;
}

export interface UpsertTranslationPayload {
  readonly locale: string;
  readonly namespace: string;
  readonly key: string;
  readonly value: string;
  readonly description?: string | null;
  readonly status?: number;
}

export interface SequenceRuleMutationPayload {
  readonly name?: string;
  readonly description?: string | null;
  readonly prefix?: string;
  readonly suffix?: string;
  readonly separator?: string;
  readonly dateFormat?: number;
  readonly templatePattern?: string | null;
  readonly paddingLength?: number;
  readonly startValue?: number;
  readonly step?: number;
  readonly resetPolicy?: number;
  readonly scopeByUnit?: boolean;
  readonly timezone?: string;
  readonly status?: number;
  readonly reason?: string | null;
}

export interface CreateSequenceRulePayload extends SequenceRuleMutationPayload {
  readonly key: string;
  readonly module?: string;
  readonly name: string;
}

export interface PreviewSequencePayload {
  readonly key?: string;
  readonly prefix?: string;
  readonly suffix?: string;
  readonly separator?: string;
  readonly dateFormat?: number;
  readonly templatePattern?: string | null;
  readonly paddingLength?: number;
  readonly startValue?: number;
  readonly step?: number;
  readonly resetPolicy?: number;
  readonly scopeByUnit?: boolean;
  readonly timezone?: string;
  readonly sampleSequenceNumber?: number;
  readonly organizationUnitId?: number | null;
  readonly unitCode?: string | null;
}

function toQueryString(params?: Record<string, string | number | boolean | undefined>): string {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  return searchParams.toString();
}

/** Facade API thống nhất cho phân hệ Ngôn ngữ & Mã số (`/admin/localization-sequences/*`). */
export const adminLocalizationSequencesApi = {
  // Localization
  syncI18nCatalog: () =>
    fetchApi<SyncI18nResult>(API_ROUTES.LOCALIZATION.SYNC, { method: 'POST' }),

  listLocales: (params?: { status?: number }) =>
    fetchApi<I18nLocaleSummary[]>(API_ROUTES.LOCALIZATION.LOCALES(toQueryString(params))),

  createLocale: (payload: CreateLocalePayload) =>
    fetchApi<I18nLocaleSummary>(API_ROUTES.LOCALIZATION.LOCALES(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLocale: (code: string, payload: UpdateLocalePayload) =>
    fetchApi<I18nLocaleSummary>(API_ROUTES.LOCALIZATION.LOCALE_DETAIL(code), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listTimezones: (params?: { status?: number; region?: string; q?: string }) =>
    fetchApi<I18nTimezoneSummary[]>(API_ROUTES.LOCALIZATION.TIMEZONES(toQueryString(params))),

  createTimezone: (payload: CreateTimezonePayload) =>
    fetchApi<I18nTimezoneSummary>(API_ROUTES.LOCALIZATION.TIMEZONES(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTimezone: (code: string, payload: UpdateTimezonePayload) =>
    fetchApi<I18nTimezoneSummary>(API_ROUTES.LOCALIZATION.TIMEZONE_DETAIL(code), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listTranslations: (params?: { locale?: string; namespace?: string; status?: number; q?: string }) =>
    fetchApi<I18nTranslationSummary[]>(API_ROUTES.LOCALIZATION.TRANSLATIONS(toQueryString(params))),

  upsertTranslation: (payload: UpsertTranslationPayload) =>
    fetchApi<I18nTranslationSummary>(API_ROUTES.LOCALIZATION.TRANSLATIONS(), {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Sequences
  syncSequences: () =>
    fetchApi<SyncSequencesResult>(API_ROUTES.SEQUENCES.SYNC, { method: 'POST' }),

  listSequences: (params?: {
    module?: string;
    resetPolicy?: number;
    scopeByUnit?: boolean;
    status?: number;
    q?: string;
  }) => fetchApi<SequenceRuleSummary[]>(API_ROUTES.SEQUENCES.LIST(toQueryString(params))),

  createSequenceRule: (payload: CreateSequenceRulePayload) =>
    fetchApi<SequenceRuleSummary>(API_ROUTES.SEQUENCES.CREATE, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSequenceRule: (key: string, payload: SequenceRuleMutationPayload) =>
    fetchApi<SequenceRuleSummary>(API_ROUTES.SEQUENCES.DETAIL(key), {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  previewSequence: (payload: PreviewSequencePayload) =>
    fetchApi<AdminSequencePreviewResult>(API_ROUTES.SEQUENCES.PREVIEW, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateNextSequence: (
    key: string,
    payload?: {
      count?: number;
      unitCode?: string | null;
      organizationUnitId?: number | null;
    },
  ) =>
    fetchApi<AdminSequenceGeneratedResult | AdminSequenceGeneratedResult[]>(
      API_ROUTES.SEQUENCES.NEXT(key),
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      },
    ),

  listSequenceKeyHistory: (key: string, params?: { limit?: number }) =>
    fetchApi<AdminSequenceHistoryRecord[]>(
      API_ROUTES.SEQUENCES.KEY_HISTORY(key, toQueryString(params)),
    ),

  // Shared
  listOrganizationUnits: () => organizationsApi.list(),
};
