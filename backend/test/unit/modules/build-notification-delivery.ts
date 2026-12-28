import type { NotificationChannelAdapterRegistry } from '@modules/notification-delivery/adapters/notification-channel.adapters.js';
import { NotificationDeliveryMapper } from '@modules/notification-delivery/mappers/notification-delivery.mapper.js';
import type { NotificationDeliveryRepository } from '@modules/notification-delivery/repositories/notification-delivery.repository.js';
import { NotificationDeliveryDispatchService } from '@modules/notification-delivery/services/notification-delivery-dispatch.service.js';
import { NotificationDeliveryGovernanceService } from '@modules/notification-delivery/services/notification-delivery-governance.service.js';
import { NotificationDeliveryRetryService } from '@modules/notification-delivery/services/notification-delivery-retry.service.js';
import { NotificationDeliveryTaskService } from '@modules/notification-delivery/services/notification-delivery-task.service.js';
import { NotificationDeliveryService } from '@modules/notification-delivery/services/notification-delivery.service.js';
import { NotificationProviderSendService } from '@modules/notification-delivery/services/notification-provider-send.service.js';
import type { ITemplatesPublicService } from '@modules/templates/index.js';
import type { IUsersPublicService } from '@modules/users/contracts/index.js';
import type { ProviderRegistryService } from '@packages/kernel/index.js';
import type { BaseMessagePublisherProvider } from '@packages/messaging/index.js';
import type { AuditLogService } from '@packages/security/index.js';

/** Ráp NotificationDeliveryService với các phần con giống NestJS làm, dùng cho test */
export function buildNotificationDelivery(parts: {
  channelsRepo: NotificationDeliveryRepository;
  adapterRegistry: NotificationChannelAdapterRegistry;
  mapper?: NotificationDeliveryMapper;
  auditLogService?: AuditLogService;
  usersPublicService?: IUsersPublicService | null;
  messagePublisher?: BaseMessagePublisherProvider;
  templatesPublicService?: ITemplatesPublicService | null;
  providerRegistry?: ProviderRegistryService;
}): NotificationDeliveryService {
  const { channelsRepo, adapterRegistry, auditLogService, providerRegistry } = parts;
  const mapper = parts.mapper ?? new NotificationDeliveryMapper();
  const governance = new NotificationDeliveryGovernanceService(
    channelsRepo,
    mapper,
    auditLogService,
  );
  const send = new NotificationProviderSendService(channelsRepo, adapterRegistry, providerRegistry);
  const task = new NotificationDeliveryTaskService(
    channelsRepo,
    governance,
    send,
    parts.templatesPublicService,
    providerRegistry,
  );
  return new NotificationDeliveryService(
    channelsRepo,
    adapterRegistry,
    governance,
    new NotificationDeliveryDispatchService(channelsRepo, mapper, task, parts.usersPublicService),
    new NotificationDeliveryRetryService(
      channelsRepo,
      mapper,
      providerRegistry,
      send,
      auditLogService,
    ),
    parts.messagePublisher,
    parts.templatesPublicService,
    providerRegistry,
  );
}
