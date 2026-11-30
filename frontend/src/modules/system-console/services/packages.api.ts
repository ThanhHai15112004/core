import { fetchApi } from '../../../core/services/api';
import { API_ROUTES } from '../../../routes/index';
import type {
  CompatibilityMatrixReport,
  CoreV1ReleaseReadinessReport,
  DeprecationStatusItem,
  InstalledModulesResponse,
  PackageActionResult,
  PackageSummary,
  PilotFeedbackItem,
  PilotFeedbackSummary,
  ProjectFleetSummary,
  UpdatesCheckReport,
  UpgradePreviewReport,
} from '../types/packages.types';

/** Package hạ tầng đã đăng ký (`ManageablePackage`) và trạng thái — mục Governance → Packages. */
export function fetchPackages(): Promise<PackageSummary[]> {
  return fetchApi<PackageSummary[]>(API_ROUTES.OPS.PACKAGES);
}

/** Danh sách module đã cài đặt (Core & Project) kèm tên, version và trạng thái. */
export function fetchInstalledModules(): Promise<InstalledModulesResponse> {
  return fetchApi<InstalledModulesResponse>(API_ROUTES.OPS.MODULES);
}

export function executePackageAction(
  packageId: string,
  actionId: string,
  params?: unknown,
): Promise<PackageActionResult> {
  return fetchApi<PackageActionResult>(API_ROUTES.OPS.EXECUTE_ACTION(packageId, actionId), {
    method: 'POST',
    body: JSON.stringify(params ?? {}),
  });
}

const V = API_ROUTES.OPS.VERSIONING.path;

export function fetchVersionMatrix(): Promise<CompatibilityMatrixReport> {
  return fetchApi<CompatibilityMatrixReport>(V('matrix'));
}

export function fetchVersionUpdates(): Promise<UpdatesCheckReport> {
  return fetchApi<UpdatesCheckReport>(V('updates'));
}

export function previewUpgrade(payload: {
  targetType: 'CORE' | 'MODULE';
  targetName: string;
  toVersion?: string;
}): Promise<UpgradePreviewReport> {
  return fetchApi<UpgradePreviewReport>(V('preview'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function applyUpgrade(payload: {
  targetType: 'CORE' | 'MODULE';
  targetName: string;
  toVersion?: string;
  allowBreaking?: boolean;
  confirm: 'UPGRADE';
}): Promise<{ upgradeCode: string; targetName: string; toVersion: string }> {
  return fetchApi<{ upgradeCode: string; targetName: string; toVersion: string }>(V('upgrade'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchDeprecations(): Promise<DeprecationStatusItem[]> {
  return fetchApi<DeprecationStatusItem[]>(V('deprecations'));
}

export function fetchProjectFleet(): Promise<ProjectFleetSummary> {
  return fetchApi<ProjectFleetSummary>(V('projects'));
}

export function fetchReleaseReadiness(): Promise<CoreV1ReleaseReadinessReport> {
  return fetchApi<CoreV1ReleaseReadinessReport>(V('release-readiness'));
}

export function fetchPilotFeedbacks(): Promise<PilotFeedbackSummary> {
  return fetchApi<PilotFeedbackSummary>(V('pilot-feedback'));
}

export function submitPilotFeedback(payload: {
  projectCode: string;
  moduleName?: string | null;
  severity: PilotFeedbackItem['severity'];
  category: PilotFeedbackItem['category'];
  reporter: string;
  title: string;
  description?: string | null;
}): Promise<PilotFeedbackItem> {
  return fetchApi<PilotFeedbackItem>(V('pilot-feedback'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updatePilotFeedbackStatus(
  id: number | string,
  payload: {
    status: PilotFeedbackItem['status'];
    resolutionNote?: string | null;
    resolvedBy?: string | null;
  },
): Promise<PilotFeedbackItem> {
  return fetchApi<PilotFeedbackItem>(V(`pilot-feedback/${id}`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
