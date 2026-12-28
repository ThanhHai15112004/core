import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseModule } from '@packages/database/index.js';
import { BackupOpsModule } from '@modules/backup-ops/index.js';
import { DATABASE_OPS_PUBLIC_SERVICE } from './contracts/index.js';
import { DbBackfillJobEntity } from './entities/db-backfill-job.entity.js';
import { DbMigrationRolloutEntity } from './entities/db-migration-rollout.entity.js';
import { DbBackfillJobRepository } from './repositories/db-backfill-job.repository.js';
import { DbMigrationRolloutRepository } from './repositories/db-migration-rollout.repository.js';
import { BackfillOrchestratorService } from './services/backfill-orchestrator.service.js';
import { MigrationDeployService } from './services/migration-deploy.service.js';

/**
 * Module tách riêng cho Safe Migration Deploy & Queue Backfill (không phụ thuộc MetricsModule/Monitor interval)
 * để API (`DatabaseOpsModule`), CLI (`CliModule`), và Worker (`WorkerModule`) dùng chung an toàn.
 */
@Module({
  imports: [
    DatabaseModule,
    BackupOpsModule,
    TypeOrmModule.forFeature([DbMigrationRolloutEntity, DbBackfillJobEntity]),
  ],
  providers: [
    DbMigrationRolloutRepository,
    DbBackfillJobRepository,
    MigrationDeployService,
    BackfillOrchestratorService,
    {
      provide: DATABASE_OPS_PUBLIC_SERVICE,
      useExisting: BackfillOrchestratorService,
    },
  ],
  exports: [MigrationDeployService, BackfillOrchestratorService, DATABASE_OPS_PUBLIC_SERVICE],
})
export class DatabaseDeployModule {}
