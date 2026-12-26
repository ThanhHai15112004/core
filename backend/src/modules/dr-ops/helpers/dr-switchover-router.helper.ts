import { createHmac } from 'node:crypto';
import { promises as dns } from 'node:dns';
import type { DrConfig } from '@packages/config/index.js';
import {
  BaseHttpClientProvider,
  HttpStatusError,
  type HttpClientContract,
} from '@packages/http-client/index.js';
import { DR_SWITCH_DIRECTION, type DrSwitchDirection } from '../enum/dr-ops.enum.js';
import { DrSwitchGuardException } from '../exceptions/dr-ops.exceptions.js';

export interface DrTargetHealthProbeEvidence {
  readonly checked: boolean;
  readonly targetUrl: string | null;
  readonly reachable: boolean;
  readonly status: number | null;
  readonly latencyMs: number;
  readonly error: string | null;
}

export interface DrWebhookDeliveryEvidence {
  readonly dispatched: boolean;
  readonly url: string | null;
  readonly status: number | null;
  readonly latencyMs: number;
  readonly timestampSec: number | null;
}

export interface DrDnsCutoverEvidence {
  readonly executed: boolean;
  readonly provider: DrConfig['dns']['provider'];
  readonly recordName: string | null;
  readonly recordType: string | null;
  readonly targetValue: string | null;
  readonly httpStatus: number | null;
  readonly latencyMs: number;
  readonly verifiedAddresses: readonly string[];
}

export interface DrLiveCutoverEvidence {
  readonly targetHealthProbe: DrTargetHealthProbeEvidence;
  readonly webhookDelivery: DrWebhookDeliveryEvidence;
  readonly dnsCutover: DrDnsCutoverEvidence;
}

const fallbackHttpClient = new BaseHttpClientProvider();

/** Chọn bộ gọi HTTP được truyền vào, không có thì dùng bộ mặc định */
function resolveHttpClient(httpClient?: HttpClientContract | null): HttpClientContract {
  return httpClient ?? fallbackHttpClient;
}

/** Kiểm tra địa chỉ có đúng dạng http hoặc https; sai thì báo lỗi, dừng chuyển hệ thống */
function validateHttpUrl(rawUrl: string, fieldLabel: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new DrSwitchGuardException(`Invalid ${fieldLabel}`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new DrSwitchGuardException(`Unsupported protocol in ${fieldLabel}`);
  }
  return parsed;
}

/**
 * Kiểm tra sức khỏe endpoint của site đích (`/health/ready`) trước khi chuyển lưu lượng LIVE.
 */
