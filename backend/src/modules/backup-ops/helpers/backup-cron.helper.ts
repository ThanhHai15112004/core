/**
 * Kiểm tra biểu thức Cron 5 trường chuẩn (`minute hour dayOfMonth month dayOfWeek`)
 * và tính giờ chạy của chính sách backup theo múi giờ riêng.
 */
import { CronExpressionParser } from 'cron-parser';

function parseCronField(field: string, min: number, max: number): Set<number> | null {
  const trimmed = field.trim();
  if (!trimmed) return null;
  const values = new Set<number>();

  for (const part of trimmed.split(',')) {
    const seg = part.trim();
    if (!seg) return null;

    const [rangePart, stepStr] = seg.split('/');
    const step = stepStr !== undefined ? Number(stepStr) : 1;
    if (!Number.isInteger(step) || step <= 0) return null;

    if (rangePart === '*') {
      for (let v = min; v <= max; v += step) values.add(v);
      continue;
    }

    if (rangePart?.includes('-')) {
      const [startStr, endStr] = rangePart.split('-');
      const start = Number(startStr);
      const end = Number(endStr);
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < min ||
        end > max ||
        start > end
      ) {
        return null;
      }
      for (let v = start; v <= end; v += step) values.add(v);
      continue;
    }

    const exact = Number(rangePart);
    if (!Number.isInteger(exact) || exact < min || exact > max) return null;
    values.add(exact);
  }

  return values.size > 0 ? values : null;
}

export interface ParsedCron {
  readonly minutes: Set<number>;
  readonly hours: Set<number>;
  readonly daysOfMonth: Set<number>;
  readonly months: Set<number>;
  readonly daysOfWeek: Set<number>;
}

/** Phân tích chuỗi cron 5 trường; trả null nếu không hợp lệ. */
export function parseCronExpression(expression: string): ParsedCron | null {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return null;

  const minutes = parseCronField(parts[0]!, 0, 59);
  const hours = parseCronField(parts[1]!, 0, 23);
  const daysOfMonth = parseCronField(parts[2]!, 1, 31);
  const months = parseCronField(parts[3]!, 1, 12);
  const rawDow = parseCronField(parts[4]!, 0, 7);
  if (!minutes || !hours || !daysOfMonth || !months || !rawDow) return null;

  const daysOfWeek = new Set<number>();
  for (const d of rawDow) {
    daysOfWeek.add(d === 7 ? 0 : d);
  }
  return { minutes, hours, daysOfMonth, months, daysOfWeek };
}

// Kiểm tra tên múi giờ có hợp lệ không (ví dụ Asia/Ho_Chi_Minh)
export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

// Tính giờ chạy kế tiếp sau `fromDate`, đọc lịch theo múi giờ của chính sách
export function computeNextRunAt(
  expression: string,
  fromDate: Date = new Date(),
  timezone?: string,
): Date | null {
  if (!parseCronExpression(expression)) return null;
  try {
    const schedule = CronExpressionParser.parse(expression, {
      currentDate: fromDate,
      ...(timezone ? { tz: timezone } : {}),
    });
    return schedule.next().toDate();
  } catch {
    // Lịch không bao giờ tới (31/02) hoặc múi giờ sai
    return null;
  }
}

// Đến hạn khi đã qua một giờ hẹn kể từ lần chạy trước; chưa có mốc nào thì chỉ xét phút hiện tại
export function isCronDue(
  expression: string,
  lastRunAt: Date | null,
  now: Date = new Date(),
  timezone?: string,
): boolean {
  const since = lastRunAt ?? new Date(now.getTime() - 60_000);
  const dueAt = computeNextRunAt(expression, since, timezone);
  return dueAt !== null && dueAt.getTime() <= now.getTime();
}
