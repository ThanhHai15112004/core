import { getActiveLocale, getActiveTimezone } from '@core/i18n/index';
import { ApiError } from '@core/services/api';
import { frontendConfig } from '../../../config/index';
import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { getMonitoringAccessToken, monitoringFetchApi } from './monitoring-http';
import type {
  ListObjectsParams,
  ObjectDetailDto,
  PreviewResultDto,
  SignedUrlResultDto,
  StorageConfigDto,
  StorageContainersDto,
  StorageErrorsDto,
  StorageLifecycleDto,
  StorageObjectsDto,
  StorageOverviewDto,
  StorageTestDto,
  StorageUploadsDto,
  StorageUsageDto,
} from '../types/storage-ops.types';

export const STORAGE_OPS_KEYS = {
  all: ['monitoring', 'storage-ops'] as const,
  overview: (range: string) => ['monitoring', 'storage-ops', 'overview', range] as const,
  usage: ['monitoring', 'storage-ops', 'usage'] as const,
  containers: (range: string) => ['monitoring', 'storage-ops', 'containers', range] as const,
  objectDetail: (key: string) => ['monitoring', 'storage-ops', 'object-detail', key] as const,
  uploads: (range: string) => ['monitoring', 'storage-ops', 'uploads', range] as const,
  lifecycle: ['monitoring', 'storage-ops', 'lifecycle'] as const,
  errors: (range: string) => ['monitoring', 'storage-ops', 'errors', range] as const,
  config: ['monitoring', 'storage-ops', 'config'] as const,
};

export const storageOpsApi = {
  getOverview: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<StorageOverviewDto>(MONITORING_API_PATHS.OPS.STORAGE.OVERVIEW(qs));
  },

  getUsage: () =>
    monitoringFetchApi<StorageUsageDto>(MONITORING_API_PATHS.OPS.STORAGE.USAGE),

  getContainers: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<StorageContainersDto>(
      MONITORING_API_PATHS.OPS.STORAGE.CONTAINERS(qs),
    );
  },

  listObjects: (params: ListObjectsParams = {}) => {
    const qs = new URLSearchParams();
    if (params.container) qs.set('container', params.container);
    if (params.prefix) qs.set('prefix', params.prefix);
    if (params.kind) qs.set('kind', params.kind);
    if (params.minSize !== undefined) qs.set('minSize', String(params.minSize));
    if (params.maxSize !== undefined) qs.set('maxSize', String(params.maxSize));
    if (params.age) qs.set('age', params.age);
    qs.set('cursor', params.cursor ?? '');
    qs.set('count', String(params.count ?? 100));
    return monitoringFetchApi<StorageObjectsDto>(
      MONITORING_API_PATHS.OPS.STORAGE.OBJECTS(qs.toString()),
    );
  },

  getObjectDetail: (key: string) => {
    const qs = new URLSearchParams({ key }).toString();
    return monitoringFetchApi<ObjectDetailDto>(
      MONITORING_API_PATHS.OPS.STORAGE.OBJECT_DETAIL(qs),
    );
  },

  previewObject: (key: string) => {
    const qs = new URLSearchParams({ key }).toString();
    return monitoringFetchApi<PreviewResultDto>(
      MONITORING_API_PATHS.OPS.STORAGE.OBJECT_PREVIEW(qs),
    );
  },

  createSignedUrl: (key: string, ttlSec: number) =>
    monitoringFetchApi<SignedUrlResultDto>(MONITORING_API_PATHS.OPS.STORAGE.OBJECT_SIGNED_URL, {
      method: 'POST',
      body: JSON.stringify({ key, ttlSec }),
    }),

  deleteObject: (key: string, versionId?: string | null) => {
    const qs = new URLSearchParams({ key });
    if (versionId) qs.set('versionId', versionId);
    const confirm = versionId ? key : 'DELETE';
    return monitoringFetchApi<{ deleted: boolean }>(
      MONITORING_API_PATHS.OPS.STORAGE.OBJECTS(qs.toString()),
      {
        method: 'DELETE',
        body: JSON.stringify({ confirm }),
      },
    );
  },

  downloadObject: async (key: string): Promise<void> => {
    const qs = new URLSearchParams({ key }).toString();
    const token = getMonitoringAccessToken();
    const res = await fetch(
      `${frontendConfig.apiBaseUrl}${MONITORING_API_PATHS.OPS.STORAGE.OBJECT_DOWNLOAD(qs)}`,
      {
        headers: {
          'Accept-Language': getActiveLocale(),
          'X-Timezone': getActiveTimezone(),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    );
    if (!res.ok) {
      throw new ApiError(res.statusText || 'Download failed', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = key.split('/').pop() || 'download';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  },

  getUploads: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<StorageUploadsDto>(MONITORING_API_PATHS.OPS.STORAGE.UPLOADS(qs));
  },

  abortUpload: (key: string, uploadId: string) =>
    monitoringFetchApi<{ aborted: boolean }>(MONITORING_API_PATHS.OPS.STORAGE.UPLOAD_ABORT, {
      method: 'POST',
      body: JSON.stringify({ key, uploadId, confirm: 'ABORT' }),
    }),

  getLifecycle: () =>
    monitoringFetchApi<StorageLifecycleDto>(MONITORING_API_PATHS.OPS.STORAGE.LIFECYCLE),

  getErrors: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<StorageErrorsDto>(MONITORING_API_PATHS.OPS.STORAGE.ERRORS(qs));
  },

  getConfig: () =>
    monitoringFetchApi<StorageConfigDto>(MONITORING_API_PATHS.OPS.STORAGE.CONFIG),

  testConnection: () =>
    monitoringFetchApi<StorageTestDto>(MONITORING_API_PATHS.OPS.STORAGE.TEST, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
};
