import { useLiveQuery } from '@core/data';
import { consoleKeys } from '../../context/console-data-context';
import {
  fetchDeprecations,
  fetchInstalledModules,
  fetchPackages,
  fetchPilotFeedbacks,
  fetchProjectFleet,
  fetchReleaseReadiness,
  fetchVersionMatrix,
  fetchVersionUpdates,
} from '../../services/packages.api';

/**
 * Danh sách package hạ tầng — cùng key với dữ liệu chung của console (không gọi API hai lần), nhưng trả về
 * cả trạng thái loading / lỗi để trang tự hiển thị.
 */
export function usePackagesQuery() {
  return useLiveQuery(consoleKeys.packages, fetchPackages, { tier: 'slow' });
}

export function useInstalledModulesQuery() {
  return useLiveQuery(['console', 'modules'], fetchInstalledModules, { tier: 'slow' });
}

export function useVersionMatrixQuery() {
  return useLiveQuery(['console', 'versioning', 'matrix'], fetchVersionMatrix, { tier: 'slow' });
}

export function useVersionUpdatesQuery() {
  return useLiveQuery(['console', 'versioning', 'updates'], fetchVersionUpdates, { tier: 'slow' });
}

export function useDeprecationsQuery() {
  return useLiveQuery(['console', 'versioning', 'deprecations'], fetchDeprecations, { tier: 'slow' });
}

export function useProjectFleetQuery() {
  return useLiveQuery(['console', 'versioning', 'fleet'], fetchProjectFleet, { tier: 'slow' });
}

export function useReleaseReadinessQuery() {
  return useLiveQuery(['console', 'versioning', 'release-readiness'], fetchReleaseReadiness, {
    tier: 'slow',
  });
}

export function usePilotFeedbacksQuery() {
  return useLiveQuery(['console', 'versioning', 'pilot-feedback'], fetchPilotFeedbacks, {
    tier: 'slow',
  });
}
