import { env } from './env.js';

export type SearchEngineDriverMode = 'DATABASE' | 'ELASTICSEARCH' | 'OPENSEARCH';

const numberOr = (key: string, fallback: number): number => {
  const raw = env(key, false);
  return raw === '' ? fallback : env.number(key);
};

const booleanOr = (key: string, fallback: boolean): boolean =>
  env(key, false) ? env.boolean(key) : fallback;

function resolveSearchDriver(raw: string): SearchEngineDriverMode {
  const upper = raw.trim().toUpperCase();
  if (upper === 'ELASTICSEARCH' || upper === 'OPENSEARCH') {
    return upper;
  }
  return 'DATABASE';
}

/**
 * Cấu hình tích hợp hạ tầng bên ngoài (SMTP/Email, SMS, Push/FCM/WebPush,
 * Google/Microsoft Calendar, Elasticsearch/OpenSearch, ClamAV).
 * Tập trung tại @packages/config để tuân thủ tuyệt đối không đọc process.env trực tiếp trong modules.
 */
export const integrationsConfig = () => ({
  email: {
    provider: (env('MAIL_PROVIDER', false) || 'CONSOLE').trim().toUpperCase(),
    smtpHost: (env('SMTP_HOST', false) || '').trim(),
    smtpPort: Math.max(1, numberOr('SMTP_PORT', 587)),
    smtpSecure: booleanOr('SMTP_SECURE', false),
    smtpRequireTls: booleanOr('SMTP_REQUIRE_TLS', false),
    smtpTlsRejectUnauthorized: booleanOr('SMTP_TLS_REJECT_UNAUTHORIZED', true),
    smtpUser: (env('SMTP_USER', false) || '').trim(),
    smtpPassword: env('SMTP_PASS', false) || '',
    apiUrl: (env('MAIL_API_URL', false) || '').trim(),
    apiKeySecret: env('MAIL_API_KEY', false) || '',
    fromAddress: (env('MAIL_FROM_ADDRESS', false) || 'no-reply@core.local').trim(),
    fromName: (env('MAIL_FROM_NAME', false) || 'Core Platform').trim(),
    timeoutMs: Math.min(60_000, Math.max(500, numberOr('MAIL_TIMEOUT_MS', 10_000))),
  },
  sms: {
    provider: (env('SMS_PROVIDER', false) || 'CONSOLE').trim().toUpperCase(),
    apiUrl: (env('SMS_API_URL', false) || '').trim(),
    accountSid: (env('SMS_ACCOUNT_SID', false) || '').trim(),
    apiKeySecret: env('SMS_API_KEY', false) || '',
    apiSecret: env('SMS_API_SECRET', false) || '',
    senderId: (env('SMS_SENDER_ID', false) || 'CORE').trim(),
    timeoutMs: Math.min(60_000, Math.max(500, numberOr('SMS_TIMEOUT_MS', 10_000))),
  },
  push: {
    provider: (env('PUSH_PROVIDER', false) || 'CONSOLE').trim().toUpperCase(),
    fcmProjectId: (env('FCM_PROJECT_ID', false) || '').trim(),
    fcmEndpoint: (env('FCM_ENDPOINT', false) || '').trim(),
    fcmAccessToken: env('FCM_ACCESS_TOKEN', false) || '',
    vapidPublicKey: (env('WEBPUSH_VAPID_PUBLIC_KEY', false) || '').trim(),
    vapidPrivateKeySecret: env('WEBPUSH_VAPID_PRIVATE_KEY', false) || '',
    vapidSubject: (env('WEBPUSH_VAPID_SUBJECT', false) || 'mailto:no-reply@core.local').trim(),
    webhookUrl: (env('PUSH_WEBHOOK_URL', false) || '').trim(),
    apiKeySecret: env('PUSH_API_KEY', false) || '',
    timeoutMs: Math.min(60_000, Math.max(500, numberOr('PUSH_TIMEOUT_MS', 10_000))),
  },
  calendar: {
    googleApiBaseUrl: (
      env('CALENDAR_GOOGLE_API_BASE_URL', false) || 'https://www.googleapis.com/calendar/v3'
    )
      .trim()
      .replace(/\/+$/, ''),
    googleAccessToken: env('CALENDAR_GOOGLE_ACCESS_TOKEN', false) || '',
    microsoftGraphBaseUrl: (
      env('CALENDAR_MICROSOFT_GRAPH_BASE_URL', false) || 'https://graph.microsoft.com/v1.0'
    )
      .trim()
      .replace(/\/+$/, ''),
    microsoftAccessToken: env('CALENDAR_MICROSOFT_ACCESS_TOKEN', false) || '',
    timeoutMs: Math.min(60_000, Math.max(500, numberOr('CALENDAR_HTTP_TIMEOUT_MS', 10_000))),
  },
  search: {
    driver: resolveSearchDriver(env('SEARCH_ENGINE_DRIVER', false) || 'DATABASE'),
    url: (env('SEARCH_ENGINE_URL', false) || '').trim().replace(/\/+$/, ''),
    indexPrefix: (env('SEARCH_ENGINE_INDEX_PREFIX', false) || 'core_search').trim(),
    username: (env('SEARCH_ENGINE_USERNAME', false) || '').trim(),
    password: env('SEARCH_ENGINE_PASSWORD', false) || '',
    apiKeySecret: env('SEARCH_ENGINE_API_KEY', false) || '',
    timeoutMs: Math.min(60_000, Math.max(500, numberOr('SEARCH_ENGINE_TIMEOUT_MS', 8_000))),
  },
  clamav: {
    enabled: booleanOr('CLAMAV_ENABLED', false),
    host: (env('CLAMAV_HOST', false) || '').trim(),
    port: Math.max(1, numberOr('CLAMAV_PORT', 3310)),
    timeoutMs: Math.min(60_000, Math.max(500, numberOr('CLAMAV_TIMEOUT_MS', 10_000))),
    failClosed: booleanOr('CLAMAV_FAIL_CLOSED', false),
  },
});

export type IntegrationsConfig = ReturnType<typeof integrationsConfig>;
