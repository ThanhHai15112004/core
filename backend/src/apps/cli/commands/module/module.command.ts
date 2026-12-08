import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  ProjectFleetService,
  UpgradeOrchestratorService,
  VersionCatalogService,
} from '@modules/system-ops/index.js';
import {
  type CliCommandDescriptor,
  type ICliCommandProvider,
} from '../../dispatcher/cli-dispatcher.service.js';
import { ManifestService } from '../../services/manifest.service.js';
import { ModuleScaffolderService } from '../../services/module-scaffolder.service.js';

function readFlag(args: string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  const match = args.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

@Injectable()
export class ModuleCommand implements ICliCommandProvider {
  private readonly logger = new Logger(ModuleCommand.name);

  constructor(
    private readonly manifestService: ManifestService,
    private readonly scaffolder: ModuleScaffolderService,
    @Optional() private readonly versionCatalog?: VersionCatalogService,
    @Optional() private readonly upgradeOrchestrator?: UpgradeOrchestratorService,
    @Optional() private readonly projectFleet?: ProjectFleetService,
  ) {}

  /** Khai báo danh mục các lệnh thuộc domain Module & Version Management */
  public getCommands(): CliCommandDescriptor[] {
    return [
      {
        name: 'module:list',
        domain: 'Module Management',
        description: 'Liệt kê tất cả các module và trạng thái kích hoạt',
        usage: 'npm run cli -- module:list [--all]',
        execute: (args) => this.listModules(args),
      },
      {
        name: 'module:create',
        domain: 'Module Management',
        description: 'Tạo module mới theo chuẩn cấu trúc hệ thống',
        usage: 'npm run cli -- module:create <name> [--type=project|core] [--with-db]',
        execute: (args) => this.createModule(args),
      },
      {
        name: 'module:add',
        domain: 'Module Management',
        description: 'Kích hoạt và đăng ký module vào project manifest (hỗ trợ --with-deps)',
        usage: 'npm run cli -- module:add <name> [--with-deps]',
        execute: (args) => this.addModule(args),
      },
      {
        name: 'module:enable',
        domain: 'Module Management',
        description: 'Alias của module:add — bật module vào project manifest',
        usage: 'npm run cli -- module:enable <name> [--with-deps]',
        execute: (args) => this.addModule(args),
      },
      {
        name: 'module:disable',
        domain: 'Module Management',
        description: 'Tắt và gỡ module khỏi project manifest (hỗ trợ --cascade)',
        usage: 'npm run cli -- module:disable <name> [--cascade]',
        execute: (args) => this.disableModule(args),
      },
      {
        name: 'version:matrix',
        domain: 'Module Management',
        description: 'Hiển thị phiên bản Core (SemVer) và bảng tương thích Core ↔ Module',
        usage: 'npm run cli -- version:matrix [--catalog=<path>] [--json]',
        execute: (args) => this.showVersionMatrix(args),
      },
      {
        name: 'module:check-updates',
        domain: 'Module Management',
        description: 'Kiểm tra phiên bản mới khả dụng cho Core và từng module',
        usage: 'npm run cli -- module:check-updates [--catalog=<path>] [--json]',
        execute: (args) => this.checkUpdates(args),
      },
      {
        name: 'module:upgrade',
        domain: 'Module Management',
        description:
          'Xem trước (--preview) hoặc nâng cấp Core / Module (--apply) kèm kiểm tra tương thích, config, migration',
        usage:
          'npm run cli -- module:upgrade <name|core> [--to=<ver>] [--preview | --apply] [--allow-breaking] [--catalog=<path>] [--json]',
        execute: (args) => this.upgradeTarget(args),
      },
      {
        name: 'version:deprecations',
        domain: 'Module Management',
        description: 'Liệt kê các API / tính năng sắp bị loại bỏ và thời gian chuyển đổi (Sunset)',
        usage: 'npm run cli -- version:deprecations [--catalog=<path>] [--json]',
        execute: (args) => this.listDeprecations(args),
      },
      {
        name: 'version:rollback-guide',
        domain: 'Module Management',
        description:
          'Sinh hướng dẫn rollback / khôi phục cho nâng cấp Core hoặc Module (không giả định downgrade package là đủ)',
        usage:
          'npm run cli -- version:rollback-guide <name|core> --from=<v1> --to=<v2> [--catalog=<path>] [--json]',
        execute: (args) => this.showRollbackGuide(args),
      },
      {
        name: 'project:versions',
        domain: 'Module Management',
        description:
          'Theo dõi các dự án đang dùng Core và xếp hạng ưu tiên nâng cấp (cũ / dính lỗ hổng)',
        usage:
          'npm run cli -- project:versions [--report --code=<code> --name=<name> --env=<env> --core=<ver> --owner=<team>] [--json]',
        execute: (args) => this.manageProjectVersions(args),
      },
    ];
  }

  /** 1.7.3: Liệt kê module đang dùng */
  public async listModules(_args: string[]): Promise<void> {
    const modules = await this.manifestService.discoverAllModules();

    console.log('\n--- CORE & PROJECT MODULES STATUS ---');
    console.log(
      '┌──────────────────────────────┬─────────┬─────────┬──────────┬──────────────────────────────┬────────────────────────┐',
    );
    console.log(
      '│ Module Name                  │ Type    │ Version │ Status   │ Dependencies                 │ Tables                 │',
    );
    console.log(
      '├──────────────────────────────┼─────────┼─────────┼──────────┼──────────────────────────────┼────────────────────────┤',
    );

    let enabledCount = 0;
    for (const m of modules) {
      if (m.isEnabled) enabledCount++;
      const name = m.name.padEnd(28).slice(0, 28);
      const type = m.type.padEnd(7);
      const ver = (m.manifest.version ?? '1.0.0').padEnd(7);
      const status = (m.isEnabled ? 'ENABLED ' : 'DISABLED').padEnd(8);
      const deps = (m.manifest.dependencies?.join(', ') || '-').padEnd(28).slice(0, 28);
      const tables = (m.manifest.database?.tables?.join(', ') || '-').padEnd(22).slice(0, 22);

      console.log(`│ ${name} │ ${type} │ ${ver} │ ${status} │ ${deps} │ ${tables} │`);
    }

    console.log(
      '└──────────────────────────────┴─────────┴─────────┴──────────┴──────────────────────────────┴────────────────────────┘',
    );
    console.log(
      `Total: ${modules.length} modules (${enabledCount} enabled, ${modules.length - enabledCount} disabled)\n`,
    );
  }

  /** 1.7.1: Tạo module mới */
  public async createModule(args: string[]): Promise<void> {
    const name = args.find((a) => !a.startsWith('--'));
    if (!name) {
      throw new Error(
        'Module name is required. Usage: npm run cli -- module:create <module-name> [--type=project|core] [--with-db]',
      );
    }

    const typeArg = args.find((a) => a.startsWith('--type='));
    const type = typeArg?.split('=')[1] === 'core' ? 'core' : 'project';
    const withDb = args.includes('--with-db');

    console.log(`\nScaffolding new ${type} module "${name}" (withDb=${withDb})...`);
    const result = await this.scaffolder.scaffold({
      name,
      type,
      withDb,
    });

    console.log(`\n✓ Module "${result.moduleName}" created successfully!`);
    console.log(`  Location: ${result.targetDirectory}`);
    console.log('  Created files:');
    for (const file of result.createdFiles) {
      console.log(`    - ${file}`);
    }
    console.log(
      `\nNext step: Run "npm run cli -- module:add ${result.moduleName}" to enable this module in project.manifest.json.\n`,
    );
  }

  /** 1.7.2: Thêm module vào dự án */
  public async addModule(args: string[]): Promise<void> {
    const name = args.find((a) => !a.startsWith('--'));
    if (!name) {
      throw new Error(
        'Module name is required. Usage: npm run cli -- module:add <module-name> [--with-deps]',
      );
    }

    const withDeps = args.includes('--with-deps');
    console.log(`\nEnabling module "${name}"${withDeps ? ' (with dependencies)' : ''}...`);
    const result = await this.manifestService.enableModule(name, { withDeps });

    if (!result.success) {
      this.logger.error(result.message);
      throw new Error(result.message);
    }

    console.log(`✓ ${result.message}`);
    if (result.missingDependencies && result.missingDependencies.length > 0) {
      console.log(
        `\n[WARNING] This module has dependencies that are not yet enabled in project.manifest.json:`,
      );
      for (const dep of result.missingDependencies) {
        console.log(`  - ${dep}`);
      }
      console.log(
        `Run "npm run cli -- module:add ${name} --with-deps" to auto-enable missing dependencies.\n`,
      );
    }
  }

  /** Tắt module khỏi project.manifest.json */
  public async disableModule(args: string[]): Promise<void> {
    const name = args.find((a) => !a.startsWith('--'));
    if (!name) {
      throw new Error(
        'Module name is required. Usage: npm run cli -- module:disable <module-name> [--cascade]',
      );
    }

    const cascade = args.includes('--cascade');
    console.log(`\nDisabling module "${name}"${cascade ? ' (with dependents cascade)' : ''}...`);
    const result = await this.manifestService.disableModule(name, { cascade });

    if (!result.success) {
      this.logger.error(result.message);
      throw new Error(result.message);
    }

    console.log(`✓ ${result.message}\n`);
  }

  public async showVersionMatrix(args: string[]): Promise<void> {
    if (!this.versionCatalog) {
      throw new Error('VersionCatalogService is not available.');
    }
    const report = this.versionCatalog.getCompatibilityMatrix({
      catalogPath: readFlag(args, 'catalog'),
      backendRoot: this.manifestService.getBackendRoot(),
    });
    if (args.includes('--json')) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }

    console.log('\n--- CORE & MODULE COMPATIBILITY MATRIX ---');
    console.log(
      `Core Version: ${report.coreVersion} (Latest: ${report.latestCoreVersion}, Channel: ${report.releaseChannel})`,
    );
    console.log(
      `Compatible: ${report.compatibleCount} | Incompatible: ${report.incompatibleCount} | Updatable: ${report.updatableCount}\n`,
    );
    for (const m of report.modules) {
      const updateTag = m.updateAvailable ? ` -> ${m.latestAvailableVersion} (${m.bumpType})` : '';
      console.log(
        `  - ${m.name.padEnd(24)} v${m.installedVersion.padEnd(8)} core:${m.compatibleCoreRange.padEnd(10)} [${m.compatibilityStatus}]${updateTag}`,
      );
    }
    console.log('');
  }

  public async checkUpdates(args: string[]): Promise<void> {
    if (!this.upgradeOrchestrator) {
      throw new Error('UpgradeOrchestratorService is not available.');
    }
    const report = await this.upgradeOrchestrator.checkUpdates({
      catalogPath: readFlag(args, 'catalog'),
      backendRoot: this.manifestService.getBackendRoot(),
    });
    if (args.includes('--json')) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }

    console.log('\n--- CORE & MODULE AVAILABLE UPDATES ---');
    console.log(
      `Core: ${report.coreVersion} (Latest: ${report.latestCoreVersion}) | Upgradable: ${report.upgradableCount} | Security Updates: ${report.securityUpdateCount}\n`,
    );
    if (report.coreUpdate) {
      console.log(
        `  [CORE] core ${report.coreUpdate.currentVersion} -> ${report.coreUpdate.latestVersion} (${report.coreUpdate.bumpType})`,
      );
    }
    for (const u of report.moduleUpdates) {
      console.log(
        `  [MODULE] ${u.targetName.padEnd(20)} ${u.currentVersion} -> ${u.latestVersion} (${u.bumpType}, compatible=${u.compatibleTargetVersion ?? 'NO'}, breaking=${u.hasBreakingChanges}, migrations=${u.hasMigrations})`,
      );
    }
    console.log('');
  }

  public async upgradeTarget(args: string[]): Promise<void> {
    if (!this.upgradeOrchestrator) {
      throw new Error('UpgradeOrchestratorService is not available.');
    }
    const targetName = args.find((a) => !a.startsWith('--'));
    if (!targetName) {
      throw new Error(
        'Target name is required. Usage: npm run cli -- module:upgrade <name|core> [--to=<ver>] [--preview | --apply]',
      );
    }
    const targetType = targetName.toLowerCase() === 'core' ? 'CORE' : 'MODULE';
    const toVersion = readFlag(args, 'to');
    const catalogPath = readFlag(args, 'catalog');
    const isApply = args.includes('--apply');
    const allowBreaking = args.includes('--allow-breaking');
    const asJson = args.includes('--json');
    const backendRoot = this.manifestService.getBackendRoot();

    if (!isApply) {
      const preview = await this.upgradeOrchestrator.previewUpgrade({
        targetType,
        targetName,
        toVersion,
        catalogPath,
        backendRoot,
      });
      if (asJson) {
        console.log(JSON.stringify(preview, null, 2));
        return;
      }
      console.log('\n--- UPGRADE PREVIEW (NO FILES MODIFIED) ---');
      console.log(
        `Target: ${preview.targetType}:${preview.targetName} | ${preview.currentVersion} -> ${preview.targetVersion} (${preview.bumpType})`,
      );
      console.log(`Compatible: ${preview.compatible} | Can Upgrade: ${preview.canUpgrade}`);
      if (preview.blockers.length > 0) console.log('Blockers:', preview.blockers.join('; '));
      if (preview.warnings.length > 0) console.log('Warnings:', preview.warnings.join('; '));
      console.log(
        `Config Changes: ${preview.configChanges.length} | Migrations: ${preview.migrations.length} | Breaking: ${preview.breakingChanges.length}`,
      );
      console.log(
        `Rollback Strategy: ${preview.rollbackGuide.strategy} — ${preview.rollbackGuide.schemaImpactWarning}`,
      );
      console.log('\nRun with --apply to update manifests & package.json.\n');
      return;
    }

    const result = await this.upgradeOrchestrator.applyUpgrade({
      targetType,
      targetName,
      toVersion,
      allowBreaking,
      executedBy: readFlag(args, 'actor') ?? 'cli-operator',
      catalogPath,
      backendRoot,
    });
    if (asJson) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(
        `\n✓ Upgraded ${result.targetType}:${result.targetName} ${result.fromVersion} -> ${result.toVersion} (${result.upgradeCode})`,
      );
      console.log('Updated files:');
      for (const f of result.updatedFiles) console.log(`  - ${f}`);
      console.log('');
    }
  }

  public async listDeprecations(args: string[]): Promise<void> {
    if (!this.versionCatalog) {
      throw new Error('VersionCatalogService is not available.');
    }
    const items = this.versionCatalog.listDeprecations({
      catalogPath: readFlag(args, 'catalog'),
      backendRoot: this.manifestService.getBackendRoot(),
    });
    if (args.includes('--json')) {
      console.log(JSON.stringify(items, null, 2));
      return;
    }
    console.log('\n--- DEPRECATED APIS & FEATURES ---');
    if (items.length === 0) {
      console.log('No active deprecations found.\n');
      return;
    }
    for (const d of items) {
      console.log(
        `  [${d.status}] ${d.code} (${d.kind}) | Target: ${d.target} | Sunset: ${d.sunsetAt} (${d.daysRemaining}d) | Replacement: ${d.replacement ?? '-'}`,
      );
    }
    console.log('');
  }

  public async showRollbackGuide(args: string[]): Promise<void> {
    if (!this.upgradeOrchestrator) {
      throw new Error('UpgradeOrchestratorService is not available.');
    }
    const targetName = args.find((a) => !a.startsWith('--'));
    const fromVersion = readFlag(args, 'from');
    const toVersion = readFlag(args, 'to');
    if (!targetName || !fromVersion || !toVersion) {
      throw new Error(
        'Usage: npm run cli -- version:rollback-guide <name|core> --from=<v1> --to=<v2>',
      );
    }
    const guide = this.upgradeOrchestrator.generateRollbackGuide({
      targetType: targetName.toLowerCase() === 'core' ? 'CORE' : 'MODULE',
      targetName,
      fromVersion,
      toVersion,
      catalogPath: readFlag(args, 'catalog'),
      backendRoot: this.manifestService.getBackendRoot(),
    });
    if (args.includes('--json')) {
      console.log(JSON.stringify(guide, null, 2));
      return;
    }
    console.log('\n--- UPGRADE ROLLBACK & RECOVERY GUIDE ---');
    console.log(
      `Target: ${guide.targetType}:${guide.targetName} (${guide.toVersion} -> ${guide.fromVersion}) | Strategy: ${guide.strategy}`,
    );
    console.log(`Package Downgrade Sufficient: ${guide.packageDowngradeSufficient ? 'YES' : 'NO'}`);
    console.log(`Warning: ${guide.schemaImpactWarning}\n`);
    for (const s of guide.steps) {
      console.log(`  ${s.order}. ${s.title}: ${s.detail}`);
      if (s.command) console.log(`     $ ${s.command}`);
    }
    console.log('');
  }

  public async manageProjectVersions(args: string[]): Promise<void> {
    if (!this.projectFleet) {
      throw new Error('ProjectFleetService is not available.');
    }
    const asJson = args.includes('--json');
    const catalogPath = readFlag(args, 'catalog');
    const backendRoot = this.manifestService.getBackendRoot();

    if (args.includes('--report')) {
      const code = readFlag(args, 'code');
      const name = readFlag(args, 'name') ?? code;
      const coreVersion = readFlag(args, 'core');
      if (!code || !name || !coreVersion) {
        throw new Error(
          'Usage: npm run cli -- project:versions --report --code=<code> --name=<name> --core=<ver> [--env=<env>] [--owner=<team>]',
        );
      }
      const reported = await this.projectFleet.reportProject({
        projectCode: code,
        projectName: name,
        coreVersion,
        environment: readFlag(args, 'env') ?? 'production',
        ownerTeam: readFlag(args, 'owner') ?? null,
        catalogPath,
        backendRoot,
      });
      console.log(JSON.stringify(reported, null, 2));
      return;
    }

    const fleet = await this.projectFleet.listProjects({ catalogPath, backendRoot });
    if (asJson) {
      console.log(JSON.stringify(fleet, null, 2));
      return;
    }
    console.log('\n--- TRACKED PROJECTS VERSION FLEET ---');
    console.log(
      `Total: ${fleet.totalProjects} | CRITICAL: ${fleet.criticalCount} | HIGH: ${fleet.highCount} | MEDIUM: ${fleet.mediumCount} | LOW: ${fleet.lowCount} | Vulnerable: ${fleet.vulnerableProjects}\n`,
    );
    for (const p of fleet.projects) {
      console.log(
        `  [${p.upgradePriority}] ${p.projectCode.padEnd(20)} env=${p.environment.padEnd(12)} core=${p.coreVersion.padEnd(8)} outdated=${p.outdatedLevel.padEnd(13)} vulns=${p.vulnerableCount}`,
      );
    }
    console.log('');
  }
}
