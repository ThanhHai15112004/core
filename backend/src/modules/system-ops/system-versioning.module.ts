import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseModule } from '@packages/database/index.js';
import { CoreProjectVersionEntity } from './entities/core-project-version.entity.js';
import { CoreUpgradeHistoryEntity } from './entities/core-upgrade-history.entity.js';
import { CoreProjectVersionRepository } from './repositories/core-project-version.repository.js';
import { CoreUpgradeHistoryRepository } from './repositories/core-upgrade-history.repository.js';
import { ProjectFleetService } from './services/project-fleet.service.js';
import { UpgradeOrchestratorService } from './services/upgrade-orchestrator.service.js';
import { VersionCatalogService } from './services/version-catalog.service.js';

/**
 * Module tách riêng cho quản lý phiên bản Core/Module, Compatibility Matrix, Upgrade Preview & Fleet Tracking
 * (không phụ thuộc MetricsModule để `CliModule` và `SystemOpsModule` dùng chung an toàn).
 */
@Module({
  imports: [
    DatabaseModule,
    TypeOrmModule.forFeature([CoreProjectVersionEntity, CoreUpgradeHistoryEntity]),
  ],
  providers: [
    CoreProjectVersionRepository,
    CoreUpgradeHistoryRepository,
    VersionCatalogService,
    UpgradeOrchestratorService,
    ProjectFleetService,
  ],
  exports: [VersionCatalogService, UpgradeOrchestratorService, ProjectFleetService],
})
export class SystemVersioningModule {}
