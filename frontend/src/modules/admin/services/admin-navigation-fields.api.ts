import { fetchApi } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import { customFieldsApi } from '../../custom-fields/services/custom-fields.api';
import type {
  CustomFieldDataType,
  CustomFieldDefinitionItem,
  CustomFieldHistoryItem,
  CustomFieldOptionItem,
  ExtensibleEntityItem,
} from '../../custom-fields/types/custom-fields.types';
import type { MenuSummary, MenuTreeNodeItem } from '../../settings/types/settings.types';

export type {
  CustomFieldDataType,
  CustomFieldDefinitionItem,
  CustomFieldHistoryItem,
  CustomFieldOptionItem,
  ExtensibleEntityItem,
  MenuSummary,
  MenuTreeNodeItem,
};

export interface AdminMenuTreeResult {
  readonly position: string;
  readonly cacheVersion: number;
  readonly fromCache: boolean;
  readonly totalNodes: number;
  readonly items: MenuTreeNodeItem[];
}

export interface SyncMenusResult {
  readonly syncedModules: string[];
  readonly totalMenus: number;
}

export interface InvalidateMenuCacheResult {
  readonly invalidated: true;
  readonly cacheVersion: number;
}

export interface CreateMenuPayload {
  readonly code: string;
  readonly module?: string;
  readonly name: string;
  readonly status?: number;
  readonly link?: string | null;
  readonly linkApi?: string | null;
  readonly type?: number;
  readonly parentCode?: string | null;
  readonly key?: string | null;
  readonly numOrder?: number;
  readonly icon?: string | null;
  readonly position?: string;
  readonly reason?: string | null;
}

export interface UpdateMenuPayload {
  readonly name?: string;
  readonly status?: number;
  readonly link?: string | null;
  readonly linkApi?: string | null;
  readonly type?: number;
  readonly parentCode?: string | null;
  readonly key?: string | null;
  readonly numOrder?: number;
  readonly icon?: string | null;
  readonly position?: string;
  readonly reason?: string | null;
}

export interface ReorderMenuItem {
  readonly code: string;
  readonly numOrder: number;
  readonly parent?: number | null;
  readonly parentCode?: string | null;
}

export interface CreateCustomFieldPayload {
  readonly entityCode: string;
  readonly fieldKey: string;
  readonly module?: string;
  readonly name: string;
  readonly description?: string | null;
  readonly dataType: CustomFieldDataType;
  readonly codeTypeCode?: string | null;
  readonly isRequired?: boolean;
  readonly isIndexed?: boolean;
  readonly showInApi?: boolean;
  readonly showInList?: boolean;
  readonly showInDetail?: boolean;
  readonly isSensitive?: boolean;
  readonly viewPermission?: string | null;
  readonly editPermission?: string | null;
  readonly allowedViewRoles?: string[];
  readonly allowedEditRoles?: string[];
  readonly sortOrder?: number;
  readonly status?: number;
  readonly reason?: string | null;
}

export interface UpdateCustomFieldPayload {
  readonly name?: string;
  readonly description?: string | null;
  readonly codeTypeCode?: string | null;
  readonly isRequired?: boolean;
  readonly isIndexed?: boolean;
  readonly showInApi?: boolean;
  readonly showInList?: boolean;
  readonly showInDetail?: boolean;
  readonly isSensitive?: boolean;
  readonly viewPermission?: string | null;
  readonly editPermission?: string | null;
  readonly allowedViewRoles?: string[];
  readonly allowedEditRoles?: string[];
  readonly sortOrder?: number;
  readonly status?: number;
  readonly reason?: string | null;
}

export interface UpsertCustomFieldOptionsPayload {
  readonly options: Array<{
    optionCode: string;
    label: string;
    labels?: Record<string, string>;
    color?: string | null;
    sortOrder?: number;
    status?: number;
    isDefault?: boolean;
  }>;
  readonly reason?: string | null;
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

/** Facade API thống nhất cho phân hệ Menu & Trường động (`/admin/navigation-fields/*`). */
export const adminNavigationFieldsApi = {
  // Navigation
  listMenus: (params?: {
    module?: string;
    position?: string;
    status?: number;
    type?: number;
    q?: string;
  }) => fetchApi<MenuSummary[]>(API_ROUTES.NAVIGATION.LIST(toQueryString(params))),

  getMenuTree: (params?: { position?: string; type?: number; includeInactive?: boolean }) => {
    const qs = toQueryString(params);
    return fetchApi<AdminMenuTreeResult>(`/navigation/menus/tree${qs ? `?${qs}` : ''}`);
  },

  syncMenus: () => fetchApi<SyncMenusResult>(API_ROUTES.NAVIGATION.SYNC, { method: 'POST' }),

  invalidateMenuCache: () =>
    fetchApi<InvalidateMenuCacheResult>(API_ROUTES.NAVIGATION.INVALIDATE_CACHE, {
      method: 'POST',
    }),

  createMenu: (payload: CreateMenuPayload) =>
    fetchApi<MenuSummary>(API_ROUTES.NAVIGATION.CREATE, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMenu: (code: string, payload: UpdateMenuPayload) =>
    fetchApi<MenuSummary>(API_ROUTES.NAVIGATION.DETAIL(code), {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  toggleMenu: (code: string, payload: { status?: number; cascadeChildren?: boolean }) =>
    fetchApi<MenuSummary>(API_ROUTES.NAVIGATION.TOGGLE(code), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  reorderMenus: (payload: { items: ReorderMenuItem[]; reason?: string | null }) =>
    fetchApi<MenuSummary[]>(API_ROUTES.NAVIGATION.REORDER, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteMenu: (code: string) =>
    fetchApi<{ deleted: true; code: string; id: number }>(API_ROUTES.NAVIGATION.DETAIL(code), {
      method: 'DELETE',
    }),

  // Custom Fields
  listExtensibleEntities: () => customFieldsApi.listExtensibleEntities(),

  listDefinitions: async (params?: {
    entityCode?: string;
    dataType?: string;
    includeInactive?: boolean;
    limit?: number;
    search?: string;
  }): Promise<CustomFieldDefinitionItem[]> => {
    const res = await customFieldsApi.listDefinitions(
      toQueryString({ includeInactive: true, limit: 200, ...params }),
    );
    return res.data;
  },

  createDefinition: (payload: CreateCustomFieldPayload) =>
    customFieldsApi.createDefinition({ ...payload }),

  updateDefinition: (id: number | string, payload: UpdateCustomFieldPayload) =>
    customFieldsApi.updateDefinition(id, { ...payload }),

  upsertOptions: (id: number | string, payload: UpsertCustomFieldOptionsPayload) =>
    customFieldsApi.upsertOptions(id, payload),

  listAllHistories: async (params?: {
    limit?: number;
    entityCode?: string;
    actionType?: string;
  }): Promise<CustomFieldHistoryItem[]> => {
    const res = await customFieldsApi.listAllHistories(
      toQueryString({ limit: 100, ...params }),
    );
    return res.data;
  },

  listDefinitionHistories: async (
    id: number | string,
    params?: { limit?: number },
  ): Promise<CustomFieldHistoryItem[]> => {
    const res = await customFieldsApi.listDefinitionHistories(
      id,
      toQueryString({ limit: 50, ...params }),
    );
    return res.data;
  },
};
