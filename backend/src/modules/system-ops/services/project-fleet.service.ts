import { Injectable } from '@nestjs/common';
import {
  BadRequestAppException,
  compareSemver,
  diffSemverBump,
  isValidSemver,
  parseSemver,
  safeJsonParse,
  safeJsonParseObject,
  satisfiesSemverRange,
  type CoreReleaseCatalog,
  type ProjectFleetOutdatedLevel,
  type ProjectUpgradePriority,
  type SecurityAdvisoryEntry,
} from '@packages/kernel/index.js';
import type { CoreProjectVersionEntity } from '../entities/core-project-version.entity.js';
import { CoreProjectVersionRepository } from '../repositories/core-project-version.repository.js';
import { VersionCatalogService } from './version-catalog.service.js';

export interface ReportProjectVersionInput {
  readonly projectCode: string;
  readonly projectName: string;
  readonly environment?: string | undefined;
  readonly repositoryUrl?: string | null | undefined;
  readonly ownerTeam?: string | null | undefined;
  readonly coreVersion: string;
  readonly moduleVersions?: Readonly<Record<string, string>> | undefined;
  readonly notes?: string | null | undefined;
  readonly catalogPath?: string | undefined;
  readonly backendRoot?: string | undefined;
}

export interface ProjectFleetItemDto {
  readonly projectCode: string;
  readonly projectName: string;
  readonly environment: string;
  readonly repositoryUrl: string | null;
  readonly ownerTeam: string | null;
  readonly coreVersion: string;
  readonly latestCoreVersion: string;
  readonly moduleVersions: Readonly<Record<string, string>>;
  readonly outdatedLevel: ProjectFleetOutdatedLevel;
  readonly vulnerableCount: number;
  readonly upgradePriority: ProjectUpgradePriority;
  readonly advisories: readonly SecurityAdvisoryEntry[];
  readonly notes: string | null;
  readonly lastReportedAt: string;
  readonly isSelf: boolean;
}

export interface ProjectFleetSummaryDto {
  readonly totalProjects: number;
  readonly criticalCount: number;
  readonly highCount: number;
  readonly mediumCount: number;
  readonly lowCount: number;
  readonly vulnerableProjects: number;
  readonly projects: readonly ProjectFleetItemDto[];
}

const PRIORITY_RANK: Record<ProjectUpgradePriority, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

const ADVISORY_WEIGHT: Record<SecurityAdvisoryEntry['severity'], number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

@Injectable()
export class ProjectFleetService {
  private mutationVersion = 0;

  constructor(
    private readonly catalogService: VersionCatalogService,
    private readonly projectRepo: CoreProjectVersionRepository,
  ) {}

  /** Trả về số lần có dự án báo cáo phiên bản, để nơi khác biết cache của mình đã cũ */
  public getVersion(): number {
    return this.mutationVersion;
  }

