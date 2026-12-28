import { type DynamicModule, Module, type Type } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { PackageRegistryService } from './services/package-registry.service.js';
import { SystemInfoService } from './services/system-info.service.js';
import { SystemOverviewService } from './services/system-overview.service.js';
import { SystemSidebarSummaryService } from './services/system-sidebar-summary.service.js';
import { OpsEventService } from './services/ops-event.service.js';
import { SystemOpsController } from './controllers/system-ops.controller.js';
import { SystemVersioningController } from './controllers/system-versioning.controller.js';
import { SystemVersioningModule } from './system-versioning.module.js';
import { HealthModule } from '@modules/health/index.js';
import { RuntimesModule } from '@modules/runtimes/index.js';
import { TrafficModule } from '@modules/traffic/index.js';
import { PerformanceModule } from '@modules/performance/index.js';
import { DatabaseOpsModule } from '@modules/database-ops/index.js';
import { CacheOpsModule } from '@modules/cache-ops/index.js';
import { StorageOpsModule } from '@modules/storage-ops/index.js';
import { MessagingOpsModule } from '@modules/messaging-ops/index.js';
import { HttpClientOpsModule } from '@modules/http-client-ops/index.js';
import { WorkerOpsModule } from '@modules/worker-ops/index.js';
import { SchedulerOpsModule } from '@modules/scheduler-ops/index.js';
import { JobsOpsModule } from '@modules/jobs-ops/index.js';
import { LogsOpsModule } from '@modules/logs-ops/index.js';
import { MetricsOpsModule } from '@modules/metrics-ops/index.js';
import { IncidentsOpsModule } from '@modules/incidents-ops/index.js';
import { BackupOpsModule } from '@modules/backup-ops/index.js';
import { DrOpsModule } from '@modules/dr-ops/index.js';

/** Các module giám sát được nạp cùng system-ops nếu có trong danh sách. */
const MONITORING_MODULES: Readonly<Record<string, Type<unknown>>> = {
  runtimes: RuntimesModule,
  traffic: TrafficModule,
  performance: PerformanceModule,
  'database-ops': DatabaseOpsModule,
  'cache-ops': CacheOpsModule,
  'storage-ops': StorageOpsModule,
  'messaging-ops': MessagingOpsModule,
  'http-client-ops': HttpClientOpsModule,
  'worker-ops': WorkerOpsModule,
  'scheduler-ops': SchedulerOpsModule,
  'jobs-ops': JobsOpsModule,
  'logs-ops': LogsOpsModule,
  'metrics-ops': MetricsOpsModule,
  'incidents-ops': IncidentsOpsModule,
  'backup-ops': BackupOpsModule,
  'dr-ops': DrOpsModule,
};

/** Để trống ở đây: NestJS gộp phần khai báo này với danh sách bên dưới, ghi vào là không bỏ bớt được. */
@Module({})
export class SystemOpsModule {
  /** Nạp system-ops cùng các module giám sát được chọn; không truyền danh sách thì nạp đủ */
  public static forEnabledModules(enabledModules?: readonly string[] | null): DynamicModule {
    const chosenModules = Object.entries(MONITORING_MODULES)
      .filter(([name]) => !enabledModules || enabledModules.includes(name))
      .map(([, monitoringModule]) => monitoringModule);

    return {
      module: SystemOpsModule,
      imports: [DiscoveryModule, SystemVersioningModule, HealthModule, ...chosenModules],
      controllers: [SystemOpsController, SystemVersioningController],
      providers: [
        PackageRegistryService,
        SystemInfoService,
        SystemOverviewService,
        SystemSidebarSummaryService,
        OpsEventService,
      ],
      exports: [
        PackageRegistryService,
        SystemInfoService,
        SystemOverviewService,
        SystemSidebarSummaryService,
        OpsEventService,
        SystemVersioningModule,
        HealthModule,
        ...chosenModules,
      ],
    };
  }
}
