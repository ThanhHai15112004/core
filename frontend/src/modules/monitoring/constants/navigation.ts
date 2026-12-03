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
  specFile: string;
  ranges?: readonly TimeRange[];
  keywords: readonly string[];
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
  { id: 'overview', group: 'watch', icon: LayoutDashboard, specFile: '01-system-ops.md', ranges: OVERVIEW_RANGES, keywords: ['home', 'summary', 'command', 'status'] },
  { id: 'health', group: 'watch', icon: Activity, specFile: '02-health.md', keywords: ['live', 'ready', 'probe', 'k8s'] },
  { id: 'alerts', group: 'watch', icon: BellRing, specFile: '06-metrics-ops.md', ranges: METRICS_RANGES, keywords: ['metrics', 'rules', 'firing', 'p95'] },
  { id: 'incidents', group: 'watch', icon: ShieldAlert, specFile: '18-incidents-ops.md', keywords: ['p1', 'p2', 'siem', 'runbook', 'postmortem'] },

  // 2. Debug & Trace
  { id: 'logs', group: 'debug', icon: FileText, specFile: '17-logs-ops.md', ranges: LOGS_RANGES, keywords: ['tail', 'stream', 'error', 'level'] },
  { id: 'traces', group: 'debug', icon: GitBranch, specFile: '17-logs-ops.md', ranges: LOGS_RANGES, keywords: ['span', 'waterfall', 'slow', 'request', 'correlation'] },
  { id: 'audit', group: 'debug', icon: FileSearch, specFile: '17-logs-ops.md', keywords: ['operations', 'history', 'actor', 'security'] },

  // 3. Traffic & Runtimes
  { id: 'traffic', group: 'traffic', icon: Globe, specFile: '04-traffic.md', ranges: TIME_RANGES, keywords: ['http', 'endpoints', 'gateway', 'rps', '5xx'] },
  { id: 'performance', group: 'traffic', icon: Gauge, specFile: '05-performance.md', ranges: TIME_RANGES, keywords: ['bottleneck', 'slo', 'gc', 'memory', 'cpu'] },
  { id: 'resilience', group: 'traffic', icon: Network, specFile: '13-http-client-ops.md', keywords: ['http-client', 'circuit', 'retry', 'bulkhead', 'outbound'] },
  { id: 'runtimes', group: 'traffic', icon: Cpu, specFile: '03-runtimes.md', ranges: OVERVIEW_RANGES, keywords: ['api', 'worker', 'scheduler', 'cli', 'hpa', 'autoscaling'] },

  // 4. Data & Storage
  { id: 'database', group: 'data', icon: Database, specFile: '07-database-ops.md', ranges: OVERVIEW_RANGES, keywords: ['sql', 'postgres', 'mysql', 'slow', 'lock', 'migration', 'replica'] },
  { id: 'cache', group: 'data', icon: Zap, specFile: '08-cache-ops.md', ranges: OVERVIEW_RANGES, keywords: ['redis', 'keys', 'namespace', 'eviction', 'hotkey'] },
  { id: 'storage', group: 'data', icon: HardDrive, specFile: '09-storage-ops.md', ranges: OVERVIEW_RANGES, keywords: ['s3', 'bucket', 'objects', 'multipart', 'lifecycle'] },

  // 5. Background & Async
  { id: 'workers', group: 'background', icon: Boxes, specFile: '14-worker-ops.md', ranges: OVERVIEW_RANGES, keywords: ['queue', 'bullmq', 'concurrency', 'drain'] },
  { id: 'jobs', group: 'background', icon: ListChecks, specFile: '16-jobs-ops.md', ranges: OVERVIEW_RANGES, keywords: ['retry', 'stalled', 'failed', 'payload'] },
  { id: 'scheduler', group: 'background', icon: Clock, specFile: '15-scheduler-ops.md', ranges: SCHEDULER_RANGES, keywords: ['cron', 'task', 'missed', 'timeline'] },
  { id: 'messaging', group: 'background', icon: Radio, specFile: '12-messaging-ops.md', ranges: OVERVIEW_RANGES, keywords: ['broker', 'dlq', 'dead-letter', 'domain-events'] },

  // 6. Continuity & Platform
  { id: 'backups', group: 'platform', icon: ArchiveRestore, specFile: '10-backup-ops.md', keywords: ['restore', 'drill', 'retention', 'versioning'] },
  { id: 'dr', group: 'platform', icon: RefreshCw, specFile: '11-dr-ops.md', keywords: ['disaster', 'rpo', 'rto', 'failover', 'failback'] },
  { id: 'releases', group: 'platform', icon: Package, specFile: '19-modules-releases.md', keywords: ['packages', 'modules', 'upgrade', 'versioning', 'fleet'] },
  { id: 'security', group: 'platform', icon: ShieldCheck, specFile: '20-security-config.md', keywords: ['jwt', 'secrets', 'config', 'env'] },
];

const PAGE_MAP = new Map<MonitoringPageId, MonitoringPageDef>(MONITORING_PAGES.map((p) => [p.id, p]));

const LEGACY_SECTION_ALIAS: Record<string, MonitoringPageId> = {
  'http-traffic': 'traffic',
  'metrics-alerts': 'alerts',
  'http-client': 'resilience',
  worker: 'workers',
  packages: 'releases',
  secrets: 'security',
  configuration: 'security',
  runtime: 'runtimes',
};

export function resolveMonitoringPage(raw: string | null | undefined): MonitoringPageId {
  if (!raw) return 'overview';
  const seg = raw.trim().replace(/^\/+/, '').split(/[/?]/)[0]?.toLowerCase() ?? '';
  const mapped = LEGACY_SECTION_ALIAS[seg] ?? seg;
  return PAGE_MAP.has(mapped as MonitoringPageId) ? (mapped as MonitoringPageId) : 'overview';
}

export function getMonitoringPageDef(id: MonitoringPageId): MonitoringPageDef {
  return PAGE_MAP.get(id) ?? MONITORING_PAGES[0];
}
