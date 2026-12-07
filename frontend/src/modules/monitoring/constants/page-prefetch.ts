import type { QueryClient, QueryKey } from '@tanstack/react-query';
import {
  QUERY_STALE_BY_TIER_MS,
  type QueryTier,
  type TimeRange,
} from '@core/constants/ui.constants';
import { resolveTimeRange } from '@core/data';
import type { JobsRange } from '../types/jobs-ops.types';
import type { MessagingRange } from '../types/messaging-ops.types';
import type { SchedulerRange } from '../types/scheduler-ops.types';
import type { WorkerRange } from '../types/worker-ops.types';
import { getMonitoringPageDef, type MonitoringPageId } from './navigation';
import { preloadMonitoringPage } from './page-loaders';

export const SIDEBAR_PREFETCH_DELAY_MS = 150;

export interface MonitoringPrefetchContext {
  readonly range: TimeRange;
  readonly includeInternal: boolean;
}

interface PrefetchSpec {
  readonly queryKey: QueryKey;
  readonly queryFn: () => Promise<unknown>;
  readonly tier: QueryTier;
}

let pendingPrefetchTimer: ReturnType<typeof setTimeout> | null = null;

async function resolvePrefetchSpec(
  pageId: MonitoringPageId,
  ctx: MonitoringPrefetchContext,
): Promise<PrefetchSpec | null> {
  const pageRange = resolveTimeRange(ctx.range, getMonitoringPageDef(pageId).ranges);

  switch (pageId) {
    case 'health': {
      const { HEALTH_KEYS, healthApi } = await import('../services/health.api');
      return { queryKey: HEALTH_KEYS.details, queryFn: healthApi.getDetails, tier: 'live' };
    }
    case 'alerts': {
      const { METRICS_OPS_KEYS, metricsOpsApi } = await import('../services/metrics-ops.api');
      return {
        queryKey: METRICS_OPS_KEYS.overview(pageRange),
        queryFn: () => metricsOpsApi.getOverview(pageRange),
        tier: 'live',
      };
    }
    case 'incidents': {
      const { INCIDENTS_OPS_KEYS, incidentsOpsApi } = await import('../services/incidents-ops.api');
      return {
        queryKey: INCIDENTS_OPS_KEYS.overview,
        queryFn: incidentsOpsApi.getOverview,
        tier: 'live',
      };
    }
    case 'traffic': {
      const { TRAFFIC_KEYS, trafficApi } = await import('../services/traffic.api');
      return {
        queryKey: TRAFFIC_KEYS.summary(pageRange, ctx.includeInternal),
        queryFn: () => trafficApi.getSummary({ range: pageRange, includeInternal: ctx.includeInternal }),
        tier: 'live',
      };
    }
    case 'performance': {
      const { PERFORMANCE_KEYS, performanceApi } = await import('../services/performance.api');
      return {
        queryKey: PERFORMANCE_KEYS.overview(pageRange),
        queryFn: () => performanceApi.getOverview(pageRange),
        tier: 'live',
      };
    }
    case 'resilience': {
      const { HTTP_CLIENT_OPS_KEYS, httpClientOpsApi } = await import(
        '../services/http-client-ops.api'
      );
      return {
        queryKey: HTTP_CLIENT_OPS_KEYS.overview,
        queryFn: httpClientOpsApi.getOverview,
        tier: 'live',
      };
    }
    case 'database': {
      const { DATABASE_OPS_KEYS, databaseOpsApi } = await import('../services/database-ops.api');
      return {
        queryKey: DATABASE_OPS_KEYS.overview(pageRange),
        queryFn: () => databaseOpsApi.getOverview(pageRange),
        tier: 'live',
      };
    }
    case 'cache': {
      const { CACHE_OPS_KEYS, cacheOpsApi } = await import('../services/cache-ops.api');
      return {
        queryKey: CACHE_OPS_KEYS.overview(pageRange),
        queryFn: () => cacheOpsApi.getOverview(pageRange),
        tier: 'live',
      };
    }
    case 'storage': {
      const { STORAGE_OPS_KEYS, storageOpsApi } = await import('../services/storage-ops.api');
      return {
        queryKey: STORAGE_OPS_KEYS.overview(pageRange),
        queryFn: () => storageOpsApi.getOverview(pageRange),
        tier: 'live',
      };
    }
    case 'workers': {
      const { WORKER_OPS_KEYS, workerOpsApi } = await import('../services/worker-ops.api');
      const workerRange = pageRange as WorkerRange;
      return {
        queryKey: WORKER_OPS_KEYS.overview(workerRange),
        queryFn: () => workerOpsApi.getOverview(workerRange),
        tier: 'live',
      };
    }
    case 'jobs': {
      const { JOBS_OPS_KEYS, jobsOpsApi } = await import('../services/jobs-ops.api');
      const jobsRange = pageRange as JobsRange;
      return {
        queryKey: JOBS_OPS_KEYS.overview(jobsRange),
        queryFn: () => jobsOpsApi.getOverview(jobsRange),
        tier: 'live',
      };
    }
    case 'scheduler': {
      const { SCHEDULER_OPS_KEYS, schedulerOpsApi } = await import('../services/scheduler-ops.api');
      const schedulerRange = pageRange as SchedulerRange;
      return {
        queryKey: SCHEDULER_OPS_KEYS.overview(schedulerRange),
        queryFn: () => schedulerOpsApi.getOverview(schedulerRange),
        tier: 'live',
      };
    }
    case 'messaging': {
      const { MESSAGING_OPS_KEYS, messagingOpsApi } = await import('../services/messaging-ops.api');
      const messagingRange = pageRange as MessagingRange;
      return {
        queryKey: MESSAGING_OPS_KEYS.overview(messagingRange),
        queryFn: () => messagingOpsApi.getOverview(messagingRange),
        tier: 'live',
      };
    }
    case 'backups': {
      const { BACKUP_OPS_KEYS, backupOpsApi } = await import('../services/backup-ops.api');
      return {
        queryKey: BACKUP_OPS_KEYS.overview,
        queryFn: backupOpsApi.getOverview,
        tier: 'live',
      };
    }
    case 'dr': {
      const { DR_OPS_KEYS, drOpsApi } = await import('../services/dr-ops.api');
      return {
        queryKey: DR_OPS_KEYS.overview,
        queryFn: drOpsApi.getOverview,
        tier: 'live',
      };
    }
    case 'releases': {
      const { SYSTEM_OPS_KEYS, systemOpsApi } = await import('../services/system-ops.api');
      return {
        queryKey: SYSTEM_OPS_KEYS.packages,
        queryFn: systemOpsApi.getPackages,
        tier: 'slow',
      };
    }
    case 'security': {
      const { SYSTEM_OPS_KEYS, systemOpsApi } = await import('../services/system-ops.api');
      return {
        queryKey: SYSTEM_OPS_KEYS.secrets,
        queryFn: systemOpsApi.getSecrets,
        tier: 'static',
      };
    }
    case 'overview':
    case 'runtimes':
    case 'logs':
    case 'traces':
    case 'audit':
    default:
      return null;
  }
}

export function cancelMonitoringPagePrefetch(): void {
  if (pendingPrefetchTimer !== null) {
    clearTimeout(pendingPrefetchTimer);
    pendingPrefetchTimer = null;
  }
}

/**
 * Làm nóng chunk JS ngay lập tức và trì hoãn 150ms trước khi prefetch dữ liệu chính của trang,
 * giúp tránh gọi API thừa khi người dùng chỉ rê chuột lướt qua Sidebar.
 */
export function scheduleMonitoringPagePrefetch(
  queryClient: QueryClient,
  pageId: MonitoringPageId,
  ctx: MonitoringPrefetchContext,
): void {
  preloadMonitoringPage(pageId);
  cancelMonitoringPagePrefetch();

  pendingPrefetchTimer = setTimeout(() => {
    pendingPrefetchTimer = null;
    void resolvePrefetchSpec(pageId, ctx)
      .then((spec) => {
        if (!spec) return;
        return queryClient.prefetchQuery({
          queryKey: spec.queryKey,
          queryFn: spec.queryFn,
          staleTime: QUERY_STALE_BY_TIER_MS[spec.tier],
        });
      })
      .catch(() => undefined);
  }, SIDEBAR_PREFETCH_DELAY_MS);
}
