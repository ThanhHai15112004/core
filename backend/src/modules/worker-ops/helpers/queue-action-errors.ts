import { QueueOperationError, type QueueMonitoringService } from '@packages/queue/index.js';
import {
  QueueActionRejectedException,
  QueueNotConnectedException,
  WorkerNotFoundException,
} from '../exceptions/worker-ops.exceptions.js';
import type { SectionDto } from '../responses/worker-ops.response.js';

/** Tạo đối tượng lỗi phản hồi theo phân vùng chức năng */
export function sectionError(s: Extract<SectionDto<unknown>, { available: false }>): Error {
  if (s.reason === 'disconnected') return new QueueNotConnectedException(s.message ?? 'unknown');
  if (s.reason === 'unsupported')
    return new QueueActionRejectedException(
      'UNSUPPORTED',
      'worker.error.UNSUPPORTED',
      { product: s.message ?? '' },
      422,
    );
  return new QueueActionRejectedException(
    'READ_FAILED',
    'worker.error.readFailed',
    { message: s.message ?? '' },
    502,
  );
}

/** Tạo đối tượng lỗi phản hồi cho thao tác vận hành thất bại */
export function operationError(err: unknown, monitoring: QueueMonitoringService): Error {
  if (!(err instanceof QueueOperationError))
    return err instanceof Error ? err : new Error(String(err));
  switch (err.code) {
    case 'UNAVAILABLE':
      return new QueueNotConnectedException(monitoring.status().state);
    case 'NOT_FOUND':
      return new WorkerNotFoundException('worker.error.queueNotFound', {
        name: err.params['queue'] ?? err.message,
      });
    case 'UNSUPPORTED':
      return new QueueActionRejectedException(
        err.code,
        'worker.error.UNSUPPORTED',
        { product: monitoring.provider.info().product },
        422,
      );
    case 'TOO_MANY':
      return new QueueActionRejectedException(
        err.code,
        'worker.error.TOO_MANY',
        { ...err.params },
        422,
      );
    case 'INVALID_STATE':
      return new QueueActionRejectedException(
        err.code,
        `worker.error.INVALID_STATE.${err.params['state'] ?? 'unknown'}`,
        {
          ...err.params,
        },
      );
    case 'FAILED':
      return new QueueActionRejectedException(
        'ACTION_FAILED',
        'worker.error.FAILED',
        { message: err.message },
        502,
      );
    default:
      return new QueueActionRejectedException(err.code, `worker.error.${err.code}`, {
        ...err.params,
      });
  }
}
