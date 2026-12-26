import { Injectable } from '@nestjs/common';
import { InMemoryTtlCache, type CoreV1ModuleTrack } from '@packages/kernel/index.js';
import { ModuleOwnershipService } from './module-ownership.service.js';
import { PilotFeedbackService } from './pilot-feedback.service.js';
import { ProjectFleetService } from './project-fleet.service.js';
import { VersionCatalogService } from './version-catalog.service.js';

export interface ReleaseGateCheckItem {
  readonly id: string;
  readonly name: string;
  readonly blocking: boolean;
  readonly passed: boolean;
  readonly detail: string;
}

export interface CoreV1ModuleEvaluation {
  readonly name: string;
  readonly displayName: string;
  readonly type: 'core' | 'project';
  readonly version: string;
  readonly track: CoreV1ModuleTrack;
  readonly requiredForV1: boolean;
  readonly eligibleForStable: boolean;
  readonly ownerTeam: string;
  readonly ownerTier: string;
  readonly compatibleWithCoreV1: boolean;
  readonly openBlockerCount: number;
  readonly rationale: string | null;
  readonly exclusionReasons: readonly string[];
}

export interface CoreV1ReleaseReadinessReport {
  readonly generatedAt: string;
  readonly targetCoreVersion: string;
  readonly releaseChannel: 'stable' | 'rc' | 'lts';
  readonly freezeDate: string | null;
  readonly readyForStable: boolean;
  readonly blockingFailures: readonly string[];
  readonly summary: {
    readonly totalCoreModules: number;
    readonly stableIncludedCount: number;
    readonly optionalEnterpriseCount: number;
    readonly excludedCount: number;
    readonly sampleProjectModulesCount: number;
    readonly gatesPassed: number;
    readonly gatesTotal: number;
    readonly openPilotBlockers: number;
    readonly trackedProjects: number;
  };
  readonly gates: readonly ReleaseGateCheckItem[];
  readonly stableModules: readonly CoreV1ModuleEvaluation[];
  readonly optionalModules: readonly CoreV1ModuleEvaluation[];
  readonly excludedModules: readonly CoreV1ModuleEvaluation[];
  readonly projectModules: readonly CoreV1ModuleEvaluation[];
}

const READINESS_CACHE_TTL_MS = 60_000;

@Injectable()
export class ReleaseReadinessService {
  private readonly readinessCache = new InMemoryTtlCache<CoreV1ReleaseReadinessReport>({
    defaultTtlMs: READINESS_CACHE_TTL_MS,
    maxEntries: 8,
  });

  constructor(
    private readonly catalogService: VersionCatalogService,
    private readonly ownershipService: ModuleOwnershipService,
    private readonly fleetService: ProjectFleetService,
    private readonly pilotFeedbackService: PilotFeedbackService,
  ) {}

  /** Xóa cache kết quả đánh giá phát hành để lần sau tính lại từ đầu */
  public clearCache(): void {
    this.readinessCache.clear();
  }

  /**
   * Đánh giá toàn diện độ sẵn sàng phát hành Unified Backend Core V1 Stable:
   * - Kiểm tra ownership 100%, tài liệu cốt lõi, CODEOWNERS, ma trận tương thích, module mẫu và pilot blockers.
   * - Phân tách minh bạch module đạt `stable`, nhóm `optional-enterprise` và các module bị loại khỏi bản Stable.
   */
  public async evaluateCoreV1Readiness(
    options: {
      readonly catalogPath?: string | undefined;
      readonly backendRoot?: string | undefined;
    } = {},
  ): Promise<CoreV1ReleaseReadinessReport> {
    if (!options.catalogPath && !options.backendRoot) {
      const fleetVer = this.fleetService.getVersion?.() ?? 0;
      const feedbackVer = this.pilotFeedbackService.getVersion?.() ?? 0;
      const key = `default:${fleetVer}:${feedbackVer}`;
      return this.readinessCache.getOrLoad(key, () => this.computeCoreV1Readiness(options));
    }
    return this.computeCoreV1Readiness(options);
  }

