import type { Logger } from '@nestjs/common';
import { defaultDomainEventBus, defaultOutboxPublisher } from '@packages/kernel/index.js';

/** Phát sự kiện nhà cung cấp cho webhook và module khác: ghi vào outbox, chưa có outbox thì phát ngay; hỏng chỉ cảnh báo */
export async function publishProviderRegistryEvent(
  logger: Logger,
  topic: string,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    const event = defaultDomainEventBus.resolveEvent({
      type: topic,
      dotName: topic,
      sourceModule: 'provider-registry',
      payload,
    });
    const { persisted } = await defaultOutboxPublisher.enqueue(event);
    if (!persisted) await defaultDomainEventBus.publish(event);
  } catch (err) {
    logger.warn(
      `Failed to publish event ${topic}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