  /** Đánh giá dự án chậm phiên bản ở mức nào, dính lỗ hổng nào và cần nâng cấp gấp đến đâu */
  public evaluateProjectRisk(
    input: {
      coreVersion: string;
      moduleVersions: Readonly<Record<string, string>>;
    },
    catalog: CoreReleaseCatalog,
  ): {
    outdatedLevel: ProjectFleetOutdatedLevel;
    advisories: SecurityAdvisoryEntry[];
    vulnerableCount: number;
    upgradePriority: ProjectUpgradePriority;
  } {
    const coreRelease = catalog.coreReleases.find((r) => r.version === input.coreVersion);
    const isEol = Boolean(coreRelease?.eolAt && Date.parse(coreRelease.eolAt) < Date.now());

    let outdatedLevel: ProjectFleetOutdatedLevel = 'UP_TO_DATE';
    if (isEol) {
      outdatedLevel = 'EOL';
    } else if (compareSemver(catalog.latestCoreVersion, input.coreVersion) > 0) {
      const bump = diffSemverBump(input.coreVersion, catalog.latestCoreVersion);
      if (bump === 'major') outdatedLevel = 'MAJOR_BEHIND';
      else if (bump === 'minor') outdatedLevel = 'MINOR_BEHIND';
      else if (bump === 'patch' || bump === 'prerelease') outdatedLevel = 'PATCH_BEHIND';
    } else {
      const curParsed = parseSemver(input.coreVersion);
      const latestParsed = parseSemver(catalog.latestCoreVersion);
      if (curParsed && latestParsed && curParsed.major < latestParsed.major) {
        outdatedLevel = 'MAJOR_BEHIND';
      }
    }

    const advisories: SecurityAdvisoryEntry[] = [];
    for (const adv of catalog.securityAdvisories) {
      if (adv.targetType === 'CORE' && adv.targetName === 'core') {
        if (satisfiesSemverRange(input.coreVersion, adv.affectedRange)) {
          advisories.push(adv);
        }
      } else if (adv.targetType === 'MODULE') {
        const modVer = input.moduleVersions[adv.targetName];
        if (modVer && satisfiesSemverRange(modVer, adv.affectedRange)) {
          advisories.push(adv);
        }
      }
    }

    advisories.sort((a, b) => ADVISORY_WEIGHT[b.severity] - ADVISORY_WEIGHT[a.severity]);

    const maxAdv = advisories[0]?.severity;
    let upgradePriority: ProjectUpgradePriority = 'LOW';
    if (isEol || maxAdv === 'CRITICAL' || maxAdv === 'HIGH') {
      upgradePriority = 'CRITICAL';
    } else if (outdatedLevel === 'MAJOR_BEHIND' || maxAdv === 'MEDIUM') {
      upgradePriority = 'HIGH';
    } else if (outdatedLevel === 'MINOR_BEHIND' || maxAdv === 'LOW') {
      upgradePriority = 'MEDIUM';
    }

    return {
      outdatedLevel,
      advisories,
      vulnerableCount: advisories.length,
      upgradePriority,
    };
  }

  /** Nhận báo cáo phiên bản từ một dự án, đánh giá rủi ro rồi lưu; số phiên bản sai định dạng thì báo lỗi */
  public async reportProject(input: ReportProjectVersionInput): Promise<ProjectFleetItemDto> {
    if (!isValidSemver(input.coreVersion)) {
      throw new BadRequestAppException('ops.versioning.invalidSemver', undefined, {
        version: input.coreVersion,
      });
    }

    const moduleVersions = input.moduleVersions ?? {};
    for (const [mod, ver] of Object.entries(moduleVersions)) {
      if (!isValidSemver(ver)) {
        throw new BadRequestAppException('ops.versioning.invalidSemver', undefined, {
          version: `${mod}@${ver}`,
        });
      }
    }

    const catalog = this.catalogService.loadCatalog(input.catalogPath, input.backendRoot);
    const evaluated = this.evaluateProjectRisk(
      { coreVersion: input.coreVersion, moduleVersions },
      catalog,
    );
    const now = new Date();

    const existing = await this.projectRepo.findByProjectCodeSafe(input.projectCode);
    const saved = await this.projectRepo.saveSafe({
      ...(existing ? { id: existing.id } : {}),
      projectCode: input.projectCode.trim(),
      projectName: input.projectName.trim(),
      environment: input.environment?.trim() || 'production',
      repositoryUrl: input.repositoryUrl ?? null,
      ownerTeam: input.ownerTeam ?? null,
      coreVersion: input.coreVersion.trim(),
      moduleVersionsJson: JSON.stringify(moduleVersions),
      outdatedLevel: evaluated.outdatedLevel,
      vulnerableCount: evaluated.vulnerableCount,
      upgradePriority: evaluated.upgradePriority,
      advisoriesJson: JSON.stringify(evaluated.advisories),
      notes: input.notes ?? null,
      lastReportedAt: now,
    });

    this.mutationVersion += 1;

    if (saved) {
      return this.toDto(saved, catalog.latestCoreVersion, false);
    }

    return {
      projectCode: input.projectCode.trim(),
      projectName: input.projectName.trim(),
      environment: input.environment?.trim() || 'production',
      repositoryUrl: input.repositoryUrl ?? null,
      ownerTeam: input.ownerTeam ?? null,
      coreVersion: input.coreVersion.trim(),
      latestCoreVersion: catalog.latestCoreVersion,
      moduleVersions,
      outdatedLevel: evaluated.outdatedLevel,
      vulnerableCount: evaluated.vulnerableCount,
      upgradePriority: evaluated.upgradePriority,
      advisories: evaluated.advisories,
      notes: input.notes ?? null,
      lastReportedAt: now.toISOString(),
      isSelf: false,
    };
  }

