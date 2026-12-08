import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  CompatibilityMatrixDto,
  ConfigItemDto,
  CreatePilotFeedbackInput,
  DeprecationItemDto,
  DynamicSettingGroupDto,
  DynamicSettingItemDto,
  InfraCapabilityKeyDto,
  InstalledModulesResponseDto,
  ModuleStatesListResponseDto,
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
  ToggleInfraResponseDto,
  ToggleModuleResponseDto,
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
  moduleStates: ['monitoring', 'settings', 'module-states'] as const,
  ownership: ['monitoring', 'system-ops', 'ownership'] as const,
  secrets: ['monitoring', 'system-ops', 'secrets'] as const,
  configuration: ['monitoring', 'system-ops', 'configuration'] as const,
  dynamicSettings: ['monitoring', 'settings', 'list'] as const,
  dynamicSettingGroups: ['monitoring', 'settings', 'groups'] as const,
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
  getSystemInfo: () => monitoringFetchApi<SystemInfoDto>(MONITORING_API_PATHS.OPS.SYSTEM_INFO),
  getPackages: () => monitoringFetchApi<PackageSummaryDto[]>(MONITORING_API_PATHS.OPS.PACKAGES),
  executePackageAction: (packageId: string, actionId: string, body?: Record<string, unknown>) =>
    monitoringFetchApi<PackageActionResultDto>(MONITORING_API_PATHS.OPS.EXECUTE_ACTION(packageId, actionId), {
      method: 'POST',
      body: body ? JSON.stringify(body) : JSON.stringify({}),
    }),
  getModules: () => monitoringFetchApi<InstalledModulesResponseDto>(MONITORING_API_PATHS.OPS.MODULES),
  getModuleStates: () =>
    monitoringFetchApi<ModuleStatesListResponseDto>(MONITORING_API_PATHS.SETTINGS.MODULES),
  toggleModuleState: (
    moduleName: string,
    payload: { enabled: boolean; reason?: string; cascade?: boolean; withDependencies?: boolean },
  ) =>
    monitoringFetchApi<ToggleModuleResponseDto>(MONITORING_API_PATHS.SETTINGS.MODULE_TOGGLE(moduleName), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  toggleInfraCapability: (
    key: InfraCapabilityKeyDto,
    payload: { enabled: boolean; reason?: string },
  ) =>
    monitoringFetchApi<ToggleInfraResponseDto>(MONITORING_API_PATHS.SETTINGS.INFRA_TOGGLE(key), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getOwnership: () => monitoringFetchApi<OwnershipAuditReportDto>(MONITORING_API_PATHS.OPS.OWNERSHIP),
  getSecrets: () => monitoringFetchApi<SecretItemMetaDto[]>(MONITORING_API_PATHS.OPS.SECRETS),
  getConfiguration: () => monitoringFetchApi<ConfigItemDto[]>(MONITORING_API_PATHS.OPS.CONFIGURATION),
  getDynamicSettings: () =>
    monitoringFetchApi<DynamicSettingItemDto[]>(MONITORING_API_PATHS.SETTINGS.LIST),
  getDynamicSettingGroups: () =>
    monitoringFetchApi<DynamicSettingGroupDto[]>(MONITORING_API_PATHS.SETTINGS.GROUPS),
  updateDynamicSetting: (key: string, value: unknown) =>
    monitoringFetchApi<DynamicSettingItemDto>(MONITORING_API_PATHS.SETTINGS.UPDATE(key), {
      method: 'PUT',
      body: JSON.stringify({ value }),
    }),
  bulkUpdateDynamicSettings: (items: Array<{ key: string; value: unknown }>) =>
    monitoringFetchApi<DynamicSettingItemDto[]>(MONITORING_API_PATHS.SETTINGS.BULK, {
      method: 'PUT',
      body: JSON.stringify({ items }),
    }),

  // Versioning
  getMatrix: () => monitoringFetchApi<CompatibilityMatrixDto>(MONITORING_API_PATHS.OPS.VERSIONING.path('matrix')),
  getUpdates: () => monitoringFetchApi<UpdatesReportDto>(MONITORING_API_PATHS.OPS.VERSIONING.path('updates')),
  getDeprecations: () => monitoringFetchApi<DeprecationItemDto[]>(MONITORING_API_PATHS.OPS.VERSIONING.path('deprecations')),
  getHistory: (limit = 25) =>
    monitoringFetchApi<UpgradeHistoryItemDto[]>(MONITORING_API_PATHS.OPS.VERSIONING.path('history', `limit=${limit}`)),
  getProjects: (priority?: string) => {
    const qs = priority ? new URLSearchParams({ priority }).toString() : '';
    return monitoringFetchApi<ProjectFleetReportDto>(MONITORING_API_PATHS.OPS.VERSIONING.path('projects', qs));
  },
  reportProject: (payload: ReportProjectInput) =>
    monitoringFetchApi<unknown>(MONITORING_API_PATHS.OPS.VERSIONING.path('projects/report'), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  previewUpgrade: (payload: { targetType: UpgradeTargetType; targetName: string; toVersion?: string }) =>
    monitoringFetchApi<UpgradePreviewDto>(MONITORING_API_PATHS.OPS.VERSIONING.path('preview'), {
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
    monitoringFetchApi<unknown>(MONITORING_API_PATHS.OPS.VERSIONING.path('upgrade'), {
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
    return monitoringFetchApi<RollbackGuideDto>(MONITORING_API_PATHS.OPS.VERSIONING.path('rollback-guide', qs));
  },
  getReleaseReadiness: () =>
    monitoringFetchApi<ReleaseReadinessDto>(MONITORING_API_PATHS.OPS.VERSIONING.path('release-readiness')),
  getPilotFeedback: (filters?: { severity?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters?.severity) params.set('severity', filters.severity);
    if (filters?.status) params.set('status', filters.status);
    return monitoringFetchApi<PilotFeedbackListDto>(MONITORING_API_PATHS.OPS.VERSIONING.path('pilot-feedback', params.toString()));
  },
  createPilotFeedback: (payload: CreatePilotFeedbackInput) =>
    monitoringFetchApi<PilotFeedbackItemDto>(MONITORING_API_PATHS.OPS.VERSIONING.path('pilot-feedback'), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePilotFeedback: (id: string | number, payload: UpdatePilotFeedbackInput) =>
    monitoringFetchApi<PilotFeedbackItemDto>(MONITORING_API_PATHS.OPS.VERSIONING.path(`pilot-feedback/${id}`), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
