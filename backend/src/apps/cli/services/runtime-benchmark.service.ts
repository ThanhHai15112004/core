import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { Injectable } from '@nestjs/common';
import { ManifestService } from './manifest.service.js';
import {
  PROJECT_PRESETS,
  type ProjectPresetName,
} from './project-scaffolder.service.js';

const execFileAsync = promisify(execFile);

export interface BenchmarkRunSample {
  readonly profile: string;
  readonly requestedFeatureModules: number;
  readonly loadedFeatureModules: number;
  readonly nestContainerModules: number;
  readonly controllerCount: number;
  readonly providerCount: number;
  readonly importMs: number;
  readonly bootstrapMs: number;
  readonly totalColdStartMs: number;
  readonly rssMb: number;
  readonly heapUsedMb: number;
  readonly heapTotalMb: number;
  readonly externalMb: number;
}

export interface BenchmarkProfileSummary {
  readonly profile: string;
  readonly iterations: number;
  readonly loadedFeatureModules: number;
  readonly nestContainerModules: number;
  readonly controllerCount: number;
  readonly providerCount: number;
  readonly avgBootstrapMs: number;
  readonly minBootstrapMs: number;
  readonly maxBootstrapMs: number;
  readonly avgColdStartMs: number;
  readonly avgRssMb: number;
  readonly avgHeapUsedMb: number;
  readonly avgHeapTotalMb: number;
  readonly samples: readonly BenchmarkRunSample[];
}

export interface RuntimeBenchmarkReport {
  readonly generatedAt: string;
  readonly nodeVersion: string;
  readonly platform: string;
  readonly iterationsPerProfile: number;
  readonly profiles: readonly BenchmarkProfileSummary[];
  readonly comparison: {
    readonly smallestProfile: string;
    readonly largestProfile: string;
    readonly bootstrapSpeedupRatio: number;
    readonly bootstrapDeltaMs: number;
    readonly rssDeltaMb: number;
    readonly heapUsedDeltaMb: number;
  } | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function avg(nums: readonly number[]): number {
  if (nums.length === 0) return 0;
  return round2(nums.reduce((sum, v) => sum + v, 0) / nums.length);
}

@Injectable()
export class RuntimeBenchmarkService {
  constructor(private readonly manifestService: ManifestService) {}

  public async runBenchmark(
    options: {
      readonly profiles?: readonly ProjectPresetName[] | undefined;
      readonly iterations?: number | undefined;
    } = {},
  ): Promise<RuntimeBenchmarkReport> {
    const backendRoot = this.manifestService.getBackendRoot();
    const probeScript = path.join(backendRoot, 'scripts', 'benchmark-boot-probe.mjs');
    const distApiModule = path.join(backendRoot, 'dist', 'apps', 'api', 'api.module.js');

    if (!existsSync(probeScript)) {
      throw new Error(`Benchmark probe script not found at ${probeScript}`);
    }
    if (!existsSync(distApiModule)) {
      throw new Error(
        `Compiled dist/ output not found at ${distApiModule}. Run "npm --prefix backend run build" first.`,
      );
    }

    const profiles: ProjectPresetName[] =
      options.profiles && options.profiles.length > 0
        ? [...options.profiles]
        : ['minimal', 'admin-sample', 'full'];
    const iterations = Math.min(10, Math.max(1, options.iterations ?? 2));

    const discovered = await this.manifestService.discoverAllModules();
    const allModuleNames = discovered.map((m) => m.name);

    const summaries: BenchmarkProfileSummary[] = [];

    for (const profile of profiles) {
      const preset = PROJECT_PRESETS[profile];
      if (!preset) continue;

      const requested =
        profile === 'full'
          ? allModuleNames
          : [
              ...preset.modules,
              ...(preset.includeSampleModule && allModuleNames.includes('internal-requests')
                ? ['internal-requests']
                : []),
            ];

      const { resolved } = await this.manifestService.resolveDependencyClosure(requested);
      const samples: BenchmarkRunSample[] = [];

      for (let i = 0; i < iterations; i++) {
        const sample = await this.runSingleProbe(backendRoot, probeScript, profile, resolved);
        samples.push(sample);
      }

      const first = samples[0]!;
      summaries.push({
        profile,
        iterations,
        loadedFeatureModules: first.loadedFeatureModules,
        nestContainerModules: first.nestContainerModules,
        controllerCount: first.controllerCount,
        providerCount: first.providerCount,
        avgBootstrapMs: avg(samples.map((s) => s.bootstrapMs)),
        minBootstrapMs: round2(Math.min(...samples.map((s) => s.bootstrapMs))),
        maxBootstrapMs: round2(Math.max(...samples.map((s) => s.bootstrapMs))),
        avgColdStartMs: avg(samples.map((s) => s.totalColdStartMs)),
        avgRssMb: avg(samples.map((s) => s.rssMb)),
        avgHeapUsedMb: avg(samples.map((s) => s.heapUsedMb)),
        avgHeapTotalMb: avg(samples.map((s) => s.heapTotalMb)),
        samples,
      });
    }

    let comparison: RuntimeBenchmarkReport['comparison'] = null;
    if (summaries.length >= 2) {
      const sortedBySize = [...summaries].sort(
        (a, b) => a.nestContainerModules - b.nestContainerModules,
      );
      const smallest = sortedBySize[0]!;
      const largest = sortedBySize[sortedBySize.length - 1]!;
      comparison = {
        smallestProfile: smallest.profile,
        largestProfile: largest.profile,
        bootstrapSpeedupRatio:
          smallest.avgBootstrapMs > 0
            ? round2(largest.avgBootstrapMs / smallest.avgBootstrapMs)
            : 1,
        bootstrapDeltaMs: round2(largest.avgBootstrapMs - smallest.avgBootstrapMs),
        rssDeltaMb: round2(largest.avgRssMb - smallest.avgRssMb),
        heapUsedDeltaMb: round2(largest.avgHeapUsedMb - smallest.avgHeapUsedMb),
      };
    }

    return {
      generatedAt: new Date().toISOString(),
      nodeVersion: process.version,
      platform: `${process.platform}-${process.arch}`,
      iterationsPerProfile: iterations,
      profiles: summaries,
      comparison,
    };
  }

  private async runSingleProbe(
    backendRoot: string,
    probeScript: string,
    profile: string,
    moduleNames: readonly string[],
  ): Promise<BenchmarkRunSample> {
    const { stdout, stderr } = await execFileAsync(process.execPath, [probeScript], {
      cwd: backendRoot,
      env: {
        ...process.env,
        BENCHMARK_PROFILE: profile,
        BENCHMARK_MODULES: moduleNames.join(','),
      },
      timeout: 60_000,
      maxBuffer: 4 * 1024 * 1024,
    });

    const marker = '__BENCHMARK_JSON__';
    const line = stdout
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.startsWith(marker));

    if (!line) {
      throw new Error(
        `Benchmark probe failed for profile "${profile}". stderr: ${stderr.slice(0, 500)}`,
      );
    }

    return JSON.parse(line.slice(marker.length)) as BenchmarkRunSample;
  }
}
