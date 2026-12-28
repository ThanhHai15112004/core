import type { LogsRange } from '../responses/logs-ops.response.js';

/** Khoảng thời gian (phút). */
export const LOGS_RANGES: Record<LogsRange, number> = {
  '15m': 15,
  '1h': 60,
  '6h': 360,
  '24h': 1440,
  '7d': 10080,
};
export const LEVEL_DURATIONS_MIN = [15, 30, 60, 120] as const;
export const OVERRIDE_LEVELS = ['VERBOSE', 'DEBUG', 'INFO', 'WARN', 'ERROR'] as const;
export type OverrideLevel = (typeof OVERRIDE_LEVELS)[number];
export type ExportFormat = 'json' | 'csv' | 'ndjson';

export interface OperationContext {
  actor: string | null;
  ip: string | null;
}
