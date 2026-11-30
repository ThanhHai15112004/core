import { Module, type OnApplicationBootstrap } from '@nestjs/common';
import { KernelModule } from '@packages/kernel/index.js';
import { ConfigModule } from '@packages/config/index.js';
import { LoggingModule } from '@packages/logging/index.js';
import { I18nModule } from '@packages/i18n/index.js';
import { DatabaseModule } from '@packages/database/index.js';
import { CacheModule } from '@packages/cache/index.js';
import { StorageModule } from '@packages/storage/index.js';
import { MessagingModule } from '@packages/messaging/index.js';
import { RedisModule } from '@packages/redis/index.js';
import { RuntimeAgentModule } from '@packages/runtime/index.js';
import { BackupOpsModule } from '@modules/backup-ops/index.js';
import { DatabaseDeployModule } from '@modules/database-ops/index.js';
import { SystemVersioningModule } from '@modules/system-ops/index.js';
import { DrOpsModule } from '@modules/dr-ops/index.js';

// CLI Dispatcher & Services
import { CliDispatcherService } from './dispatcher/cli-dispatcher.service.js';
import { ManifestService } from './services/manifest.service.js';
import { ModuleScaffolderService } from './services/module-scaffolder.service.js';
import { ArchitectureLinterService } from './services/architecture-linter.service.js';
import { ProjectScaffolderService } from './services/project-scaffolder.service.js';
import { RuntimeBenchmarkService } from './services/runtime-benchmark.service.js';

// Commands
import { SystemCommand } from './commands/system/system.command.js';
import { ModuleCommand } from './commands/module/module.command.js';
import { DoctorCommand } from './commands/health/doctor.command.js';
import { MigrationCommand } from './commands/database/migration.command.js';
import { SeedCommand } from './commands/database/seed.command.js';
import { DataRepairCommand } from './commands/database/data-repair.command.js';
import { BackupCommand } from './commands/database/backup.command.js';
import { DrCommand } from './commands/system/dr.command.js';
import { ArchitectureCommand } from './commands/architecture/architecture.command.js';
import { OpenApiCommand } from './commands/architecture/openapi.command.js';
import { ProjectCommand } from './commands/project/project.command.js';

@Module({
  imports: [
    KernelModule,
    ConfigModule,
    RedisModule,
    RuntimeAgentModule.forRuntime({ id: 'cli', kind: 'on-demand' }),
    I18nModule,
    LoggingModule.forRoot({ runtime: 'cli' }),
    DatabaseModule,
    CacheModule,
    StorageModule,
    MessagingModule,
    BackupOpsModule,
    DatabaseDeployModule,
    SystemVersioningModule,
    DrOpsModule,
  ],
  providers: [
    CliDispatcherService,
    ManifestService,
    ModuleScaffolderService,
    ArchitectureLinterService,
    ProjectScaffolderService,
    RuntimeBenchmarkService,
    SystemCommand,
    ModuleCommand,
    DoctorCommand,
    MigrationCommand,
    SeedCommand,
    DataRepairCommand,
    BackupCommand,
    DrCommand,
    ArchitectureCommand,
    OpenApiCommand,
    ProjectCommand,
  ],
  exports: [
    CliDispatcherService,
    ManifestService,
    ModuleScaffolderService,
    ArchitectureLinterService,
    ProjectScaffolderService,
    RuntimeBenchmarkService,
    SystemCommand,
    ModuleCommand,
    DoctorCommand,
    MigrationCommand,
    SeedCommand,
    DataRepairCommand,
    BackupCommand,
    DrCommand,
    ArchitectureCommand,
    OpenApiCommand,
    ProjectCommand,
  ],
})
export class CliModule implements OnApplicationBootstrap {
  constructor(
    private readonly dispatcher: CliDispatcherService,
    private readonly systemCommand: SystemCommand,
    private readonly moduleCommand: ModuleCommand,
    private readonly doctorCommand: DoctorCommand,
    private readonly migrationCommand: MigrationCommand,
    private readonly seedCommand: SeedCommand,
    private readonly dataRepairCommand: DataRepairCommand,
    private readonly backupCommand: BackupCommand,
    private readonly drCommand: DrCommand,
    private readonly architectureCommand: ArchitectureCommand,
    private readonly openApiCommand: OpenApiCommand,
    private readonly projectCommand: ProjectCommand,
  ) {}

  /** Đăng ký toàn bộ các command providers vào dispatcher khi ứng dụng khởi chạy */
  public onApplicationBootstrap(): void {
    // Đăng ký toàn bộ command providers vào dispatcher
    this.dispatcher.registerProvider(this.systemCommand);
    this.dispatcher.registerProvider(this.moduleCommand);
    this.dispatcher.registerProvider(this.doctorCommand);
    this.dispatcher.registerProvider(this.migrationCommand);
    this.dispatcher.registerProvider(this.seedCommand);
    this.dispatcher.registerProvider(this.dataRepairCommand);
    this.dispatcher.registerProvider(this.backupCommand);
    this.dispatcher.registerProvider(this.drCommand);
    this.dispatcher.registerProvider(this.architectureCommand);
    this.dispatcher.registerProvider(this.openApiCommand);
    this.dispatcher.registerProvider(this.projectCommand);
  }
}
