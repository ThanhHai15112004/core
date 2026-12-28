import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  ArchiveRestore,
  BellRing,
  Boxes,
  Clock,
  Cpu,
  Database,
  FileSearch,
  FileText,
  Gauge,
  GitBranch,
  Globe,
  HardDrive,
  LayoutDashboard,
  ListChecks,
  Network,
  Package,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { TIME_RANGES, type TimeRange } from '@core/constants/ui.constants';
import { MONITORING_BASE_PATH } from './monitoring.constants';

export type MonitoringGroupId = 'watch' | 'debug' | 'traffic' | 'data' | 'background' | 'platform';

export type MonitoringPageId =
  | 'overview'
  | 'health'
  | 'alerts'
  | 'incidents'
  | 'logs'
  | 'traces'
  | 'audit'
  | 'traffic'
  | 'performance'
  | 'resilience'
  | 'runtimes'
  | 'database'
  | 'cache'
  | 'storage'
  | 'workers'
  | 'jobs'
  | 'scheduler'
  | 'messaging'
  | 'backups'
  | 'dr'
  | 'releases'
  | 'security';

export interface MonitoringPageDef {
  id: MonitoringPageId;
  group: MonitoringGroupId;
  icon: LucideIcon;
  ranges?: readonly TimeRange[];
  keywords: readonly string[];
  /** Module mà trang cần; tất cả đều tắt thì trang ẩn. Rỗng là luôn hiện. */
  modules: readonly string[];
}

export const OVERVIEW_RANGES: readonly TimeRange[] = ['15m', '1h', '6h', '24h'];
export const METRICS_RANGES: readonly TimeRange[] = ['5m', '15m', '1h', '6h', '24h'];
export const LOGS_RANGES: readonly TimeRange[] = ['15m', '1h', '6h', '24h', '7d'];
export const SCHEDULER_RANGES: readonly TimeRange[] = ['1h', '6h', '24h', '7d'];

export const MONITORING_GROUPS: readonly { id: MonitoringGroupId; defaultCollapsed?: boolean }[] = [
  { id: 'watch' },
  { id: 'debug', defaultCollapsed: true },
  { id: 'traffic', defaultCollapsed: true },
  { id: 'data', defaultCollapsed: true },
  { id: 'background', defaultCollapsed: true },
  { id: 'platform', defaultCollapsed: true },
];

