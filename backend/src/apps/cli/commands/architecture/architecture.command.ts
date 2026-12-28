import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Optional } from '@nestjs/common';
import { ModuleOwnershipService } from '@modules/system-ops/index.js';
import { ArchitectureLinterService } from '../../services/architecture-linter.service.js';
import { ManifestService } from '../../services/manifest.service.js';
import {
  type CliCommandDescriptor,
  type ICliCommandProvider,
} from '../../dispatcher/cli-dispatcher.service.js';

@Injectable()
export class ArchitectureCommand implements ICliCommandProvider {
  constructor(
    private readonly linter: ArchitectureLinterService,
    private readonly manifestService?: ManifestService,
    @Optional() private readonly ownershipService?: ModuleOwnershipService,
  ) {}

  /** Khai báo danh mục các lệnh kiểm tra kiến trúc & quản trị ownership hệ thống */
  public getCommands(): CliCommandDescriptor[] {
    return [
      {
        name: 'arch:check',
        domain: 'Architecture',
        description: 'Kiểm tra tuân thủ quy tắc kiến trúc Modular Monolith và ranh giới module',
        usage: 'npm run cli -- arch:check [--report path/to/arch-report.json]',
        execute: (args: string[]) => this.checkArchitecture(args),
      },
      {
        name: 'architecture:check',
        domain: 'Architecture',
        description: 'Alias cho arch:check',
        usage: 'npm run cli -- architecture:check [--report path/to/arch-report.json]',
        execute: (args: string[]) => this.checkArchitecture(args),
      },
      {
        name: 'governance:owners',
        domain: 'Architecture',
        description: 'Liệt kê team/reviewer chịu trách nhiệm cho từng app, package và module',
        usage: 'npm run cli -- governance:owners [--team=@handle] [--json]',
        execute: (args: string[]) => this.listOwners(args),
      },
      {
        name: 'governance:check',
        domain: 'Architecture',
        description:
          'Kiểm tra độ phủ ownership 100%, tài liệu cốt lõi và đồng bộ .github/CODEOWNERS',
        usage: 'npm run cli -- governance:check [--sync-codeowners] [--json]',
        execute: (args: string[]) => this.checkGovernance(args),
      },
    ];
  }

  /** Thực thi kiểm tra các quy tắc kiến trúc và in báo cáo vi phạm */
  public async checkArchitecture(args: string[] = []): Promise<void> {
    console.log('\n======================================================');
    console.log('       Core Architecture & Boundary Validator         ');
    console.log('======================================================\n');
    console.log('Scanning codebase for architectural rule violations...');

    const report = await this.linter.check();
    const reportArg = this.extractFlagValue(args, '--report');

    if (reportArg) {
      const baseRoot = this.manifestService?.getBackendRoot() ?? process.cwd();
      const reportPath = path.isAbsolute(reportArg) ? reportArg : path.join(baseRoot, reportArg);
      await fs.mkdir(path.dirname(reportPath), { recursive: true });
      await fs.writeFile(
        reportPath,
        `${JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            passed: report.passed,
            totalFilesScanned: report.totalFilesScanned,
            violationCount: report.violations.length,
            violations: report.violations,
            warnings: report.warnings,
          },
          null,
          2,
        )}\n`,
        'utf8',
      );
    }

    console.log(`\nScanned ${report.totalFilesScanned} source files in backend/src/\n`);
    for (const warning of report.warnings) console.log(`[WARNING] ${warning}`);

    if (report.passed) {
      console.log('------------------------------------------------------');
      console.log('✓ ALL ARCHITECTURE CHECKS PASSED: 0 VIOLATIONS FOUND');
      console.log('  [Rule 1] Cross-Module Isolation: OK');
      console.log('  [Rule 2] Packages Purity: OK');
      console.log('  [Rule 3] Test Separation (No tests in src): OK');
      console.log('  [Rule 4] No Circular Dependencies: OK');
      console.log('  [Rule 5] No Direct ORM Entity/Repository Exposure: OK');
      console.log('  [Rule 6] Foreign Key & Cascade Delete Safety: OK');
      console.log('  [Rule 7] I18n Locale Parity & Exception Keys: OK');
      console.log('  [Rule 8] Shared Kernel Utils & ESM Hygiene: OK');
      console.log('  [Rule 9] Dynamic Settings & No Hardcode Hygiene: OK');
      console.log('  [Rule 10] Manifest Dependencies Match Imports: OK');
      console.log('------------------------------------------------------\n');
      return;
    }

    console.log('------------------------------------------------------');
    console.log(`✗ FOUND ${report.violations.length} ARCHITECTURAL VIOLATION(S):\n`);

    for (let i = 0; i < report.violations.length; i++) {
      const v = report.violations[i]!;
      console.log(`[VIOLATION #${i + 1}] Rule: ${v.rule}`);
      console.log(`  File: ${v.file}${v.line ? `:${v.line}` : ''}`);
      console.log(`  Detail: ${v.message}\n`);
    }

    console.log('------------------------------------------------------');
    console.log(
      'Failed! Please fix the architectural violations listed above before proceeding.\n',
    );
    throw new Error(`Architecture validation failed with ${report.violations.length} violations.`);
  }

