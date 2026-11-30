import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseModule } from '@packages/database/index.js';
import { CorePilotFeedbackEntity } from './entities/core-pilot-feedback.entity.js';
import { CoreProjectVersionEntity } from './entities/core-project-version.entity.js';
import { CoreUpgradeHistoryEntity } from './entities/core-upgrade-history.entity.js';
import { CorePilotFeedbackRepository } from './repositories/core-pilot-feedback.repository.js';
import { CoreProjectVersionRepository } from './repositories/core-project-version.repository.js';
import { CoreUpgradeHistoryRepository } from './repositories/core-upgrade-history.repository.js';
import { ModuleOwnershipService } from './services/module-ownership.service.js';
import { PilotFeedbackService } from './services/pilot-feedback.service.js';
import { ProjectFleetService } from './services/project-fleet.service.js';
import { ReleaseReadinessService } from './services/release-readiness.service.js';
import { UpgradeOrchestratorService } from './services/upgrade-orchestrator.service.js';
import { VersionCatalogService } from './services/version-catalog.service.js';

/**
 * Module tách riêng cho quản lý phiên bản Core/Module, Compatibility Matrix, Upgrade Preview, Fleet Tracking, Ownership Governance, Pilot Feedback & Core V1 Release Readiness
 * (không phụ thuộc MetricsModule để `CliModule` và `SystemOpsModule` dùng chung an toàn).
 */
@Module({
  imports: [
    DatabaseModule,
    TypeOrmModule.forFeature([
      CoreProjectVersionEntity,
      CoreUpgradeHistoryEntity,
      CorePilotFeedbackEntity,
    ]),
  ],
  providers: [
    CoreProjectVersionRepository,
    CoreUpgradeHistoryRepository,
    CorePilotFeedbackRepository,
    VersionCatalogService,
    UpgradeOrchestratorService,
    ProjectFleetService,
    ModuleOwnershipService,
    PilotFeedbackService,
    ReleaseReadinessService,
  ],
  exports: [
    VersionCatalogService,
    UpgradeOrchestratorService,
    ProjectFleetService,
    ModuleOwnershipService,
    PilotFeedbackService,
    ReleaseReadinessService,
  ],
})
export class SystemVersioningModule {}
