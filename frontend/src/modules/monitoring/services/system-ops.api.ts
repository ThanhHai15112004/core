import { fetchApi } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import type {
  CompatibilityMatrixDto,
  ConfigItemDto,
  CreatePilotFeedbackInput,
  DeprecationItemDto,
  InstalledModulesResponseDto,
  OwnershipAuditReportDto,
  PackageActionResultDto,
  PackageSummaryDto,
  PilotFeedbackItemDto,
  PilotFeedbackListDto,
  ProjectFleetReportDto,
  ReleaseReadinessDto,
  ReportProjectInput,
  RollbackGuideDto,
  SecretItemMetaDto,
  SystemInfoDto,
  UpdatePilotFeedbackInput,
  UpdatesReportDto,
  UpgradeHistoryItemDto,
  UpgradePreviewDto,
  UpgradeTargetType,
} from '../types/system-ops.types';

export const SYSTEM_OPS_KEYS = {
  systemInfo: ['monitoring', 'system-ops', 'system-info'] as const,
  packages: ['monitoring', 'system-ops', 'packages'] as const,
  modules: ['monitoring', 'system-ops', 'modules'] as const,
  ownership: ['monitoring', 'system-ops', 'ownership'] as const,
  secrets: ['monitoring', 'system-ops', 'secrets'] as const,
  configuration: ['monitoring', 'system-ops', 'configuration'] as const,
  matrix: ['monitoring', 'versioning', 'matrix'] as const,
  updates: ['monitoring', 'versioning', 'updates'] as const,
  deprecations: ['monitoring', 'versioning', 'deprecations'] as const,
  rollbackGuide: (targetType: string, targetName: string, fromVersion: string, toVersion: string) =>
    ['monitoring', 'versioning', 'rollback-guide', targetType, targetName, fromVersion, toVersion] as const,
  history: ['monitoring', 'versioning', 'history'] as const,
  projects: (priority?: string) => ['monitoring', 'versioning', 'projects', priority ?? 'all'] as const,
  readiness: ['monitoring', 'versioning', 'readiness'] as const,
  pilotFeedback: (severity?: string, status?: string) =>
    ['monitoring', 'versioning', 'pilot-feedback', severity ?? 'all', status ?? 'all'] as const,
};

export const systemOpsApi = {
  getSystemInfo: () => fetchApi<SystemInfoDto>(API_ROUTES.OPS.SYSTEM_INFO),
  getPackages: () => fetchApi<PackageSummaryDto[]>(API_ROUTES.OPS.PACKAGES),
  executePackageAction: (packageId: string, actionId: string, body?: Record<string, unknown>) =>
    fetchApi<PackageActionResultDto>(API_ROUTES.OPS.EXECUTE_ACTION(packageId, actionId), {
      method: 'POST',
      body: body ? JSON.stringify(body) : JSON.stringify({}),
    }),
  getModules: () => fetchApi<InstalledModulesResponseDto>(API_ROUTES.OPS.MODULES),
  getOwnership: () => fetchApi<OwnershipAuditReportDto>(API_ROUTES.OPS.OWNERSHIP),
  getSecrets: () => fetchApi<SecretItemMetaDto[]>(API_ROUTES.OPS.SECRETS),
  getConfiguration: () => fetchApi<ConfigItemDto[]>(API_ROUTES.OPS.CONFIGURATION),

  // Versioning
  getMatrix: () => fetchApi<CompatibilityMatrixDto>(API_ROUTES.OPS.VERSIONING.path('matrix')),
  getUpdates: () => fetchApi<UpdatesReportDto>(API_ROUTES.OPS.VERSIONING.path('updates')),
  getDeprecations: () => fetchApi<DeprecationItemDto[]>(API_ROUTES.OPS.VERSIONING.path('deprecations')),
  getHistory: (limit = 25) =>
    fetchApi<UpgradeHistoryItemDto[]>(API_ROUTES.OPS.VERSIONING.path('history', `limit=${limit}`)),
  getProjects: (priority?: string) => {
    const qs = priority ? new URLSearchParams({ priority }).toString() : '';
    return fetchApi<ProjectFleetReportDto>(API_ROUTES.OPS.VERSIONING.path('projects', qs));
  },
  reportProject: (payload: ReportProjectInput) =>
    fetchApi<unknown>(API_ROUTES.OPS.VERSIONING.path('projects/report'), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  previewUpgrade: (payload: { targetType: UpgradeTargetType; targetName: string; toVersion?: string }) =>
    fetchApi<UpgradePreviewDto>(API_ROUTES.OPS.VERSIONING.path('preview'), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  applyUpgrade: (payload: {
    targetType: UpgradeTargetType;
    targetName: string;
    toVersion?: string;
    confirm: 'UPGRADE';
    allowBreaking?: boolean;
    executedBy?: string;
  }) =>
    fetchApi<unknown>(API_ROUTES.OPS.VERSIONING.path('upgrade'), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRollbackGuide: (params: {
    targetType: UpgradeTargetType;
    targetName: string;
    fromVersion: string;
    toVersion: string;
  }) => {
    const qs = new URLSearchParams(params).toString();
    return fetchApi<RollbackGuideDto>(API_ROUTES.OPS.VERSIONING.path('rollback-guide', qs));
  },
  getReleaseReadiness: () =>
    fetchApi<ReleaseReadinessDto>(API_ROUTES.OPS.VERSIONING.path('release-readiness')),
  getPilotFeedback: (filters?: { severity?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters?.severity) params.set('severity', filters.severity);
    if (filters?.status) params.set('status', filters.status);
    return fetchApi<PilotFeedbackListDto>(API_ROUTES.OPS.VERSIONING.path('pilot-feedback', params.toString()));
  },
  createPilotFeedback: (payload: CreatePilotFeedbackInput) =>
    fetchApi<PilotFeedbackItemDto>(API_ROUTES.OPS.VERSIONING.path('pilot-feedback'), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePilotFeedback: (id: string | number, payload: UpdatePilotFeedbackInput) =>
    fetchApi<PilotFeedbackItemDto>(API_ROUTES.OPS.VERSIONING.path(`pilot-feedback/${id}`), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