export async function probeSwitchTargetHealth(
  httpClient: HttpClientContract | null | undefined,
  targetEndpoint: string | null | undefined,
  timeoutMs = 5_000,
): Promise<DrTargetHealthProbeEvidence> {
  const cleanEndpoint = targetEndpoint?.trim().replace(/\/+$/, '') ?? '';
  if (!cleanEndpoint) {
    return {
      checked: false,
      targetUrl: null,
      reachable: false,
      status: null,
      latencyMs: 0,
      error: null,
    };
  }

  let probeUrl: string;
  try {
    const parsed = new URL(cleanEndpoint);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        checked: true,
        targetUrl: cleanEndpoint,
        reachable: false,
        status: null,
        latencyMs: 0,
        error: 'Unsupported protocol on target site endpoint',
      };
    }
    probeUrl =
      parsed.pathname.endsWith('/health/ready') || parsed.pathname.endsWith('/health')
        ? parsed.toString()
        : `${cleanEndpoint}/health/ready`;
  } catch {
    return {
      checked: true,
      targetUrl: cleanEndpoint,
      reachable: false,
      status: null,
      latencyMs: 0,
      error: 'Malformed target site endpoint URL',
    };
  }

  const started = Date.now();
  const client = resolveHttpClient(httpClient);
  try {
    const res = await client.requestRaw<string>('GET', probeUrl, undefined, {
      service: 'dr-target-health-probe',
      timeoutMs: Math.max(500, timeoutMs),
      responseType: 'text',
      retry: { maxRetries: 0 },
      skipCircuitBreaker: true,
    });
    return {
      checked: true,
      targetUrl: probeUrl,
      reachable: res.status >= 200 && res.status < 300,
      status: res.status,
      latencyMs: Date.now() - started,
      error: res.status >= 200 && res.status < 300 ? null : `HTTP ${res.status}`,
    };
  } catch (error) {
    if (error instanceof HttpStatusError) {
      return {
        checked: true,
        targetUrl: probeUrl,
        reachable: false,
        status: error.status,
        latencyMs: Date.now() - started,
        error: `HTTP ${error.status ?? 'ERROR'}: ${(error.responseSnippet ?? error.message).slice(0, 160)}`,
      };
    }
    return {
      checked: true,
      targetUrl: probeUrl,
      reachable: false,
      status: null,
      latencyMs: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Gửi Webhook chuyển mạch DR có chữ ký HMAC-SHA256 + timestamp chống replay (`x-dr-timestamp`, `x-dr-signature`, `x-dr-signature-v2`).
 */
export async function dispatchSignedSwitchWebhook(
  httpClient: HttpClientContract | null | undefined,
  options: {
    readonly url: string;
    readonly secret: string;
    readonly timeoutMs: number;
    readonly switchCode: string;
  },
  payload: Record<string, unknown>,
): Promise<DrWebhookDeliveryEvidence> {
  const cleanUrl = options.url.trim();
  if (!cleanUrl) {
    return {
      dispatched: false,
      url: null,
      status: null,
      latencyMs: 0,
      timestampSec: null,
    };
  }

  const parsed = validateHttpUrl(cleanUrl, 'DR_SWITCH_WEBHOOK_URL');
  const timestampSec = Math.floor(Date.now() / 1000);
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-dr-switch-code': options.switchCode,
    'x-dr-timestamp': String(timestampSec),
    'x-dr-idempotency-key': `dr-switch:${options.switchCode}`,
  };

  if (options.secret) {
    const legacySig = createHmac('sha256', options.secret).update(body).digest('hex');
    const replaySafeSig = createHmac('sha256', options.secret)
      .update(`${timestampSec}.${body}`)
      .digest('hex');
    headers['x-dr-signature'] = `sha256=${legacySig}`;
    headers['x-dr-signature-v2'] = `t=${timestampSec},v1=${replaySafeSig}`;
  }

  const started = Date.now();
  const client = resolveHttpClient(httpClient);
  try {
    const res = await client.requestRaw<string>('POST', parsed.toString(), body, {
      service: 'dr-switch-webhook',
      headers,
      timeoutMs: Math.max(500, options.timeoutMs),
      responseType: 'text',
      retry: { maxRetries: 1 },
    });
    if (res.status < 200 || res.status >= 300) {
      throw new DrSwitchGuardException(`DR switch webhook returned HTTP ${res.status}`);
    }
    return {
      dispatched: true,
      url: parsed.toString(),
      status: res.status,
      latencyMs: Date.now() - started,
      timestampSec,
    };
  } catch (error) {
    if (error instanceof DrSwitchGuardException) {
      throw error;
    }
    if (error instanceof HttpStatusError) {
      throw new DrSwitchGuardException(
        `DR switch webhook returned HTTP ${error.status ?? 'ERROR'}`,
      );
    }
    throw new DrSwitchGuardException(
      `DR switch webhook failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** Tra tên miền đang trỏ về đâu sau khi đổi DNS; tên miền nội bộ hoặc tra lỗi thì trả về rỗng */
async function resolvePostSwitchDnsRecords(
  recordName: string,
  recordType: DrConfig['dns']['recordType'],
): Promise<string[]> {
  if (!recordName || recordName.endsWith('.local') || recordName.endsWith('.invalid')) {
    return [];
  }
  try {
    if (recordType === 'CNAME') {
      const cnames = await dns.resolveCname(recordName);
      return cnames.slice(0, 10);
    }
    if (recordType === 'AAAA') {
      const ips = await dns.resolve6(recordName);
      return ips.slice(0, 10);
    }
    const ips = await dns.resolve4(recordName);
    return ips.slice(0, 10);
  } catch {
    return [];
  }
}

/**
 * Chuyển đổi bản ghi DNS thật khi thực thi LIVE Failover / Failback:
 * - `cloudflare`: PATCH Cloudflare DNS API v4 `/zones/{zoneId}/dns_records/{recordId}`
 * - `webhook`: POST payload chuẩn sang bộ điều phối DNS / Route53 / GSLB nội bộ
 */
export async function executeDnsCutover(
  httpClient: HttpClientContract | null | undefined,
  dnsCfg: DrConfig['dns'],
  direction: DrSwitchDirection,
  switchCode: string,
  timeoutMs = 10_000,
): Promise<DrDnsCutoverEvidence> {
  if (dnsCfg.provider === 'none') {
    return {
      executed: false,
      provider: 'none',
      recordName: null,
      recordType: null,
      targetValue: null,
      httpStatus: null,
      latencyMs: 0,
      verifiedAddresses: [],
    };
  }

  const targetValue =
    direction === DR_SWITCH_DIRECTION.FAILOVER ? dnsCfg.drTarget : dnsCfg.primaryTarget;
  if (!targetValue) {
    throw new DrSwitchGuardException(
      `Missing DNS target for LIVE ${direction} (configure ${direction === DR_SWITCH_DIRECTION.FAILOVER ? 'DR_DNS_DR_TARGET' : 'DR_DNS_PRIMARY_TARGET'})`,
    );
  }
  if (!dnsCfg.recordName) {
    throw new DrSwitchGuardException('Missing DR_DNS_RECORD_NAME for LIVE DNS cutover');
  }

  const client = resolveHttpClient(httpClient);
  const started = Date.now();

  if (dnsCfg.provider === 'cloudflare') {
    if (!dnsCfg.zoneId || !dnsCfg.recordId || !dnsCfg.apiTokenSecret) {
      throw new DrSwitchGuardException(
        'Cloudflare DNS cutover requires DR_DNS_ZONE_ID, DR_DNS_RECORD_ID, and DR_DNS_API_TOKEN',
      );
    }
    const baseUrl = validateHttpUrl(dnsCfg.apiBaseUrl, 'DR_DNS_API_BASE_URL')
      .toString()
      .replace(/\/+$/, '');
    const endpoint = `${baseUrl}/zones/${encodeURIComponent(dnsCfg.zoneId)}/dns_records/${encodeURIComponent(dnsCfg.recordId)}`;

    try {
      const res = await client.requestRaw<string>(
        'PATCH',
        endpoint,
        {
          type: dnsCfg.recordType,
          name: dnsCfg.recordName,
          content: targetValue,
          ttl: dnsCfg.ttl,
          proxied: dnsCfg.proxied,
          comment: `Core DR ${direction} (${switchCode})`,
        },
        {
          service: 'dr-dns-cloudflare',
          headers: {
            authorization: `Bearer ${dnsCfg.apiTokenSecret}`,
            'content-type': 'application/json',
          },
          timeoutMs: Math.max(500, timeoutMs),
          responseType: 'text',
          retry: { maxRetries: 1 },
        },
      );
      if (res.status < 200 || res.status >= 300) {
        throw new DrSwitchGuardException(`Cloudflare DNS API returned HTTP ${res.status}`);
      }
      if (typeof res.data === 'string' && res.data.trim().startsWith('{')) {
        const parsed = JSON.parse(res.data) as { success?: boolean; errors?: unknown[] };
        if (parsed.success === false) {
          throw new DrSwitchGuardException(
            `Cloudflare DNS API rejected record update: ${JSON.stringify(parsed.errors ?? []).slice(0, 200)}`,
          );
        }
      }
      const verifiedAddresses = await resolvePostSwitchDnsRecords(
        dnsCfg.recordName,
        dnsCfg.recordType,
      );
      return {
        executed: true,
        provider: 'cloudflare',
        recordName: dnsCfg.recordName,
        recordType: dnsCfg.recordType,
        targetValue,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        verifiedAddresses,
      };
    } catch (error) {
      if (error instanceof DrSwitchGuardException) throw error;
      if (error instanceof HttpStatusError) {
        throw new DrSwitchGuardException(
          `Cloudflare DNS API failed with HTTP ${error.status ?? 'ERROR'}`,
        );
      }
      throw new DrSwitchGuardException(
        `Cloudflare DNS cutover failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  // Generic DNS / GSLB webhook provider
  const webhookUrl = validateHttpUrl(dnsCfg.apiBaseUrl, 'DR_DNS_API_BASE_URL').toString();
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-dr-switch-code': switchCode,
  };
  if (dnsCfg.apiTokenSecret) {
    headers.authorization = `Bearer ${dnsCfg.apiTokenSecret}`;
  }
  try {
    const res = await client.requestRaw<string>(
      'POST',
      webhookUrl,
      {
        switchCode,
        direction,
        recordName: dnsCfg.recordName,
        recordType: dnsCfg.recordType,
        targetValue,
        ttl: dnsCfg.ttl,
        zoneId: dnsCfg.zoneId || null,
        recordId: dnsCfg.recordId || null,
      },
      {
        service: 'dr-dns-webhook',
        headers,
        timeoutMs: Math.max(500, timeoutMs),
        responseType: 'text',
        retry: { maxRetries: 1 },
      },
    );
    if (res.status < 200 || res.status >= 300) {
      throw new DrSwitchGuardException(`DNS cutover webhook returned HTTP ${res.status}`);
    }
    const verifiedAddresses = await resolvePostSwitchDnsRecords(
      dnsCfg.recordName,
      dnsCfg.recordType,
    );
    return {
      executed: true,
      provider: 'webhook',
      recordName: dnsCfg.recordName,
      recordType: dnsCfg.recordType,
      targetValue,
      httpStatus: res.status,
      latencyMs: Date.now() - started,
      verifiedAddresses,
    };
  } catch (error) {
    if (error instanceof DrSwitchGuardException) throw error;
    if (error instanceof HttpStatusError) {
      throw new DrSwitchGuardException(
        `DNS cutover webhook failed with HTTP ${error.status ?? 'ERROR'}`,
      );
    }
    throw new DrSwitchGuardException(
      `DNS cutover webhook failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
