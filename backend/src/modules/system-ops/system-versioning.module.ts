import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseModule } from '@packages/database/index.js';
import { CoreProjectVersionEntity } from './entities/core-project-version.entity.js';
import { CoreUpgradeHistoryEntity } from './entities/core-upgrade-history.entity.js';
import { CoreProjectVersionRepository } from './repositories/core-project-version.repository.js';
import { CoreUpgradeHistoryRepository } from './repositories/core-upgrade-history.repository.js';
import { ModuleOwnershipService } from './services/module-ownership.service.js';
import { ProjectFleetService } from './services/project-fleet.service.js';
import { UpgradeOrchestratorService } from './services/upgrade-orchestrator.service.js';
import { VersionCatalogService } from './services/version-catalog.service.js';

/**
 * Module tách riêng cho quản lý phiên bản Core/Module, Compatibility Matrix, Upgrade Preview, Fleet Tracking & Ownership Governance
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
    ModuleOwnershipService,
  ],
  exports: [
    VersionCatalogService,
    UpgradeOrchestratorService,
    ProjectFleetService,
    ModuleOwnershipService,
  ],
})
export class SystemVersioningModule {}
