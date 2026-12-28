import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Optional } from '@nestjs/common';
import type {
  PilotFeedbackCategory,
  PilotFeedbackSeverity,
  PilotFeedbackStatus,
} from '@packages/kernel/index.js';
import { PilotFeedbackService, ReleaseReadinessService } from '@modules/system-ops/index.js';
import {
  type CliCommandDescriptor,
  type ICliCommandProvider,
} from '../../dispatcher/cli-dispatcher.service.js';
import { ManifestService } from '../../services/manifest.service.js';
import {
  ProjectScaffolderService,
  type ProjectPresetName,
} from '../../services/project-scaffolder.service.js';
import { RuntimeBenchmarkService } from '../../services/runtime-benchmark.service.js';

function readFlag(args: string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  const match = args.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

@Injectable()
export class ProjectCommand implements ICliCommandProvider {
  constructor(
    private readonly manifestService: ManifestService,
    private readonly projectScaffolder: ProjectScaffolderService,
    private readonly benchmarkService: RuntimeBenchmarkService,
    @Optional() private readonly pilotFeedbackService?: PilotFeedbackService,
    @Optional() private readonly releaseReadinessService?: ReleaseReadinessService,
  ) {}

  public getCommands(): CliCommandDescriptor[] {
    return [
      {
        name: 'project:presets',
        domain: 'Project & Release V1',
        description: 'Liệt kê các preset khởi tạo dự án quản trị mẫu / Pilot',
        usage: 'npm run cli -- project:presets [--json]',
        execute: (args) => this.listPresets(args),
      },
      {
        name: 'project:init',
        domain: 'Project & Release V1',
        description:
          'Khởi tạo một dự án quản trị mẫu / Pilot bằng Core CLI (manifest, .env, docker-compose, pilot config)',
        usage:
          'npm run cli -- project:init <name> [--preset=minimal|web|web-worker|admin-sample|pilot|full] [--out=<dir>] [--modules=a,b] [--with-sample-module] [--force]',
        execute: (args) => this.initProject(args),
      },
      {
        name: 'benchmark:runtime',
        domain: 'Project & Release V1',
        description:
          'Đo tốc độ khởi động (cold start / DI boot) và bộ nhớ (RSS / Heap) giữa dự án nhỏ và dự án nhiều module',
        usage:
          'npm run cli -- benchmark:runtime [--profiles=minimal,admin-sample,full] [--iterations=2] [--out=<path>] [--json]',
        execute: (args) => this.runBenchmark(args),
      },
      {
        name: 'pilot:feedback',
        domain: 'Project & Release V1',
        description:
          'Quản lý phản hồi người dùng từ dự án Pilot (liệt kê, ghi nhận --submit, hoặc đóng --resolve)',
        usage:
          'npm run cli -- pilot:feedback [--submit --project=<code> --title=<t> --severity=blocker|major|minor|enhancement --category=bug|rbac|integration|performance|ux|ops|docs --reporter=<r> [--module=<m>]] [--resolve=<ref> --status=RESOLVED --note=<n>] [--json]',
        execute: (args) => this.managePilotFeedback(args),
      },
      {
        name: 'release:check',
        domain: 'Project & Release V1',
        description:
          'Đánh giá cổng phát hành Unified Backend Core V1 Stable và lọc module đạt Stable vs bị loại',
        usage: 'npm run cli -- release:check [--strict] [--catalog=<path>] [--out=<path>] [--json]',
        execute: (args) => this.checkReleaseReadiness(args),
      },
    ];
  }

  public async listPresets(args: string[]): Promise<void> {
    const presets = this.projectScaffolder.listPresets();
    if (args.includes('--json')) {
      console.log(JSON.stringify(presets, null, 2));
      return;
    }

    console.log('\n--- CORE CLI PROJECT PRESETS ---');
    for (const p of presets) {
      const countLabel =
        p.name === 'full' ? 'ALL core modules' : `${p.modules.length} core modules`;
      console.log(`  [${p.name}] ${p.displayName} (${countLabel})`);
      console.log(`    ${p.description}`);
      console.log(
        `    Sample module (internal-requests): ${p.includeSampleModule ? 'YES' : 'NO'}\n`,
      );
    }
  }

  public async initProject(args: string[]): Promise<void> {
    const name = args.find((a) => !a.startsWith('--'));
    if (!name) {
      throw new Error(
        'Project name is required. Usage: npm run cli -- project:init <name> [--preset=minimal|web|web-worker|admin-sample|pilot|full] [--out=<dir>]',
      );
    }

    const preset = (readFlag(args, 'preset') as ProjectPresetName | undefined) ?? 'admin-sample';
    const outDir = readFlag(args, 'out');
    const modulesRaw = readFlag(args, 'modules');
    const extraModules = modulesRaw
      ? modulesRaw
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean)
      : undefined;
    const withSampleModule = args.includes('--with-sample-module') ? true : undefined;
    const force = args.includes('--force');
    const environment = readFlag(args, 'env');

    const result = await this.projectScaffolder.scaffoldProject({
      name,
      preset,
      outDir,
      extraModules,
      withSampleModule,
      environment,
      force,
    });

    if (args.includes('--json')) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    console.log(
      `\n✓ Project "${result.projectCode}" initialized successfully (preset=${result.preset})!`,
    );
    console.log(`  Directory: ${result.targetDirectory}`);
    console.log(`  Manifest:  ${result.manifestPath}`);
    console.log(`  Modules (${result.enabledModules.length}): ${result.enabledModules.join(', ')}`);
    if (result.unknownModules.length > 0) {
      console.log(`  [WARNING] Unknown modules ignored: ${result.unknownModules.join(', ')}`);
    }
    console.log('  Created files:');
    for (const f of result.createdFiles) {
      console.log(`    - ${f}`);
    }
    console.log('');
  }

  public async runBenchmark(args: string[]): Promise<void> {
    const profilesRaw = readFlag(args, 'profiles');
    const profiles = profilesRaw
      ? (profilesRaw
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean) as ProjectPresetName[])
      : undefined;
    const iterations = readFlag(args, 'iterations')
      ? Number(readFlag(args, 'iterations'))
      : undefined;
    const outPath = readFlag(args, 'out');

    const report = await this.benchmarkService.runBenchmark({ profiles, iterations });

    if (outPath) {
      const resolvedOut = path.isAbsolute(outPath) ? outPath : path.resolve(process.cwd(), outPath);
      await fs.mkdir(path.dirname(resolvedOut), { recursive: true });
      await fs.writeFile(resolvedOut, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    }

    if (args.includes('--json')) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }

    console.log('\n--- CORE RUNTIME STARTUP & MEMORY BENCHMARK ---');
    console.log(
      `Node: ${report.nodeVersion} | Platform: ${report.platform} | Runs/profile: ${report.iterationsPerProfile}\n`,
    );
    for (const p of report.profiles) {
      console.log(
        `  [${p.profile.padEnd(12)}] featureMods=${String(p.loadedFeatureModules).padEnd(3)} nestMods=${String(p.nestContainerModules).padEnd(4)} ctrls=${String(p.controllerCount).padEnd(4)} boot=${p.avgBootstrapMs}ms (cold=${p.avgColdStartMs}ms) rss=${p.avgRssMb}MB heap=${p.avgHeapUsedMb}MB`,
      );
    }
    if (report.comparison) {
      console.log(
        `\n  Comparison (${report.comparison.smallestProfile} vs ${report.comparison.largestProfile}):`,
      );
      console.log(
        `    Bootstrap delta: +${report.comparison.bootstrapDeltaMs}ms (${report.comparison.bootstrapSpeedupRatio}x)`,
      );
      console.log(
        `    Memory delta:    RSS +${report.comparison.rssDeltaMb}MB | Heap Used +${report.comparison.heapUsedDeltaMb}MB\n`,
      );
    }
  }

  public async managePilotFeedback(args: string[]): Promise<void> {
    if (!this.pilotFeedbackService) {
      throw new Error('PilotFeedbackService is not available.');
    }
    const asJson = args.includes('--json');

    if (args.includes('--submit')) {
      const projectCode = readFlag(args, 'project');
      const title = readFlag(args, 'title');
      const reporter = readFlag(args, 'reporter') ?? 'pilot-user';
      if (!projectCode || !title) {
        throw new Error(
          'Usage: npm run cli -- pilot:feedback --submit --project=<code> --title=<title> [--module=<m>] [--severity=minor] [--category=ux] [--reporter=<name>] [--description=<text>]',
        );
      }
      const created = await this.pilotFeedbackService.submitFeedback({
        projectCode,
        moduleName: readFlag(args, 'module') ?? null,
        severity: (readFlag(args, 'severity') as PilotFeedbackSeverity | undefined) ?? 'minor',
        category: (readFlag(args, 'category') as PilotFeedbackCategory | undefined) ?? 'ux',
        reporter,
        title,
        description: readFlag(args, 'description') ?? null,
      });
      console.log(JSON.stringify(created, null, 2));
      return;
    }

    const resolveRef = readFlag(args, 'resolve');
    if (resolveRef) {
      const status = (readFlag(args, 'status') as PilotFeedbackStatus | undefined) ?? 'RESOLVED';
      const updated = await this.pilotFeedbackService.updateStatus(resolveRef, {
        status,
        resolutionNote: readFlag(args, 'note') ?? null,
        resolvedBy: readFlag(args, 'actor') ?? 'cli-operator',
      });
      console.log(JSON.stringify(updated, null, 2));
      return;
    }

    const summary = await this.pilotFeedbackService.listFeedbacks({
      projectCode: readFlag(args, 'project'),
      moduleName: readFlag(args, 'module'),
      severity: readFlag(args, 'severity') as PilotFeedbackSeverity | undefined,
      status: readFlag(args, 'status') as PilotFeedbackStatus | undefined,
    });

    if (asJson) {
      console.log(JSON.stringify(summary, null, 2));
      return;
    }

    console.log('\n--- PILOT FEEDBACK SUMMARY ---');
    console.log(
      `Total: ${summary.total} | Open: ${summary.openCount} (Blockers: ${summary.openBlockerCount}, Major: ${summary.openMajorCount}) | Resolved: ${summary.resolvedCount}\n`,
    );
    for (const item of summary.items) {
      console.log(
        `  [${item.status.padEnd(11)}] ${item.feedbackCode} (${item.severity.toUpperCase()}/${item.category}) project=${item.projectCode} mod=${item.moduleName ?? '-'} — ${item.title}`,
      );
    }
    console.log('');
  }

  public async checkReleaseReadiness(args: string[]): Promise<void> {
    if (!this.releaseReadinessService) {
      throw new Error('ReleaseReadinessService is not available.');
    }

    const report = await this.releaseReadinessService.evaluateCoreV1Readiness({
      catalogPath: readFlag(args, 'catalog'),
      backendRoot: this.manifestService.getBackendRoot(),
    });

    const outPath = readFlag(args, 'out');
    if (outPath) {
      const resolvedOut = path.isAbsolute(outPath) ? outPath : path.resolve(process.cwd(), outPath);
      await fs.mkdir(path.dirname(resolvedOut), { recursive: true });
      await fs.writeFile(resolvedOut, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    }

    if (args.includes('--json')) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log('\n======================================================');
      console.log(
        `   UNIFIED BACKEND CORE V${report.targetCoreVersion} RELEASE READINESS (${report.releaseChannel.toUpperCase()})`,
      );
      console.log('======================================================\n');
      console.log(
        `Status: ${report.readyForStable ? 'READY FOR STABLE RELEASE' : 'BLOCKED'} | Gates: ${report.summary.gatesPassed}/${report.summary.gatesTotal}`,
      );
      console.log(
        `Core Modules: ${report.summary.totalCoreModules} total -> ${report.summary.stableIncludedCount} Stable | ${report.summary.optionalEnterpriseCount} Optional Enterprise | ${report.summary.excludedCount} Excluded`,
      );
      console.log(
        `Project Sample Modules: ${report.summary.sampleProjectModulesCount} | Open Pilot Blockers: ${report.summary.openPilotBlockers}\n`,
      );

      for (const gate of report.gates) {
        const icon = gate.passed ? '✓' : gate.blocking ? '✗' : '!';
        const tag = gate.blocking ? 'BLOCKING' : 'ADVISORY';
        console.log(`  [${icon}] (${tag}) ${gate.name}`);
        console.log(`      ${gate.detail}`);
      }

      if (report.excludedModules.length > 0) {
        console.log('\nExcluded from Stable:');
        for (const m of report.excludedModules) {
          console.log(`  - ${m.name}: ${m.exclusionReasons.join('; ')}`);
        }
      }
      console.log('');
    }

    if (args.includes('--strict') && !report.readyForStable) {
      throw new Error(
        `Core V1 Stable release check failed with ${report.blockingFailures.length} blocking issue(s).`,
      );
    }
  }
}
