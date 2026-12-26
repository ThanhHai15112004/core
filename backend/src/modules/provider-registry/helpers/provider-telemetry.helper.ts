import type { ProviderHealthStatusCode } from '@packages/kernel/index.js';
import { PROVIDER_HEALTH_STATUS } from '../enum/provider-registry.enum.js';
import type { ProviderRegistryRuntimeConfig } from '../types/provider-registry.types.js';

export const METRIC_BUCKET_MINUTES = 15;
export const MAX_BUCKET_SAMPLES = 200;

/** Làm tròn xuống mốc 15 phút, để gom số liệu gọi nhà cung cấp theo từng khung giờ */
export function alignToMetricBucketStart(date: Date = new Date()): Date {
  const bucketMs = METRIC_BUCKET_MINUTES * 60_000;
  const aligned = Math.floor(date.getTime() / bucketMs) * bucketMs;
  return new Date(aligned);
}

/** Làm tròn số đến 2 chữ số thập phân */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Tính độ trễ P95 (95% lượt gọi nhanh hơn mức này) từ các mẫu đo; không có mẫu thì trả null */
export function computeP95FromSamples(samples: readonly number[]): number | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * 0.95) - 1));
  return Math.round(sorted[idx] ?? 0);
}

/** Thêm một mẫu độ trễ vào danh sách, chỉ giữ các mẫu mới nhất (mặc định 200) */
export function appendLatencySample(
  existing: readonly number[],
  latencyMs: number,
  maxSamples = MAX_BUCKET_SAMPLES,
): number[] {
  const clean = Math.max(0, Math.round(latencyMs));
  const next = [...existing, clean];
  if (next.length <= maxSamples) return next;
  return next.slice(next.length - maxSamples);
}

/** Xếp tình trạng nhà cung cấp (tốt, chậm, sập) theo tỷ lệ lỗi và độ trễ; chưa có lượt gọi thì chưa rõ */
export function classifyHealthFromTelemetry(params: {
  readonly totalCount: number;
  readonly errorCount: number;
  readonly avgLatencyMs: number | null;
  readonly config: ProviderRegistryRuntimeConfig;
}): ProviderHealthStatusCode {
  if (params.totalCount <= 0) {
    return PROVIDER_HEALTH_STATUS.UNKNOWN;
  }

  const errorRatePct = (params.errorCount / params.totalCount) * 100;
  if (errorRatePct >= params.config.downErrorRatePct) {
    return PROVIDER_HEALTH_STATUS.DOWN;
  }

  if (
    errorRatePct >= params.config.degradedErrorRatePct ||
    (params.avgLatencyMs !== null && params.avgLatencyMs >= params.config.degradedLatencyMs)
  ) {
    return PROVIDER_HEALTH_STATUS.DEGRADED;
  }

  return PROVIDER_HEALTH_STATUS.HEALTHY;
}
