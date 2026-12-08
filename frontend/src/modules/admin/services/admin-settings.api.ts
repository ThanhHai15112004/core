import { fetchApi } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import { organizationsApi } from '../../organizations/services/organizations.api';
import { settingsApi } from '../../settings/services/settings.api';
import type { SystemSettingSummary } from '../../settings/types/settings.types';

export interface BulkUpdateSettingsPayload {
  readonly environment?: string;
  readonly organizationUnitId?: number | null;
  readonly reason?: string | null;
  readonly items: ReadonlyArray<{
    readonly key: string;
    readonly value: unknown;
    readonly environment?: string;
    readonly organizationUnitId?: number | null;
    readonly reason?: string | null;
  }>;
}

/** Facade API thống nhất cho phân hệ Cấu hình hệ thống (`/admin/settings/*`). */
export const adminSettingsApi = {
  syncSettingsManifests: settingsApi.syncSettingsManifests,
  listGroups: settingsApi.listGroups,
  createGroup: settingsApi.createGroup,
  listSettings: settingsApi.listSettings,
  createSetting: settingsApi.createSetting,
  updateSettingValue: settingsApi.updateSettingValue,
  removeScopeOverride: settingsApi.removeScopeOverride,
  listSettingHistory: settingsApi.listSettingHistory,
  listOrganizationUnits: () => organizationsApi.list(),

  bulkUpdateSettings: (payload: BulkUpdateSettingsPayload) =>
    fetchApi<SystemSettingSummary[]>(API_ROUTES.SETTINGS.BULK, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
