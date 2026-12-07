import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import type { PromSample, PromSeries, PrometheusStatus } from '../contracts/metrics.types.js';

interface PromResponse {
  status: 'success' | 'error';
  error?: string;
  data?: {
    resultType: 'vector' | 'matrix' | 'scalar' | 'string';
    result: unknown;
  };
}

type VectorItem = { metric: Record<string, string>; value: [number, string] };
type MatrixItem = { metric: Record<string, string>; values: Array<[number, string]> };

export class PrometheusUnavailableError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'PrometheusUnavailableError';
  }
}

const PROM_CACHE_TTL_MS = 4_000;
const PROM_CACHE_MAX_ENTRIES = 500;

/** Chuyển đổi giá trị sang kiểu số an toàn */
const toNumber = (raw: string): number | null => {
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Client đọc Prometheus HTTP API (`/api/v1/query`, `/api/v1/query_range`) bằng `fetch`.
 * Nguồn lịch sử duy nhất cho biểu đồ của System Console — không tự lưu time-series.
 */
@Injectable()
export class PrometheusQueryClient {
  private lastError: string | null = null;
  private readonly queryCache = new Map<string, CacheEntry<PromSample[]>>();
  private readonly queryInflight = new Map<string, Promise<PromSample[]>>();
  private readonly rangeCache = new Map<string, CacheEntry<PromSeries[]>>();
  private readonly rangeInflight = new Map<string, Promise<PromSeries[]>>();
  private statusCache: CacheEntry<PrometheusStatus> | null = null;
  private statusInflight: Promise<PrometheusStatus> | null = null;

  constructor(private readonly config: CoreConfigService) {}

  public clearCache(): void {
    this.queryCache.clear();
    this.rangeCache.clear();
    this.statusCache = null;
  }

  public get configured(): boolean {
    return this.config.metrics.prometheusUrl !== '';
  }

  private writeCache<T>(cache: Map<string, CacheEntry<T>>, key: string, value: T): void {
    const now = Date.now();
    if (cache.size >= PROM_CACHE_MAX_ENTRIES) {
      for (const [k, entry] of cache) {
        if (entry.expiresAt <= now) cache.delete(k);
      }
      while (cache.size >= PROM_CACHE_MAX_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey === undefined) break;
        cache.delete(oldestKey);
      }
    }
    cache.set(key, { value, expiresAt: now + PROM_CACHE_TTL_MS });
  }

  /** Instant query; mẫu có giá trị không hữu hạn (NaN/Inf) bị bỏ. */
  public async query(expr: string): Promise<PromSample[]> {
    const now = Date.now();
    const cached = this.queryCache.get(expr);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    const existing = this.queryInflight.get(expr);
    if (existing) {
      return existing;
    }

    const task = this.fetchQuery(expr).then((samples) => {
      this.writeCache(this.queryCache, expr, samples);
      return samples;
    });
    this.queryInflight.set(expr, task);
    try {
      return await task;
    } finally {
      if (this.queryInflight.get(expr) === task) {
        this.queryInflight.delete(expr);
      }
    }
  }

  private async fetchQuery(expr: string): Promise<PromSample[]> {
    const data = await this.request('query', { query: expr });
    if (data.resultType === 'scalar') {
      const [, raw] = data.result as [number, string];
      const value = toNumber(raw);
      return value === null ? [] : [{ labels: {}, value }];
    }
    return (data.result as VectorItem[]).flatMap((item) => {
      const value = toNumber(item.value[1]);
      return value === null ? [] : [{ labels: item.metric, value }];
    });
  }

  /** Giá trị đầu tiên của instant query; `null` khi không có dữ liệu hoặc Prometheus không khả dụng. */
  public async value(expr: string): Promise<number | null> {
    try {
      return (await this.query(expr))[0]?.value ?? null;
    } catch {
      return null;
    }
  }

  /** Như `query` nhưng trả `[]` khi Prometheus không khả dụng. */
  public async safeQuery(expr: string): Promise<PromSample[]> {
    try {
      return await this.query(expr);
    } catch {
      return [];
    }
  }

  /**
   * Range query trong `minutes` phút gần nhất, bước `stepSec` giây. `offsetSec` > 0 lùi cả khoảng về quá khứ (vd.
   * cùng giờ hôm qua) — thời điểm trả về vẫn là thời điểm thật của mẫu.
   */
  public async range(
    expr: string,
    minutes: number,
    stepSec: number,
    offsetSec = 0,
  ): Promise<PromSeries[]> {
    const key = `${expr}\0${minutes}\0${stepSec}\0${offsetSec}`;
    const now = Date.now();
    const cached = this.rangeCache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    const existing = this.rangeInflight.get(key);
    if (existing) {
      return existing;
    }

    const task = this.fetchRange(expr, minutes, stepSec, offsetSec).then((series) => {
      this.writeCache(this.rangeCache, key, series);
      return series;
    });
    this.rangeInflight.set(key, task);
    try {
      return await task;
    } finally {
      if (this.rangeInflight.get(key) === task) {
        this.rangeInflight.delete(key);
      }
    }
  }

  private async fetchRange(
    expr: string,
    minutes: number,
    stepSec: number,
    offsetSec: number,
  ): Promise<PromSeries[]> {
    const end = Math.floor(Date.now() / 1000) - Math.max(0, Math.round(offsetSec));
    const start = end - minutes * 60;
    const data = await this.request('query_range', {
      query: expr,
      start: String(start),
      end: String(end),
      step: String(Math.max(1, Math.round(stepSec))),
    });
    return (data.result as MatrixItem[]).map((item) => ({
      labels: item.metric,
      points: item.values.flatMap(([t, raw]) => {
        const v = toNumber(raw);
        return v === null ? [] : [{ t: t * 1000, v }];
      }),
    }));
  }

  /** Như `range` nhưng trả `[]` khi Prometheus không khả dụng. */
  public async safeRange(
    expr: string,
    minutes: number,
    stepSec: number,
    offsetSec = 0,
  ): Promise<PromSeries[]> {
    try {
      return await this.range(expr, minutes, stepSec, offsetSec);
    } catch {
      return [];
    }
  }

  /** Lấy trạng thái vận hành hiện tại của dịch vụ */
  public async status(): Promise<PrometheusStatus> {
    const url = this.config.metrics.prometheusUrl || null;
    if (!url) return { configured: false, up: false, url: null, error: null };

    const now = Date.now();
    if (
      this.statusCache &&
      this.statusCache.expiresAt > now &&
      this.statusCache.value.url === url
    ) {
      return this.statusCache.value;
    }
    if (this.statusInflight) {
      return this.statusInflight;
    }

    const task = this.fetchStatus(url).then((status) => {
      this.statusCache = { value: status, expiresAt: Date.now() + PROM_CACHE_TTL_MS };
      return status;
    });
    this.statusInflight = task;
    try {
      return await task;
    } finally {
      if (this.statusInflight === task) {
        this.statusInflight = null;
      }
    }
  }

  private async fetchStatus(url: string): Promise<PrometheusStatus> {
    try {
      const res = await fetch(`${url}/-/ready`, {
        signal: AbortSignal.timeout(this.config.metrics.queryTimeoutMs),
      });
      this.lastError = res.ok ? null : `HTTP ${res.status}`;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
    }
    return { configured: true, up: this.lastError === null, url, error: this.lastError };
  }

  /** Thực thi yêu cầu HTTP tới dịch vụ bên ngoài kèm cấu hình timeout */
  private async request(
    path: 'query' | 'query_range',
    params: Record<string, string>,
  ): Promise<NonNullable<PromResponse['data']>> {
    const base = this.config.metrics.prometheusUrl;
    if (!base) throw new PrometheusUnavailableError('PROMETHEUS_URL is not configured');
    let body: PromResponse;
    try {
      const res = await fetch(`${base}/api/v1/${path}?${new URLSearchParams(params).toString()}`, {
        signal: AbortSignal.timeout(this.config.metrics.queryTimeoutMs),
      });
      body = (await res.json()) as PromResponse;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      throw new PrometheusUnavailableError(this.lastError);
    }
    if (body.status !== 'success' || !body.data) {
      this.lastError = body.error ?? 'Prometheus query failed';
      throw new PrometheusUnavailableError(this.lastError);
    }
    this.lastError = null;
    return body.data;
  }
}
