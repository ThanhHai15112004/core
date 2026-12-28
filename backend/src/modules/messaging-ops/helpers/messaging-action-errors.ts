import {
  MessagingOperationError,
  type MessagingConnectionService,
  type MessagingMonitoringService,
} from '@packages/messaging/index.js';
import {
  MessagingActionRejectedException,
  MessagingNotConnectedException,
  MessagingNotFoundException,
} from '../exceptions/messaging-ops.exceptions.js';
import type { SectionDto } from '../responses/messaging-ops.response.js';

/** Tạo đối tượng lỗi phản hồi theo phân vùng chức năng */
export function sectionError(s: Extract<SectionDto<unknown>, { available: false }>): Error {
  if (s.reason === 'disconnected')
    return new MessagingNotConnectedException(s.message ?? 'unknown');
  if (s.reason === 'unsupported')
    return new MessagingActionRejectedException(
      'UNSUPPORTED',
      'messaging.error.UNSUPPORTED',
      { product: s.message ?? '' },
      422,
    );
  return new MessagingActionRejectedException(
    'READ_FAILED',
    'messaging.error.readFailed',
    { message: s.message ?? '' },
    502,
  );
}

/** Tạo đối tượng lỗi phản hồi cho thao tác vận hành thất bại */
export function operationError(
  err: unknown,
  connection: MessagingConnectionService,
  monitoring: MessagingMonitoringService,
): Error {
  if (!(err instanceof MessagingOperationError))
    return err instanceof Error ? err : new Error(String(err));
  switch (err.code) {
    case 'UNAVAILABLE':
      return new MessagingNotConnectedException(connection.getStatus().state);
    case 'NOT_FOUND':
      return new MessagingNotFoundException('messaging.error.messageNotFound', {
        id: err.params['id'] ?? err.message,
      });
    case 'INVALID_STATE':
      return new MessagingActionRejectedException(err.code, 'messaging.error.INVALID_STATE', {
        id: err.params['id'] ?? '',
        state: err.params['state'] ?? '',
      });
    case 'UNSUPPORTED':
      return new MessagingActionRejectedException(
        err.code,
        'messaging.error.UNSUPPORTED',
        { product: monitoring.info().product },
        422,
      );
    case 'FAILED':
      return new MessagingActionRejectedException(
        'ACTION_FAILED',
        'messaging.error.FAILED',
        { message: err.message },
        502,
      );
    default:
      return new MessagingActionRejectedException(err.code, `messaging.error.${err.code}`, {
        ...err.params,
      });
  }
}
