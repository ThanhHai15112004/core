import {
  DatabaseActionRejectedException,
  DatabaseNotConnectedException,
} from '../exceptions/database-ops.exceptions.js';
import type { SectionDto } from '../responses/database-ops.response.js';

/** Ánh xạ dữ liệu phân vùng sang cấu trúc phản hồi chuẩn */
export function mapSection<T, R>(s: SectionDto<T>, fn: (data: T) => R): SectionDto<R> {
  return s.available ? { available: true, data: fn(s.data) } : s;
}

/** Tạo đối tượng lỗi phản hồi theo phân vùng chức năng */
export function sectionError(
  s: Extract<SectionDto<unknown>, { available: false }>,
  driver: string,
): Error {
  if (s.reason === 'disconnected') return new DatabaseNotConnectedException(s.message ?? 'unknown');
  if (s.reason === 'unsupported')
    return new DatabaseActionRejectedException(
      'UNSUPPORTED',
      'database.error.unsupported',
      { driver },
      422,
    );
  return new DatabaseActionRejectedException(
    'QUERY_FAILED',
    'database.error.monitoringFailed',
    { message: s.message ?? '' },
    502,
  );
}
