import { changePercent, round } from '@packages/metrics/index.js';
import type {
  MessagingMetricsService,
  MetricWindow,
} from '../services/messaging-metrics.service.js';
import type {
  MessagingOverviewDto,
  MessagingReportDto,
} from '../responses/messaging-ops.response.js';

/** Chênh lệch publish − consume nhỏ hơn mức này (msg/s) coi là cân bằng. */
const BALANCE_EPSILON = 0.01;

/** So lượng message đang chờ bây giờ với 15 phút trước */
export function lagTrend(
  lagNow: number | null,
  ago: number | null,
): MessagingOverviewDto['lagTrend'] {
  const lagChange = changePercent(lagNow, ago);
  const direction =
    lagNow === null || ago === null ? null : lagNow > ago ? 'up' : lagNow < ago ? 'down' : 'flat';
  return { current: lagNow, ago15m: ago, changePercent: lagChange, direction };
}

/** So tốc độ publish và consume: đang dồn lại, đang vơi hay cân bằng */
export function publishConsumeBalance(
  pub: number | null,
  con: number | null,
  delivery: { published: number; consumed: number } | null,
  lagNow: number | null,
): MessagingOverviewDto['balance'] {
  const diff = pub !== null && con !== null ? round(pub - con, 3) : null;
  const balanceState =
    diff === null || !delivery || (delivery.published === 0 && delivery.consumed === 0)
      ? null
      : diff > BALANCE_EPSILON && (lagNow ?? 0) > 0
        ? 'growing'
        : diff < -BALANCE_EPSILON && (lagNow ?? 0) > 0
          ? 'draining'
          : 'stable';
  return {
    publishedPerSec: pub,
    consumedPerSec: con,
    diffPerSec: diff,
    growthPerHour: balanceState === 'growing' && diff !== null ? Math.round(diff * 3600) : null,
    state: balanceState,
  };
}

/** Tạo báo cáo chi tiết về tình trạng hoạt động của dịch vụ */
export function dayReport(
  metrics: MessagingMetricsService,
  w: MetricWindow | null,
): MessagingReportDto | null {
  const d = metrics.delivery(w);
  if (!w || !d) return null;
  return {
    published: d.published,
    consumed: d.consumed,
    failed: d.failed + d.publishFailures,
    retried: d.retried,
    deadLettered: d.deadLettered,
    avgProcessingMs: metrics.processing(w).avgMs,
    avgLag: w.total.lag.avg,
    peakLag: w.total.lag.peak,
  };
}
