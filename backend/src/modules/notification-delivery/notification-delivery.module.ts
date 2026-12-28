import { Global, Module, Optional } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseModule } from '@packages/database/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import { SecurityModule } from '@packages/security/index.js';
import { UsersModule } from '@modules/users/index.js';
import {
  EmailChannelProviderAdapter,
  NotificationChannelAdapterRegistry,
  PushChannelProviderAdapter,
  SmsChannelProviderAdapter,
} from './adapters/notification-channel.adapters.js';
import { NOTIFICATION_DELIVERY_PUBLIC_SERVICE } from './contracts/index.js';
import { NotificationDeliveryController } from './controllers/notification-delivery.controller.js';
import { NotificationDeliveryEntity } from './entities/notification-delivery.entity.js';
import { NotificationPushSubscriptionEntity } from './entities/notification-push-subscription.entity.js';
import { NotificationQuotaUsageEntity } from './entities/notification-quota-usage.entity.js';
import { NotificationSuppressionEntity } from './entities/notification-suppression.entity.js';
import enNotificationDelivery from './locales/en/notification-delivery.json' with { type: 'json' };
import viNotificationDelivery from './locales/vi/notification-delivery.json' with { type: 'json' };
import { NotificationDeliveryMapper } from './mappers/notification-delivery.mapper.js';
import { NotificationDeliveryRepository } from './repositories/notification-delivery.repository.js';
import { NotificationDeliveryGovernanceService } from './services/notification-delivery-governance.service.js';
import { NotificationDeliveryService } from './services/notification-delivery.service.js';
import { NotificationProviderSendService } from './services/notification-provider-send.service.js';
import { NotificationDeliveryTaskService } from './services/notification-delivery-task.service.js';
import { NotificationDeliveryDispatchService } from './services/notification-delivery-dispatch.service.js';
import { NotificationDeliveryRetryService } from './services/notification-delivery-retry.service.js';

new CoreI18nService().registerNamespace('notification-delivery', {
  vi: viNotificationDelivery,
  en: enNotificationDelivery,
});

/** Dùng chung toàn hệ thống: module khác tự nhận được nếu dự án có cài, không cần import */
@Global()
@Module({
  imports: [
    DatabaseModule,
    SecurityModule,
    UsersModule,
    TypeOrmModule.forFeature([
      NotificationDeliveryEntity,
      NotificationSuppressionEntity,
      NotificationPushSubscriptionEntity,
      NotificationQuotaUsageEntity,
    ]),
  ],
  controllers: [NotificationDeliveryController],
  providers: [
    NotificationDeliveryRepository,
    NotificationDeliveryMapper,
    EmailChannelProviderAdapter,
    SmsChannelProviderAdapter,
    PushChannelProviderAdapter,
    {
      provide: NotificationChannelAdapterRegistry,
      useFactory: (
        emailAdapter: EmailChannelProviderAdapter,
        smsAdapter: SmsChannelProviderAdapter,
        pushAdapter: PushChannelProviderAdapter,
      ) => new NotificationChannelAdapterRegistry(emailAdapter, smsAdapter, pushAdapter),
      inject: [EmailChannelProviderAdapter, SmsChannelProviderAdapter, PushChannelProviderAdapter],
    },
    NotificationDeliveryGovernanceService,
    NotificationProviderSendService,
    NotificationDeliveryTaskService,
    NotificationDeliveryDispatchService,
    NotificationDeliveryRetryService,
    NotificationDeliveryService,
    {
      provide: NOTIFICATION_DELIVERY_PUBLIC_SERVICE,
      useExisting: NotificationDeliveryService,
    },
  ],
  exports: [
    NotificationDeliveryMapper,
    EmailChannelProviderAdapter,
    SmsChannelProviderAdapter,
    PushChannelProviderAdapter,
    NotificationChannelAdapterRegistry,
    NotificationDeliveryService,
    NOTIFICATION_DELIVERY_PUBLIC_SERVICE,
  ],
})
export class NotificationDeliveryModule {
  constructor(@Optional() i18n?: CoreI18nService) {
    i18n?.registerNamespace('notification-delivery', {
      vi: viNotificationDelivery,
      en: enNotificationDelivery,
    });
  }
}
