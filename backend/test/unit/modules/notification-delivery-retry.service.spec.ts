import { describe, expect, it } from '@jest/globals';
import { BadRequestAppException } from '@packages/kernel/index.js';
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_DELIVERY_STATUS,
} from '../../../src/modules/notification-delivery/contracts/index.js';
import { ERASED_RECIPIENT } from '../../../src/modules/notification-delivery/enum/notification-delivery.enum.js';
import { NotificationDeliveryRetryService } from '../../../src/modules/notification-delivery/services/notification-delivery-retry.service.js';

type RetryDeps = ConstructorParameters<typeof NotificationDeliveryRetryService>;

const MINUTE = 60_000;

/** Dựng service gửi lại với một tin đến hạn; ghi lại thời hạn giữ chỗ và số lần gửi */
function buildRetryService(holdResult: boolean) {
  const heldUntilList: Date[] = [];
  const sentIds: number[] = [];
  const delivery = {
    id: 1,
    channel: NOTIFICATION_CHANNEL.EMAIL,
    status: NOTIFICATION_DELIVERY_STATUS.QUEUED,
    providerCode: 'SMTP',
    organizationUnitId: null,
  };
  const service = new NotificationDeliveryRetryService(
    {
      findDueRetryDeliveries: async () => [delivery],
      findDeliveryById: async () => ({
        ...delivery,
        status: NOTIFICATION_DELIVERY_STATUS.FAILED,
        destination: ERASED_RECIPIENT,
      }),
      holdForRetry: async (_id: number, _now: Date, heldUntil: Date) => {
        heldUntilList.push(heldUntil);
        return holdResult;
      },
    } as unknown as RetryDeps[0],
    { toDeliveryItemView: (item: unknown) => item } as unknown as RetryDeps[1],
    { hasProvidersOfType: () => false } as unknown as RetryDeps[2],
    {
      attempt: async (input: { delivery: { id: number } }) => {
        sentIds.push(input.delivery.id);
        return { ...input.delivery, status: NOTIFICATION_DELIVERY_STATUS.SENT };
      },
    } as unknown as RetryDeps[3],
    undefined,
  );
  return { service, heldUntilList, sentIds };
}

describe('NotificationDeliveryRetryService.retryDueDeliveries', () => {
  it('lượt quét đã chạy lâu vẫn giữ chỗ tin tới tương lai, để tiến trình khác không gửi trùng', async () => {
    const { service, heldUntilList, sentIds } = buildRetryService(true);

    // Lượt quét bắt đầu từ 20 phút trước (nhiều tin phía trước chờ hết giờ) rồi mới tới tin này
    const result = await service.retryDueDeliveries(new Date(Date.now() - 20 * MINUTE));

    expect(heldUntilList).toHaveLength(1);
    expect(heldUntilList[0]!.getTime()).toBeGreaterThan(Date.now() + 5 * MINUTE);
    expect(sentIds).toEqual([1]);
    expect(result).toMatchObject({ scannedCount: 1, retriedCount: 1, succeededCount: 1 });
  });

  it('tin đã bị tiến trình khác giữ thì không gửi và không tính là đã gửi lại', async () => {
    const { service, sentIds } = buildRetryService(false);

    const result = await service.retryDueDeliveries();

    expect(sentIds).toEqual([]);
    expect(result).toMatchObject({ scannedCount: 1, retriedCount: 0, succeededCount: 0 });
  });
});

describe('NotificationDeliveryRetryService.retrySingleDelivery', () => {
  it('người nhận đã xóa dữ liệu cá nhân thì từ chối gửi lại tin cũ', async () => {
    const { service, sentIds } = buildRetryService(true);

    await expect(service.retrySingleDelivery(1)).rejects.toBeInstanceOf(BadRequestAppException);
    expect(sentIds).toEqual([]);
  });
});