export const MONITORING_PAGES: readonly MonitoringPageDef[] = [
  // 1. Watch & Respond
  { id: 'overview', group: 'watch', icon: LayoutDashboard, modules: ['system-ops'], ranges: OVERVIEW_RANGES, keywords: ['home', 'summary', 'command', 'status'] },
  { id: 'health', group: 'watch', icon: Activity, modules: [], keywords: ['live', 'ready', 'probe', 'k8s'] },
  { id: 'alerts', group: 'watch', icon: BellRing, modules: ['metrics-ops'], ranges: METRICS_RANGES, keywords: ['metrics', 'rules', 'firing', 'p95'] },
  { id: 'incidents', group: 'watch', icon: ShieldAlert, modules: ['incidents-ops'], keywords: ['p1', 'p2', 'siem', 'runbook', 'postmortem'] },

  // 2. Debug & Trace
  { id: 'logs', group: 'debug', icon: FileText, modules: ['logs-ops'], ranges: LOGS_RANGES, keywords: ['tail', 'stream', 'error', 'level'] },
  { id: 'traces', group: 'debug', icon: GitBranch, modules: ['logs-ops'], ranges: LOGS_RANGES, keywords: ['span', 'waterfall', 'slow', 'request', 'correlation'] },
  { id: 'audit', group: 'debug', icon: FileSearch, modules: ['logs-ops'], keywords: ['operations', 'history', 'actor', 'security'] },

  // 3. Traffic & Runtimes
  { id: 'traffic', group: 'traffic', icon: Globe, modules: ['traffic'], ranges: TIME_RANGES, keywords: ['http', 'endpoints', 'gateway', 'rps', '5xx'] },
  { id: 'performance', group: 'traffic', icon: Gauge, modules: ['performance'], ranges: TIME_RANGES, keywords: ['bottleneck', 'slo', 'gc', 'memory', 'cpu'] },
  { id: 'resilience', group: 'traffic', icon: Network, modules: ['http-client-ops'], keywords: ['http-client', 'circuit', 'retry', 'bulkhead', 'outbound'] },
  { id: 'runtimes', group: 'traffic', icon: Cpu, modules: ['runtimes'], ranges: OVERVIEW_RANGES, keywords: ['api', 'worker', 'scheduler', 'cli', 'hpa', 'autoscaling'] },

  // 4. Data & Storage
  { id: 'database', group: 'data', icon: Database, modules: ['database-ops'], ranges: OVERVIEW_RANGES, keywords: ['sql', 'postgres', 'mysql', 'slow', 'lock', 'migration', 'replica'] },
  { id: 'cache', group: 'data', icon: Zap, modules: ['cache-ops'], ranges: OVERVIEW_RANGES, keywords: ['redis', 'keys', 'namespace', 'eviction', 'hotkey'] },
  { id: 'storage', group: 'data', icon: HardDrive, modules: ['storage-ops'], ranges: OVERVIEW_RANGES, keywords: ['s3', 'bucket', 'objects', 'multipart', 'lifecycle'] },

  // 5. Background & Async
  { id: 'workers', group: 'background', icon: Boxes, modules: ['worker-ops'], ranges: OVERVIEW_RANGES, keywords: ['queue', 'bullmq', 'concurrency', 'drain'] },
  { id: 'jobs', group: 'background', icon: ListChecks, modules: ['jobs-ops'], ranges: OVERVIEW_RANGES, keywords: ['retry', 'stalled', 'failed', 'payload'] },
  { id: 'scheduler', group: 'background', icon: Clock, modules: ['scheduler-ops'], ranges: SCHEDULER_RANGES, keywords: ['cron', 'task', 'missed', 'timeline'] },
  { id: 'messaging', group: 'background', icon: Radio, modules: ['messaging-ops'], ranges: OVERVIEW_RANGES, keywords: ['broker', 'dlq', 'dead-letter', 'domain-events'] },

  // 6. Continuity & Platform
  { id: 'backups', group: 'platform', icon: ArchiveRestore, modules: ['backup-ops'], keywords: ['restore', 'drill', 'retention', 'versioning'] },
  { id: 'dr', group: 'platform', icon: RefreshCw, modules: ['dr-ops'], keywords: ['disaster', 'rpo', 'rto', 'failover', 'failback'] },
  { id: 'releases', group: 'platform', icon: Package, modules: ['system-ops'], keywords: ['packages', 'modules', 'upgrade', 'versioning', 'fleet'] },
  { id: 'security', group: 'platform', icon: ShieldCheck, modules: ['system-ops'], keywords: ['jwt', 'secrets', 'config', 'env'] },
];

const PAGE_MAP = new Map<MonitoringPageId, MonitoringPageDef>(MONITORING_PAGES.map((p) => [p.id, p]));

export const LEGACY_SECTION_ALIAS: Record<string, MonitoringPageId> = {
  'http-traffic': 'traffic',
  'metrics-alerts': 'alerts',
  'http-client': 'resilience',
  worker: 'workers',
  packages: 'releases',
  secrets: 'security',
  configuration: 'security',
  runtime: 'runtimes',
};

export function getMonitoringPagePath(id: MonitoringPageId): string {
  return id === 'overview' ? MONITORING_BASE_PATH : `${MONITORING_BASE_PATH}/${id}`;
}

export function resolveMonitoringPage(raw: string | null | undefined): MonitoringPageId {
  if (!raw) return 'overview';
  const seg = raw.trim().replace(/^\/+/, '').split(/[/?]/)[0]?.toLowerCase() ?? '';
  const mapped = LEGACY_SECTION_ALIAS[seg] ?? seg;
  return PAGE_MAP.has(mapped as MonitoringPageId) ? (mapped as MonitoringPageId) : 'overview';
}

export function getMonitoringPageDef(id: MonitoringPageId): MonitoringPageDef {
  return PAGE_MAP.get(id) ?? MONITORING_PAGES[0];
}
