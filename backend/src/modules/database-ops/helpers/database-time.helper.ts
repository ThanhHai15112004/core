import type { DbRange } from '../responses/database-ops.response.js';

/** Số phút của từng khoảng thời gian chọn trên trang Database */
export const DB_RANGES: Record<DbRange, number> = { '15m': 15, '1h': 60, '6h': 360, '24h': 1440 };

export const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

/** Lấy mốc thời gian bắt đầu của ngày theo chuỗi ngày giờ */
export const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
