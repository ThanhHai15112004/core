import { env } from './env.js';

export type DrTopologyMode = 'BACKUP_RESTORE' | 'PILOT_LIGHT' | 'WARM_STANDBY' | 'HOT_STANDBY';
export type DrDnsProviderMode = 'none' | 'cloudflare' | 'webhook';
export type DrDnsRecordType = 'A' | 'AAAA' | 'CNAME';

const ALLOWED_TOPOLOGY_MODES: readonly DrTopologyMode[] = [
  'BACKUP_RESTORE',
  'PILOT_LIGHT',
  'WARM_STANDBY',
  'HOT_STANDBY',
];

function resolveDnsProviderMode(raw: string): DrDnsProviderMode {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'cloudflare' || normalized === 'webhook') {
    return normalized;
  }
  return 'none';
}

function resolveDnsRecordType(raw: string): DrDnsRecordType {
  const normalized = raw.trim().toUpperCase();
  if (normalized === 'A' || normalized === 'AAAA' || normalized === 'CNAME') {
    return normalized;
  }
  return 'CNAME';
}

const DEFAULT_RECONCILE_TABLES = ['users', 'roles', 'permissions', 'files', 'backup_records'];

const numberOr = (key: string, fallback: number): number => {
  const raw = env(key, false);
  return raw === '' ? fallback : env.number(key);
};

const booleanOr = (key: string, fallback: boolean): boolean =>
  env(key, false) ? env.boolean(key) : fallback;

const listOr = (key: string, fallback: string[]): string[] => {
  const raw = env(key, false);
  if (!raw) return fallback;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

function resolveTopologyMode(raw: string): DrTopologyMode {
  const normalized = raw.trim().toUpperCase() as DrTopologyMode;
  return ALLOWED_TOPOLOGY_MODES.includes(normalized) ? normalized : 'WARM_STANDBY';
}

/** Cấu hình Disaster Recovery (Mục 13.7 — Opt-in theo dự án). */
export const drConfig = () => {
  const rpoTargetSeconds = Math.min(604_800, Math.max(1, numberOr('DR_RPO_TARGET_SECONDS', 900)));
  const rtoTargetSeconds = Math.min(604_800, Math.max(1, numberOr('DR_RTO_TARGET_SECONDS', 1800)));
  const drillIntervalDays = Math.min(365, Math.max(1, numberOr('DR_DRILL_INTERVAL_DAYS', 30)));
  const rawDriver = (env('DR_STORAGE_DRIVER', false) || 'local').trim().toLowerCase();

  return {
    enabled: booleanOr('DR_ENABLED', false),
    topologyMode: resolveTopologyMode(env('DR_TOPOLOGY_MODE', false) || 'WARM_STANDBY'),
    rpoTargetSeconds,
    rtoTargetSeconds,
    primarySite: {
      code: (env('DR_PRIMARY_SITE_CODE', false) || 'dc-primary').trim(),
      name: (env('DR_PRIMARY_SITE_NAME', false) || 'Primary Data Center').trim(),
      region: (env('DR_PRIMARY_REGION', false) || 'ap-southeast-1').trim(),
      endpoint: (env('DR_PRIMARY_ENDPOINT', false) || '').trim(),
    },
    drSite: {
      code: (env('DR_SECONDARY_SITE_CODE', false) || 'dc-dr').trim(),
      name: (env('DR_SECONDARY_SITE_NAME', false) || 'DR Standby Site').trim(),
      region: (env('DR_SECONDARY_REGION', false) || 'ap-southeast-2').trim(),
      endpoint: (env('DR_SECONDARY_ENDPOINT', false) || '').trim(),
    },
    db: {
      host: (env('DR_DB_HOST', false) || '').trim(),
      port: Math.max(0, numberOr('DR_DB_PORT', 0)),
      database: (env('DR_DB_DATABASE', false) || '').trim(),
      username: (env('DR_DB_USERNAME', false) || '').trim(),
      password: env('DR_DB_PASSWORD', false) || '',
    },
    storage: {
      driver: rawDriver === 's3' ? ('s3' as const) : ('local' as const),
      localPath: (env('DR_STORAGE_LOCAL_PATH', false) || './uploads-dr').trim(),
      prefix: (env('DR_STORAGE_PREFIX', false) || 'dr-replica').replace(/^\/+|\/+$/g, ''),
      s3Endpoint: (env('DR_STORAGE_S3_ENDPOINT', false) || '').trim(),
      s3Region: (env('DR_STORAGE_S3_REGION', false) || '').trim(),
      s3Bucket: (env('DR_STORAGE_S3_BUCKET', false) || '').trim(),
      s3AccessKeySecret: env('DR_STORAGE_S3_ACCESS_KEY', false) || '',
      s3SecretKey: env('DR_STORAGE_S3_SECRET_KEY', false) || '',
    },
    syncCron: (env('DR_SYNC_CRON', false) || '*/15 * * * *').trim(),
    drillCron: (env('DR_DRILL_CRON', false) || '0 5 1 * *').trim(),
    drillIntervalDays,
    autoExecuteScheduledDrill: booleanOr('DR_AUTO_EXECUTE_DRILL', false),
    liveSwitchEnabled: booleanOr('DR_LIVE_SWITCH_ENABLED', false),
    switchWebhookUrl: (env('DR_SWITCH_WEBHOOK_URL', false) || '').trim(),
    switchWebhookSecret: env('DR_SWITCH_WEBHOOK_SECRET', false) || '',
    switchWebhookTimeoutMs: Math.min(
      60_000,
      Math.max(500, numberOr('DR_SWITCH_WEBHOOK_TIMEOUT_MS', 10_000)),
    ),
    requireTargetHealthBeforeSwitch: booleanOr('DR_REQUIRE_TARGET_HEALTH_BEFORE_SWITCH', false),
    dns: {
      provider: resolveDnsProviderMode(env('DR_DNS_PROVIDER', false) || 'none'),
      apiBaseUrl: (env('DR_DNS_API_BASE_URL', false) || 'https://api.cloudflare.com/client/v4')
        .trim()
        .replace(/\/+$/, ''),
      apiTokenSecret: env('DR_DNS_API_TOKEN', false) || '',
      zoneId: (env('DR_DNS_ZONE_ID', false) || '').trim(),
      recordId: (env('DR_DNS_RECORD_ID', false) || '').trim(),
      recordName: (env('DR_DNS_RECORD_NAME', false) || '').trim(),
      recordType: resolveDnsRecordType(env('DR_DNS_RECORD_TYPE', false) || 'CNAME'),
      ttl: Math.min(86_400, Math.max(30, numberOr('DR_DNS_TTL', 60))),
      proxied: booleanOr('DR_DNS_PROXIED', false),
      primaryTarget: (env('DR_DNS_PRIMARY_TARGET', false) || '').trim(),
      drTarget: (env('DR_DNS_DR_TARGET', false) || '').trim(),
    },
    reconcileTables: listOr('DR_RECONCILE_TABLES', DEFAULT_RECONCILE_TABLES),
  };
};

export type DrConfig = ReturnType<typeof drConfig>;
