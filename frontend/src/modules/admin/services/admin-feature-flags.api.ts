import { fetchApi } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import { organizationsApi } from '../../organizations/services/organizations.api';
import { settingsApi } from '../../settings/services/settings.api';
import type {
  FeatureFlagHistoryRecord,
  FeatureFlagSummary,
} from '../../settings/types/settings.types';

export type { FeatureFlagHistoryRecord, FeatureFlagSummary };

export interface AdminFeatureFlagEvaluationResult {
  readonly key: string;
  readonly module: string;
  readonly enabled: boolean;
  readonly reason: string;
  readonly rolloutPercentage: number;
  readonly userBucket: number | null;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  readonly evaluatedAt: string;
  readonly fromCache: boolean;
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

/** Facade API thống nhất cho phân hệ Cờ tính năng (`/admin/feature-flags/*`). */
export const adminFeatureFlagsApi = {
  syncFeatureFlags: settingsApi.syncFeatureFlags,

  listFeatureFlags: (params?: {
    module?: string;
    isEnabled?: boolean;
    status?: number;
    q?: string;
  }) =>
    fetchApi<FeatureFlagSummary[]>(
      API_ROUTES.FEATURE_FLAGS.LIST(toQueryString(params)),
    ),

  getFeatureFlagByKey: (key: string) =>
    fetchApi<FeatureFlagSummary>(API_ROUTES.FEATURE_FLAGS.DETAIL(key)),

  createFeatureFlag: settingsApi.createFeatureFlag,

  updateFeatureFlag: settingsApi.updateFeatureFlag,

  toggleFeatureFlag: settingsApi.toggleFeatureFlag,

  evaluateFeatureFlags: (params: {
    key?: string;
    module?: string;
    userId?: string;
    roles?: string;
    organizationUnitId?: string;
    at?: string;
  }) =>
    fetchApi<AdminFeatureFlagEvaluationResult[]>(
      API_ROUTES.FEATURE_FLAGS.EVALUATE(toQueryString(params)),
    ),

  listHistory: (params?: { flagKey?: string; action?: string; limit?: number }) =>
    fetchApi<FeatureFlagHistoryRecord[]>(
      API_ROUTES.FEATURE_FLAGS.HISTORY(toQueryString(params)),
    ),

  listKeyHistory: (key: string, params?: { action?: string; limit?: number }) =>
    fetchApi<FeatureFlagHistoryRecord[]>(
      API_ROUTES.FEATURE_FLAGS.KEY_HISTORY(key, toQueryString(params)),
    ),

  listOrganizationUnits: () => organizationsApi.list(),
};