  /** Lấy các dự án dùng Core theo bộ lọc, gấp nhất trước, có xét cả chính dự án này, kèm số đếm theo mức ưu tiên */
  public async listProjects(
    options: {
      priority?: ProjectUpgradePriority | undefined;
      environment?: string | undefined;
      catalogPath?: string | undefined;
      backendRoot?: string | undefined;
    } = {},
  ): Promise<ProjectFleetSummaryDto> {
    const catalog = this.catalogService.loadCatalog(options.catalogPath, options.backendRoot);
    const { manifest } = this.catalogService.readProjectState(options.backendRoot);
    const discoveredModules = this.catalogService.discoverModules(options.backendRoot);

    const selfCode = manifest.name?.trim() || 'core-backend';
    const selfCoreVersion = manifest.coreVersion?.trim() || '1.0.0';
    const selfModuleVersions: Record<string, string> = {};
    for (const m of discoveredModules) {
      if (m.enabled) selfModuleVersions[m.name] = m.version;
    }

    const dbRows = await this.projectRepo.listAllSafe();
    const items: ProjectFleetItemDto[] = dbRows.map((row) =>
      this.toDto(row, catalog.latestCoreVersion, row.projectCode === selfCode),
    );

    if (!items.some((p) => p.projectCode === selfCode)) {
      const selfEval = this.evaluateProjectRisk(
        { coreVersion: selfCoreVersion, moduleVersions: selfModuleVersions },
        catalog,
      );
      items.push({
        projectCode: selfCode,
        projectName: manifest.description?.trim() || selfCode,
        environment: manifest.environment?.trim() || 'development',
        repositoryUrl: null,
        ownerTeam: 'Core Platform Team',
        coreVersion: selfCoreVersion,
        latestCoreVersion: catalog.latestCoreVersion,
        moduleVersions: selfModuleVersions,
        outdatedLevel: selfEval.outdatedLevel,
        vulnerableCount: selfEval.vulnerableCount,
        upgradePriority: selfEval.upgradePriority,
        advisories: selfEval.advisories,
        notes: null,
        lastReportedAt: new Date().toISOString(),
        isSelf: true,
      });
    }

    const filtered = items
      .filter((p) => (!options.priority ? true : p.upgradePriority === options.priority))
      .filter((p) => (!options.environment ? true : p.environment === options.environment))
      .sort(
        (a, b) =>
          PRIORITY_RANK[b.upgradePriority] - PRIORITY_RANK[a.upgradePriority] ||
          b.vulnerableCount - a.vulnerableCount ||
          a.projectCode.localeCompare(b.projectCode),
      );

    return {
      totalProjects: filtered.length,
      criticalCount: filtered.filter((p) => p.upgradePriority === 'CRITICAL').length,
      highCount: filtered.filter((p) => p.upgradePriority === 'HIGH').length,
      mediumCount: filtered.filter((p) => p.upgradePriority === 'MEDIUM').length,
      lowCount: filtered.filter((p) => p.upgradePriority === 'LOW').length,
      vulnerableProjects: filtered.filter((p) => p.vulnerableCount > 0).length,
      projects: filtered,
    };
  }

  /** Đổi dòng phiên bản dự án trong database sang dạng trả về cho API, kèm danh sách lỗ hổng bảo mật */
  private toDto(
    row: CoreProjectVersionEntity,
    latestCoreVersion: string,
    isSelf: boolean,
  ): ProjectFleetItemDto {
    const moduleVersions = row.moduleVersionsJson
      ? safeJsonParseObject<Record<string, string>>(row.moduleVersionsJson, {})
      : {};
    const advisories = row.advisoriesJson
      ? (safeJsonParse<SecurityAdvisoryEntry[]>(row.advisoriesJson, []) ?? [])
      : [];

    return {
      projectCode: row.projectCode,
      projectName: row.projectName,
      environment: row.environment,
      repositoryUrl: row.repositoryUrl,
      ownerTeam: row.ownerTeam,
      coreVersion: row.coreVersion,
      latestCoreVersion,
      moduleVersions,
      outdatedLevel: row.outdatedLevel,
      vulnerableCount: row.vulnerableCount,
      upgradePriority: row.upgradePriority,
      advisories,
      notes: row.notes,
      lastReportedAt:
        row.lastReportedAt instanceof Date
          ? row.lastReportedAt.toISOString()
          : String(row.lastReportedAt),
      isSelf,
    };
  }
}