  /** Liệt kê ownership của apps, packages và modules */
  public async listOwners(args: string[] = []): Promise<void> {
    const svc = this.ownershipService ?? new ModuleOwnershipService();
    const backendRoot = this.manifestService?.getBackendRoot();
    const report = svc.auditOwnership(backendRoot);
    const teamFlag = args.find((a) => a.startsWith('--team='))?.slice('--team='.length);
    const asJson = args.includes('--json');

    const filterByTeam = <T extends { ownership: { team: string } }>(items: readonly T[]): T[] =>
      teamFlag ? items.filter((item) => item.ownership.team === teamFlag) : [...items];

    const filtered = {
      teams: teamFlag ? report.teams.filter((t) => t.handle === teamFlag) : report.teams,
      apps: filterByTeam(report.apps),
      packages: filterByTeam(report.packages),
      modules: filterByTeam(report.modules),
    };

    if (asJson) {
      console.log(JSON.stringify(filtered, null, 2));
      return;
    }

    console.log('\n--- CORE OWNERSHIP DIRECTORY ---');
    console.log(
      `Apps: ${filtered.apps.length} | Packages: ${filtered.packages.length} | Modules: ${filtered.modules.length} | CODEOWNERS in sync: ${report.codeownersInSync ? 'YES' : 'NO'}\n`,
    );
    for (const team of filtered.teams) {
      console.log(
        `  [${team.handle}] ${team.name} — Domain: ${team.domain} | SLA: ${team.reviewSla} | Escalation: ${team.escalationChannel}`,
      );
    }
    console.log('');
    for (const item of [...filtered.apps, ...filtered.packages, ...filtered.modules]) {
      console.log(
        `  ${item.kind.padEnd(7)} ${item.name.padEnd(24)} team=${item.ownership.team.padEnd(24)} tier=${item.ownership.tier.padEnd(10)} reviewers=${item.ownership.reviewers.join(', ')}`,
      );
    }
    console.log('');
  }

  /** Kiểm tra độ phủ ownership 100%, tài liệu cốt lõi và đồng bộ .github/CODEOWNERS */
  public async checkGovernance(args: string[] = []): Promise<void> {
    const svc = this.ownershipService ?? new ModuleOwnershipService();
    const backendRoot = this.manifestService?.getBackendRoot();
    const asJson = args.includes('--json');

    if (args.includes('--sync-codeowners')) {
      const { codeownersPath } = svc.syncCodeowners(backendRoot);
      if (!asJson) {
        console.log(`\n✓ Synchronized CODEOWNERS at ${codeownersPath}`);
      }
    }

    const report = svc.auditOwnership(backendRoot);
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
      if (!report.passed) {
        throw new Error('Governance ownership check failed.');
      }
      return;
    }

    console.log('\n--- CORE GOVERNANCE & OWNERSHIP AUDIT ---');
    console.log(
      `Coverage: ${report.assignedCount}/${report.totalApps + report.totalPackages + report.totalModules} (apps=${report.totalApps}, packages=${report.totalPackages}, modules=${report.totalModules})`,
    );
    console.log(`CODEOWNERS in sync: ${report.codeownersInSync ? 'YES' : 'NO'}`);
    console.log(`Required docs missing: ${report.missingDocs.length}`);

    if (report.unassignedItems.length > 0) {
      console.log(`\n✗ Unassigned items (${report.unassignedItems.length}):`);
      for (const item of report.unassignedItems) console.log(`  - ${item}`);
    }
    if (report.unknownTeamRefs.length > 0) {
      console.log(`\n✗ Unknown team references (${report.unknownTeamRefs.length}):`);
      for (const item of report.unknownTeamRefs) console.log(`  - ${item}`);
    }
    if (report.staleEntries.length > 0) {
      console.log(`\n✗ Stale ownership entries (${report.staleEntries.length}):`);
      for (const item of report.staleEntries) console.log(`  - ${item}`);
    }
    if (report.missingDocs.length > 0) {
      console.log(`\n✗ Missing required core docs (${report.missingDocs.length}):`);
      for (const doc of report.missingDocs) console.log(`  - ${doc}`);
    }
    if (!report.codeownersInSync) {
      console.log(
        '\n✗ .github/CODEOWNERS is out of sync. Run: npm --prefix backend run cli -- governance:check --sync-codeowners',
      );
    }

    if (!report.passed) {
      console.log('');
      throw new Error('Core governance & ownership audit failed.');
    }

    console.log('\n✓ ALL CORE GOVERNANCE & OWNERSHIP CHECKS PASSED\n');
  }

  private extractFlagValue(args: string[], flagName: string): string | undefined {
    const idx = args.indexOf(flagName);
    if (idx >= 0 && idx + 1 < args.length) {
      return args[idx + 1];
    }
    return undefined;
  }
}
