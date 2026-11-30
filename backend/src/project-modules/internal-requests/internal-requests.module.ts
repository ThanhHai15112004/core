import { Module, Optional } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseModule } from '@packages/database/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import { SecurityModule } from '@packages/security/index.js';
import { FilesModule } from '@modules/files/index.js';
import { NotificationsModule } from '@modules/notifications/index.js';
import { ImportsModule } from '@modules/imports/index.js';
import { ExportsModule } from '@modules/exports/index.js';
import { INTERNAL_REQUESTS_PUBLIC_SERVICE } from './contracts/index.js';
import { InternalRequestsController } from './controllers/internal-requests.controller.js';
import { InternalRequestEntity } from './entities/internal-request.entity.js';
import { InternalRequestMapper } from './mappers/internal-request.mapper.js';
import { InternalRequestRepository } from './repositories/internal-request.repository.js';
import { InternalRequestsService } from './services/internal-requests.service.js';
import viMessages from './locales/vi/internal-requests.json' with { type: 'json' };
import enMessages from './locales/en/internal-requests.json' with { type: 'json' };

@Module({
  imports: [
    DatabaseModule,
    SecurityModule,
    FilesModule,
    NotificationsModule,
    ImportsModule,
    ExportsModule,
    TypeOrmModule.forFeature([InternalRequestEntity]),
  ],
  controllers: [InternalRequestsController],
  providers: [
    InternalRequestRepository,
    InternalRequestMapper,
    InternalRequestsService,
    {
      provide: INTERNAL_REQUESTS_PUBLIC_SERVICE,
      useExisting: InternalRequestsService,
    },
  ],
  exports: [InternalRequestsService, INTERNAL_REQUESTS_PUBLIC_SERVICE],
})
export class InternalRequestsModule {
  constructor(@Optional() i18n?: CoreI18nService) {
    i18n?.registerNamespace('internal-requests', { vi: viMessages, en: enMessages });
  }
}