  /** Chấm điểm Core V1 đã đủ điều kiện phát hành chưa: xếp loại từng module và kiểm tra các tiêu chí bắt buộc */
  private async computeCoreV1Readiness(
    options: {
      readonly catalogPath?: string | undefined;
      readonly backendRoot?: string | undefined;
    } = {},
  ): Promise<CoreV1ReleaseReadinessReport> {
    const catalog = this.catalogService.loadCatalog(options.catalogPath, options.backendRoot);
    const matrix = this.catalogService.getCompatibilityMatrix(options);
    const ownership = this.ownershipService.auditOwnership(options.backendRoot);
    const discovered = this.catalogService.discoverModules(options.backendRoot);
    const [fleet, feedback] = await Promise.all([
      this.fleetService.listProjects(options),
      this.pilotFeedbackService.listFeedbacks(),
    ]);

    const scopePolicy = catalog.v1ReleaseScope;
    const targetCoreVersion = scopePolicy?.targetVersion ?? '1.0.0';
    const releaseChannel = scopePolicy?.releaseChannel ?? 'stable';

    const matrixByModule = new Map(matrix.modules.map((m) => [m.name, m]));
    const ownershipByModule = new Map(ownership.modules.map((m) => [m.name, m]));

    const openBlockersByModule = new Map<string, number>();
    for (const item of feedback.items) {
      if (
        (item.status === 'OPEN' || item.status === 'IN_PROGRESS') &&
        item.severity === 'blocker' &&
        item.moduleName
      ) {
        const key = item.moduleName.trim().toLowerCase();
        openBlockersByModule.set(key, (openBlockersByModule.get(key) ?? 0) + 1);
      }
    }

    const stableModules: CoreV1ModuleEvaluation[] = [];
    const optionalModules: CoreV1ModuleEvaluation[] = [];
    const excludedModules: CoreV1ModuleEvaluation[] = [];
    const projectModules: CoreV1ModuleEvaluation[] = [];

    for (const mod of discovered) {
      const policy = scopePolicy?.modules[mod.name];
      const own = ownershipByModule.get(mod.name);
      const compat = matrixByModule.get(mod.name);
      const ownerTeam = own?.ownership.team ?? 'unassigned';
      const ownerTier = own?.ownership.tier ?? 'standard';
      const compatibleWithCoreV1 = compat ? compat.compatibilityStatus === 'COMPATIBLE' : true;
      const openBlockerCount = openBlockersByModule.get(mod.name.toLowerCase()) ?? 0;

      const track: CoreV1ModuleTrack =
        mod.type === 'project'
          ? 'excluded'
          : (policy?.track ?? (ownerTier === 'experimental' ? 'excluded' : 'stable'));

      const exclusionReasons: string[] = [];
      if (mod.type === 'project') {
        exclusionReasons.push(
          'Module nghiệp vụ đặc thù của dự án (project-modules/*), không thuộc Core Stable.',
        );
      } else {
        if (policy?.track === 'excluded') {
          exclusionReasons.push(
            policy.rationale ?? 'Bị loại khỏi phạm vi Core V1 Stable theo chính sách phát hành.',
          );
        }
        if (ownerTier === 'experimental') {
          exclusionReasons.push('Module đang ở tier experimental, chưa đạt tiêu chuẩn Stable.');
        }
        if (ownerTeam === 'unassigned') {
          exclusionReasons.push('Chưa được chỉ định team chịu trách nhiệm (ownership).');
        }
        if (!compatibleWithCoreV1) {
          exclusionReasons.push(
            'Không tương thích với phiên bản Core V1 trong Compatibility Matrix.',
          );
        }
        if (openBlockerCount > 0) {
          exclusionReasons.push(`Còn ${openBlockerCount} phản hồi Pilot mức blocker chưa xử lý.`);
        }
      }

      const evaluation: CoreV1ModuleEvaluation = {
        name: mod.name,
        displayName: mod.displayName,
        type: mod.type,
        version: mod.version,
        track,
        requiredForV1: Boolean(policy?.requiredForV1),
        eligibleForStable:
          mod.type === 'core' && track === 'stable' && exclusionReasons.length === 0,
        ownerTeam,
        ownerTier,
        compatibleWithCoreV1,
        openBlockerCount,
        rationale: policy?.rationale ?? null,
        exclusionReasons,
      };

      if (mod.type === 'project') {
        projectModules.push(evaluation);
      } else if (exclusionReasons.length > 0 || track === 'excluded') {
        excludedModules.push(evaluation);
      } else if (track === 'optional-enterprise') {
        optionalModules.push(evaluation);
      } else {
        stableModules.push(evaluation);
      }
    }

    const missingRequiredStable = Object.entries(scopePolicy?.modules ?? {})
      .filter(([, p]) => p.requiredForV1)
      .map(([name]) => name)
      .filter((name) => !stableModules.some((m) => m.name === name));

    const gates: ReleaseGateCheckItem[] = [
      {
        id: 'ownership_coverage',
        name: '100% Ownership Coverage (Apps, Packages, Modules)',
        blocking: true,
        passed: ownership.unassignedItems.length === 0 && ownership.unknownTeamRefs.length === 0,
        detail:
          ownership.unassignedItems.length === 0 && ownership.unknownTeamRefs.length === 0
            ? `Đạt 100% ownership (${ownership.apps.length} apps, ${ownership.packages.length} packages, ${ownership.modules.length} modules).`
            : `Thiếu/sai ownership: ${[...ownership.unassignedItems, ...ownership.unknownTeamRefs].join(', ')}`,
      },
      {
        id: 'required_docs_present',
        name: 'Core Technical & Governance Docs Present',
        blocking: true,
        passed: ownership.missingDocs.length === 0,
        detail:
          ownership.missingDocs.length === 0
            ? 'Đầy đủ toàn bộ tài liệu kiến trúc, API, DB, monitoring, runbook và governance.'
            : `Thiếu tài liệu: ${ownership.missingDocs.join(', ')}`,
      },
      {
        id: 'version_compatibility',
        name: 'Core V1 ↔ Modules Compatibility Matrix',
        blocking: true,
        passed: matrix.incompatibleCount === 0,
        detail:
          matrix.incompatibleCount === 0
            ? `Tương thích 100% (${matrix.compatibleCount}/${matrix.modules.length} module).`
            : `Có ${matrix.incompatibleCount} module không tương thích với Core ${matrix.coreVersion}.`,
      },
      {
        id: 'required_v1_modules',
        name: 'Mandatory Core V1 Stable Modules Qualified',
        blocking: true,
        passed: missingRequiredStable.length === 0,
        detail:
          missingRequiredStable.length === 0
            ? `Đủ toàn bộ module bắt buộc cho Core V1 Stable (${stableModules.length} stable, ${optionalModules.length} optional).`
            : `Module bắt buộc chưa đạt chuẩn Stable: ${missingRequiredStable.join(', ')}`,
      },
      {
        id: 'sample_module_present',
        name: 'Reference Sample Domain Module Present',
        blocking: true,
        passed: projectModules.some((m) => m.name === 'internal-requests'),
        detail: projectModules.some((m) => m.name === 'internal-requests')
          ? 'Đã có module nghiệp vụ mẫu internal-requests trong project-modules/ kiểm chứng toàn tuyến.'
          : 'Chưa có module nghiệp vụ mẫu internal-requests trong project-modules/.',
      },
      {
        id: 'pilot_no_open_blockers',
        name: 'Zero Open Pilot Blocker Feedbacks',
        blocking: true,
        passed: feedback.openBlockerCount === 0,
        detail:
          feedback.openBlockerCount === 0
            ? `Không có blocker mở (Tổng phản hồi Pilot: ${feedback.total}, đã xử lý: ${feedback.resolvedCount}).`
            : `Còn ${feedback.openBlockerCount} phản hồi Pilot mức blocker chưa đóng.`,
      },
      {
        id: 'codeowners_synced',
        name: 'CODEOWNERS Synchronized',
        blocking: false,
        passed: ownership.codeownersInSync,
        detail: ownership.codeownersInSync
          ? '.github/CODEOWNERS đã đồng bộ với module-ownership.json.'
          : '.github/CODEOWNERS chưa đồng bộ — chạy governance:check --sync-codeowners.',
      },
    ];

    const blockingFailures = gates
      .filter((g) => g.blocking && !g.passed)
      .map((g) => `[${g.id}] ${g.detail}`);

    return {
      generatedAt: new Date().toISOString(),
      targetCoreVersion,
      releaseChannel,
      freezeDate: scopePolicy?.freezeDate ?? null,
      readyForStable: blockingFailures.length === 0,
      blockingFailures,
      summary: {
        totalCoreModules: stableModules.length + optionalModules.length + excludedModules.length,
        stableIncludedCount: stableModules.length,
        optionalEnterpriseCount: optionalModules.length,
        excludedCount: excludedModules.length,
        sampleProjectModulesCount: projectModules.length,
        gatesPassed: gates.filter((g) => g.passed).length,
        gatesTotal: gates.length,
        openPilotBlockers: feedback.openBlockerCount,
        trackedProjects: fleet.totalProjects,
      },
      gates,
      stableModules,
      optionalModules,
      excludedModules,
      projectModules,
    };
  }
}
