import type { DbTable } from '@packages/database/index.js';
import { round } from '@packages/metrics/index.js';
import type { StorageSnapshot } from '../services/database-store.service.js';
import { DAY, MINUTE } from './database-time.helper.js';

/** Chênh lệch dung lượng giữa snapshot đầu tiên và cuối cùng trong [from, to]. */
export function growthBetween(storage: StorageSnapshot[], from: number, to: number): number | null {
  const inRange = storage.filter((s) => s.at >= from && s.at <= to);
  if (inRange.length < 2) return null;
  return inRange[0]!.totalBytes - inRange[inRange.length - 1]!.totalBytes;
}

/** Tính toán tỷ lệ phần trăm tăng trưởng dung lượng lưu trữ */
export function growthPercent(t: DbTable, storage: StorageSnapshot[], now: number): number | null {
  const old = storage.find((s) => s.at <= now - DAY + MINUTE * 60);
  const before = old?.tables.find((x) => x.name === t.name)?.bytes;
  if (!before || t.totalBytes === null) return null;
  return round(((t.totalBytes - before) / before) * 100, 1);
}
