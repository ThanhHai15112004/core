import type { MessagingMetric, MessagingRange } from '../responses/messaging-ops.response.js';

export const MESSAGING_RANGES: Record<MessagingRange, number> = {
  '15m': 15,
  '1h': 60,
  '6h': 360,
  '24h': 1440,
};
export const MESSAGING_METRICS: MessagingMetric[] = ['throughput', 'lag', 'failures', 'processing'];
