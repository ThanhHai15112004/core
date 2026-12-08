import type {
  InboundWebhookAuthType,
  InboundWebhookEventStatusName,
  InboundWebhookProviderStatusName,
  InboundWebhookSignatureFormat,
  WebhookDeliveryStatusName,
  WebhookEndpointStatusName,
  WebhookTriggerSource,
} from '../../services/admin-webhooks.api';

export type BadgeTone = 'ok' | 'warn' | 'crit' | 'info' | 'unknown';
export type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

export const ALL_FILTER = '__all__';

export const ENDPOINT_STATUSES: readonly WebhookEndpointStatusName[] = [
  'ACTIVE',
  'PAUSED',
  'AUTO_DISABLED',
];

export const DELIVERY_STATUSES: readonly WebhookDeliveryStatusName[] = [
  'PENDING',
  'RETRYING',
  'DELIVERED',
  'FAILED',
  'CANCELLED',
];

export const TRIGGER_SOURCES: readonly WebhookTriggerSource[] = [
  'EVENT',
  'MANUAL_REPLAY',
  'TEST',
];

export const INBOUND_PROVIDER_STATUSES: readonly InboundWebhookProviderStatusName[] = [
  'ACTIVE',
  'PAUSED',
];

export const INBOUND_EVENT_STATUSES: readonly InboundWebhookEventStatusName[] = [
  'QUEUED',
  'PROCESSING',
  'PROCESSED',
  'FAILED',
  'REJECTED',
];

export const INBOUND_AUTH_TYPES: readonly InboundWebhookAuthType[] = [
  'HMAC_SHA256',
  'HMAC_SHA512',
  'STATIC_TOKEN',
];

export const INBOUND_SIGNATURE_FORMATS: readonly InboundWebhookSignatureFormat[] = [
  'TIMESTAMP_DOT_BODY',
  'RAW_BODY',
];

const KNOWN_ENDPOINT_STATUSES = new Set<string>(ENDPOINT_STATUSES);
const KNOWN_DELIVERY_STATUSES = new Set<string>(DELIVERY_STATUSES);
const KNOWN_TRIGGER_SOURCES = new Set<string>(TRIGGER_SOURCES);
const KNOWN_INBOUND_PROVIDER_STATUSES = new Set<string>(INBOUND_PROVIDER_STATUSES);
const KNOWN_INBOUND_EVENT_STATUSES = new Set<string>(INBOUND_EVENT_STATUSES);
const KNOWN_AUTH_TYPES = new Set<string>(INBOUND_AUTH_TYPES);
const KNOWN_SIG_FORMATS = new Set<string>(INBOUND_SIGNATURE_FORMATS);

function safeLabel(t: TranslateFn, prefix: string, value: string | null | undefined, known: Set<string>): string {
  const clean = (value ?? '').trim().toUpperCase();
  if (!clean) return t('admin.webhooks.common.none');
  return known.has(clean) ? t(`${prefix}.${clean}`) : clean;
}

export const getEndpointStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.webhooks.endpointStatuses', val, KNOWN_ENDPOINT_STATUSES);

export const getDeliveryStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.webhooks.deliveryStatuses', val, KNOWN_DELIVERY_STATUSES);

export const getTriggerSourceLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.webhooks.triggerSources', val, KNOWN_TRIGGER_SOURCES);

export const getInboundProviderStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.webhooks.inboundProviderStatuses', val, KNOWN_INBOUND_PROVIDER_STATUSES);

export const getInboundEventStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.webhooks.inboundEventStatuses', val, KNOWN_INBOUND_EVENT_STATUSES);

export const getAuthTypeLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.webhooks.authTypes', val, KNOWN_AUTH_TYPES);

export const getSignatureFormatLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.webhooks.signatureFormats', val, KNOWN_SIG_FORMATS);

export function endpointStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'ACTIVE') return 'ok';
  if (s === 'PAUSED') return 'warn';
  return 'crit';
}

export function deliveryStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'DELIVERED') return 'ok';
  if (s === 'PENDING' || s === 'RETRYING') return 'info';
  if (s === 'FAILED') return 'crit';
  return 'unknown';
}

export function inboundProviderStatusTone(status: string): BadgeTone {
  return status.toUpperCase() === 'ACTIVE' ? 'ok' : 'warn';
}

export function inboundEventStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'PROCESSED') return 'ok';
  if (s === 'QUEUED' || s === 'PROCESSING') return 'info';
  if (s === 'FAILED' || s === 'REJECTED') return 'crit';
  return 'unknown';
}

export function parseJsonObject(raw: string): Record<string, unknown> | null {
  const clean = raw.trim();
  if (!clean) return {};
  try {
    const parsed: unknown = JSON.parse(clean);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function parseStringRecord(raw: string): Record<string, string> | null {
  const obj = parseJsonObject(raw);
  if (!obj) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    out[k] = typeof v === 'string' ? v : JSON.stringify(v);
  }
  return out;
}
