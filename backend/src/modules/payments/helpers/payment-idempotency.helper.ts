import { BadRequestAppException } from '@packages/kernel/index.js';
import { PasswordHasherService } from '@packages/security/index.js';

const hasher = new PasswordHasherService();

/** Sắp xếp khóa của dữ liệu theo thứ tự cố định để cùng nội dung luôn cho cùng kết quả */
function canonicalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const val = record[key];
      if (val !== undefined) {
        sorted[key] = canonicalizeValue(val);
      }
    }
    return sorted;
  }
  return value;
}

/** Tính mã băm của nội dung yêu cầu để biết hai lần gửi có giống hệt nhau không */
export function computeIdempotencyFingerprint(payload: Record<string, unknown>): string {
  const canonicalJson = JSON.stringify(canonicalizeValue(payload));
  return hasher.sha256(canonicalJson);
}

/** Lấy khóa chống gửi trùng từ header hoặc nội dung; thiếu hoặc hai nơi khác nhau thì báo lỗi */
export function resolveIdempotencyKey(headerKey?: string | null, bodyKey?: string | null): string {
  const cleanHeader = headerKey?.trim() || '';
  const cleanBody = bodyKey?.trim() || '';
  if (cleanHeader && cleanBody && cleanHeader !== cleanBody) {
    throw new BadRequestAppException('payments.idempotencyKeyMismatch');
  }
  const resolved = cleanHeader || cleanBody;
  if (!resolved) {
    throw new BadRequestAppException('payments.idempotencyKeyRequired');
  }
  return resolved;
}
