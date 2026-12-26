import { Module } from '@nestjs/common';
import { SampleOrdersService } from './services/sample-orders.service.js';

@Module({
  providers: [SampleOrdersService],
  exports: [SampleOrdersService],
})
export class SampleOrdersModule {}
