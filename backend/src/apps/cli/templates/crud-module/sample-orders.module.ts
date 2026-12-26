import { Module, Optional } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseModule } from '@packages/database/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import { SecurityModule } from '@packages/security/index.js';
import { SampleOrdersController } from './controllers/sample-orders.controller.js';
import { SampleOrdersEntity } from './entities/sample-orders.entity.js';
import enMessages from './locales/en/sample-orders.json' with { type: 'json' };
import viMessages from './locales/vi/sample-orders.json' with { type: 'json' };
import { SampleOrdersMapper } from './mappers/sample-orders.mapper.js';
import { SampleOrdersRepository } from './repositories/sample-orders.repository.js';
import { SampleOrdersService } from './services/sample-orders.service.js';

@Module({
  imports: [DatabaseModule, SecurityModule, TypeOrmModule.forFeature([SampleOrdersEntity])],
  controllers: [SampleOrdersController],
  providers: [SampleOrdersRepository, SampleOrdersMapper, SampleOrdersService],
  exports: [SampleOrdersService],
})
export class SampleOrdersModule {
  constructor(@Optional() i18n?: CoreI18nService) {
    i18n?.registerNamespace('sample-orders', { vi: viMessages, en: enMessages });
  }
}
