import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { MigrationPreflightService } from '@packages/database/index.js';
import {
  BadRequestAppException,
  ConflictAppException,
  NotFoundAppException,
  compareSemver,
  diffSemverBump,
  isValidSemver,
  safeJsonParse,
  safeJsonParseObject,
  satisfiesSemverRange,
  type CoreReleaseCatalog,
  type RollbackGuideStep,
  type SecurityAdvisoryEntry,
  type SemverBumpType,
  type UpgradePreviewReport,
  type UpgradeRollbackGuide,
  type UpgradeRollbackStrategy,
} from '@packages/kernel/index.js';
import { AuditLogService } from '@packages/security/index.js';
import type { UpgradeHistoryMode } from '../entities/core-upgrade-history.entity.js';
import { CoreUpgradeHistoryRepository } from '../repositories/core-upgrade-history.repository.js';
import { VersionCatalogService } from './version-catalog.service.js';

export interface UpgradeCheckItem {
  readonly targetType: 'CORE' | 'MODULE';
  readonly targetName: string;
  readonly displayName: string;
  readonly currentVersion: string;
  readonly latestVersion: string;
  readonly compatibleTargetVersion: string | null;
  readonly bumpType: SemverBumpType;
  readonly hasBreakingChanges: boolean;
  readonly hasMigrations: boolean;
  readonly securityAdvisories: readonly SecurityAdvisoryEntry[];
  readonly changelog: string | null;
}

export interface UpdatesCheckReport {
  readonly checkedAt: string;
  readonly coreVersion: string;
  readonly latestCoreVersion: string;
  readonly coreUpdate: UpgradeCheckItem | null;
  readonly moduleUpdates: readonly UpgradeCheckItem[];
  readonly upgradableCount: number;
  readonly securityUpdateCount: number;
}

export interface UpgradeHistoryDto {
  readonly id: number;
  readonly upgradeCode: string;
  readonly targetType: 'CORE' | 'MODULE';
  readonly targetName: string;
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly mode: UpgradeHistoryMode;
  readonly compatibilityStatus: string;
  readonly hasBreakingChanges: boolean;
  readonly hasMigrations: boolean;
  readonly executedBy: string;
  readonly executedAt: string;
  readonly errorMessage: string | null;
  readonly rollbackGuide: UpgradeRollbackGuide | null;
}

export interface ApplyUpgradeInput {
  readonly targetType: 'CORE' | 'MODULE';
  readonly targetName: string;
  readonly toVersion?: string | undefined;
  readonly allowBreaking?: boolean | undefined;
  readonly executedBy?: string | undefined;
  readonly catalogPath?: string | undefined;
  readonly backendRoot?: string | undefined;
  readonly persistHistory?: boolean | undefined;
}

export interface ApplyUpgradeResult {
  readonly upgradeCode: string;
  readonly targetType: 'CORE' | 'MODULE';
  readonly targetName: string;
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly updatedFiles: readonly string[];
  readonly preview: UpgradePreviewReport;
  readonly rollbackGuide: UpgradeRollbackGuide;
}

const UPDATES_CACHE_TTL_MS = 60_000;

@Injectable()
export class UpgradeOrchestratorService {
  private readonly logger = new Logger(UpgradeOrchestratorService.name);
  private cachedUpdates: { value: UpdatesCheckReport; expiresAt: number } | null = null;

  constructor(
    private readonly catalogService: VersionCatalogService,
    private readonly historyRepo: CoreUpgradeHistoryRepository,
    @Optional() private readonly preflightService?: MigrationPreflightService,
    @Optional() private readonly auditLog?: AuditLogService,
  ) {}

  /** Xóa cache kết quả kiểm tra bản mới và danh mục phiên bản */
  public clearCache(): void {
    this.cachedUpdates = null;
    this.catalogService.clearCache?.();
  }

  /** Kiểm tra Core và các module có bản mới không, bản nào vá lỗ hổng bảo mật; có cache */
  public async checkUpdates(
    options: { catalogPath?: string | undefined; backendRoot?: string | undefined } = {},
  ): Promise<UpdatesCheckReport> {
    const useCache = !options.catalogPath && !options.backendRoot;
    const now = Date.now();
    if (useCache && this.cachedUpdates && this.cachedUpdates.expiresAt > now) {
      return this.cachedUpdates.value;
    }
    const { manifest } = this.catalogService.readProjectState(options.backendRoot);
    const coreVersion = manifest.coreVersion?.trim() || '1.0.0';
    const catalog = this.catalogService.loadCatalog(options.catalogPath, options.backendRoot);
    const modules = this.catalogService.discoverModules(options.backendRoot);

    let coreUpdate: UpgradeCheckItem | null = null;
    if (compareSemver(catalog.latestCoreVersion, coreVersion) > 0) {
      const rel = catalog.coreReleases.find((r) => r.version === catalog.latestCoreVersion);
      const advisories = this.matchAdvisories('CORE', 'core', coreVersion, catalog);
      coreUpdate = {
        targetType: 'CORE',
        targetName: 'core',
        displayName: 'Core Framework Chassis',
        currentVersion: coreVersion,
        latestVersion: catalog.latestCoreVersion,
        compatibleTargetVersion: catalog.latestCoreVersion,
        bumpType: diffSemverBump(coreVersion, catalog.latestCoreVersion),
        hasBreakingChanges: Boolean(rel?.breakingChanges && rel.breakingChanges.length > 0),
        hasMigrations: Boolean(rel?.migrations && rel.migrations.length > 0),
        securityAdvisories: advisories,
        changelog: rel?.changelog ?? null,
      };
    }

    const moduleUpdates: UpgradeCheckItem[] = [];
    for (const mod of modules) {
      const pkg = catalog.modules[mod.name];
      if (!pkg) continue;
      if (compareSemver(pkg.latestVersion, mod.version) <= 0) continue;

      const compatibleRel = [...pkg.releases]
        .filter(
          (r) =>
            compareSemver(r.version, mod.version) > 0 &&
            satisfiesSemverRange(coreVersion, r.compatibleCoreVersion),
        )
        .sort((a, b) => compareSemver(b.version, a.version))[0];

      const targetRel = compatibleRel ?? pkg.releases.find((r) => r.version === pkg.latestVersion);
      const advisories = this.matchAdvisories('MODULE', mod.name, mod.version, catalog);

      moduleUpdates.push({
        targetType: 'MODULE',
        targetName: mod.name,
        displayName: mod.displayName,
        currentVersion: mod.version,
        latestVersion: pkg.latestVersion,
        compatibleTargetVersion: compatibleRel?.version ?? null,
        bumpType: diffSemverBump(mod.version, pkg.latestVersion),
        hasBreakingChanges: Boolean(
          targetRel?.breakingChanges && targetRel.breakingChanges.length > 0,
        ),
        hasMigrations: Boolean(targetRel?.migrations && targetRel.migrations.length > 0),
        securityAdvisories: advisories,
        changelog: targetRel?.changelog ?? null,
      });
    }

    moduleUpdates.sort(
      (a, b) =>
        b.securityAdvisories.length - a.securityAdvisories.length ||
        a.targetName.localeCompare(b.targetName),
    );

    const securityUpdateCount =
      (coreUpdate?.securityAdvisories.length ? 1 : 0) +
      moduleUpdates.filter((m) => m.securityAdvisories.length > 0).length;

    const report: UpdatesCheckReport = {
      checkedAt: new Date().toISOString(),
      coreVersion,
      latestCoreVersion: catalog.latestCoreVersion,
      coreUpdate,
      moduleUpdates,
      upgradableCount: (coreUpdate ? 1 : 0) + moduleUpdates.length,
      securityUpdateCount,
    };
    if (useCache) {
      this.cachedUpdates = { value: report, expiresAt: Date.now() + UPDATES_CACHE_TTL_MS };
    }
    return report;
  }

  /** Xem trước một lần nâng cấp: có tương thích không, bị chặn vì gì, cách quay lại; chưa sửa gì */
  public async previewUpgrade(input: {
    targetType: 'CORE' | 'MODULE';
    targetName: string;
    toVersion?: string | undefined;
    catalogPath?: string | undefined;
    backendRoot?: string | undefined;
  }): Promise<UpgradePreviewReport> {
    const resolvedRoot = this.catalogService.resolveBackendRoot(input.backendRoot);
    const { manifest } = this.catalogService.readProjectState(resolvedRoot);
    const coreVersion = manifest.coreVersion?.trim() || '1.0.0';
    const catalog = this.catalogService.loadCatalog(input.catalogPath, resolvedRoot);
    const modules = this.catalogService.discoverModules(resolvedRoot);
    const installedMap = new Map(modules.map((m) => [m.name, m.version]));

    const targetName = input.targetName.trim().toLowerCase();
    const isCore = input.targetType === 'CORE' || targetName === 'core';
    const blockers: string[] = [];
    const warnings: string[] = [];

    if (isCore) {
      const targetVersion = input.toVersion?.trim() || catalog.latestCoreVersion;
      if (!isValidSemver(targetVersion)) {
        throw new BadRequestAppException('ops.versioning.invalidSemver', undefined, {
          version: targetVersion,
        });
      }
      const rel = catalog.coreReleases.find((r) => r.version === targetVersion);
      if (!rel && targetVersion !== coreVersion) {
        throw new NotFoundAppException('ops.versioning.releaseNotFound', {
          target: `core@${targetVersion}`,
        });
      }

      const compatibilityReasons: string[] = [];
      const peerIssues: string[] = [];
      for (const mod of modules) {
        const evalRes = this.catalogService.evaluateModuleCompatibility({
          coreVersion: targetVersion,
          moduleName: mod.name,
          moduleVersion: mod.version,
          compatibleCoreVersion: mod.compatibleCoreVersion,
          peerModuleVersions: mod.peerModuleVersions,
          installedMap,
          catalog,
        });
        if (!evalRes.coreCompatible) {
          compatibilityReasons.push(...evalRes.reasons);
        }
      }

      const compatible = compatibilityReasons.length === 0;
      if (!compatible) {
        warnings.push(
          'Some currently installed modules require a module upgrade alongside this Core version.',
        );
      }

      const breakingChanges = [...(rel?.breakingChanges ?? [])];
      if (breakingChanges.length > 0) {
        warnings.push(`Release contains ${breakingChanges.length} breaking change(s).`);
      }

      const migrations = [...(rel?.migrations ?? [])];
      const preflight = await this.runOfflinePreflight(resolvedRoot);
      const rollbackGuide = this.generateRollbackGuide({
        targetType: 'CORE',
        targetName: 'core',
        fromVersion: coreVersion,
        toVersion: targetVersion,
        catalogPath: input.catalogPath,
        backendRoot: resolvedRoot,
      });

      const bumpType = diffSemverBump(coreVersion, targetVersion);
      if (bumpType === 'downgrade') {
        blockers.push(
          `Target version ${targetVersion} is lower than current Core version ${coreVersion}. Follow the Rollback Guide instead of forward upgrade.`,
        );
      }

      return {
        targetType: 'CORE',
        targetName: 'core',
        currentVersion: coreVersion,
        targetVersion,
        bumpType,
        coreVersion,
        compatible,
        compatibilityReasons,
        peerIssues,
        canUpgrade: blockers.length === 0,
        blockers,
        warnings,
        hasBreakingChanges: breakingChanges.length > 0,
        breakingChanges,
        configChanges: [...(rel?.configChanges ?? [])],
        migrations,
        migrationPreflightPassed: preflight.passed,
        migrationPreflightSummary: preflight.summary,
        packageUpdates: rel?.packageUpdates ?? {},
        deprecations: [...(rel?.deprecations ?? [])],
        securityFixes: this.matchAdvisories('CORE', 'core', coreVersion, catalog),
        rollbackGuide,
      };
    }

    const mod = modules.find((m) => m.name === targetName);
    if (!mod) {
      throw new NotFoundAppException('ops.versioning.moduleNotFound', { name: targetName });
    }
    const pkg = catalog.modules[targetName];
    const targetVersion = input.toVersion?.trim() || pkg?.latestVersion || mod.version;
    if (!isValidSemver(targetVersion)) {
      throw new BadRequestAppException('ops.versioning.invalidSemver', undefined, {
        version: targetVersion,
      });
    }
    const rel = pkg?.releases.find((r) => r.version === targetVersion);
    if (!rel && targetVersion !== mod.version) {
      throw new NotFoundAppException('ops.versioning.releaseNotFound', {
        target: `${targetName}@${targetVersion}`,
      });
    }

    const evalRes = this.catalogService.evaluateModuleCompatibility({
      coreVersion,
      moduleName: targetName,
      moduleVersion: targetVersion,
      compatibleCoreVersion: rel?.compatibleCoreVersion ?? mod.compatibleCoreVersion,
      peerModuleVersions: rel?.peerModuleVersions ?? mod.peerModuleVersions,
      installedMap,
      catalog,
    });

    const compatible = evalRes.coreCompatible && evalRes.peerCompatible;
    if (!evalRes.coreCompatible) {
      blockers.push(...evalRes.reasons);
    }
    if (!evalRes.peerCompatible) {
      blockers.push(...evalRes.peerIssues);
    }

    const bumpType = diffSemverBump(mod.version, targetVersion);
    if (bumpType === 'downgrade') {
      blockers.push(
        `Target version ${targetVersion} is lower than current module version ${mod.version}.`,
      );
    }

    const breakingChanges = [...(rel?.breakingChanges ?? [])];
    if (breakingChanges.length > 0) {
      warnings.push(`Release contains ${breakingChanges.length} breaking change(s).`);
    }

    const preflight = await this.runOfflinePreflight(resolvedRoot);
    if (preflight.passed === false) {
      warnings.push(preflight.summary ?? 'Migration preflight reported issues.');
    }

    const rollbackGuide = this.generateRollbackGuide({
      targetType: 'MODULE',
      targetName,
      fromVersion: mod.version,
      toVersion: targetVersion,
      catalogPath: input.catalogPath,
      backendRoot: resolvedRoot,
    });

    return {
      targetType: 'MODULE',
      targetName,
      currentVersion: mod.version,
      targetVersion,
      bumpType,
      coreVersion,
      compatible,
      compatibilityReasons: evalRes.reasons,
      peerIssues: evalRes.peerIssues,
      canUpgrade: blockers.length === 0,
      blockers,
      warnings,
      hasBreakingChanges: breakingChanges.length > 0,
      breakingChanges,
      configChanges: [...(rel?.configChanges ?? [])],
      migrations: [...(rel?.migrations ?? [])],
      migrationPreflightPassed: preflight.passed,
      migrationPreflightSummary: preflight.summary,
      packageUpdates: rel?.packageUpdates ?? {},
      deprecations: [...(rel?.deprecations ?? [])],
      securityFixes: this.matchAdvisories('MODULE', targetName, mod.version, catalog),
      rollbackGuide,
    };
  }

  /** Nâng cấp bằng cách sửa số phiên bản trong các file khai báo, ghi lịch sử; bị chặn thì báo lỗi, không chạy migration */
  public async applyUpgrade(input: ApplyUpgradeInput): Promise<ApplyUpgradeResult> {
    const resolvedRoot = this.catalogService.resolveBackendRoot(input.backendRoot);
    const preview = await this.previewUpgrade({
      targetType: input.targetType,
      targetName: input.targetName,
      toVersion: input.toVersion,
      catalogPath: input.catalogPath,
      backendRoot: resolvedRoot,
    });

    if (!preview.canUpgrade) {
      throw new ConflictAppException('ops.versioning.incompatible', [...preview.blockers], {
        reason: preview.blockers.join('; '),
      });
    }

    if (preview.hasBreakingChanges && !input.allowBreaking) {
      throw new ConflictAppException(
        'ops.versioning.breakingBlocked',
        [...preview.breakingChanges],
        {
          target: `${preview.targetName}@${preview.targetVersion}`,
        },
      );
    }

    const upgradeCode = `upg-${Date.now()}-${randomUUID().slice(0, 6)}`;
    const executedBy = input.executedBy?.trim() || 'ops';
    const updatedFiles: string[] = [];

    const { manifest: projectManifest, manifestPath: projectManifestPath } =
      this.catalogService.readProjectState(resolvedRoot);
    const catalog = this.catalogService.loadCatalog(input.catalogPath, resolvedRoot);

    if (preview.targetType === 'CORE') {
      const nextProject = {
        ...projectManifest,
        coreVersion: preview.targetVersion,
      };
      if (existsSync(projectManifestPath)) {
        writeFileSync(projectManifestPath, JSON.stringify(nextProject, null, 2) + '\n', 'utf8');
        updatedFiles.push(projectManifestPath);
      }
      const pkgUpdated = this.updatePackageJson(resolvedRoot, {
        version: preview.targetVersion,
        packageUpdates: preview.packageUpdates,
      });
      if (pkgUpdated) updatedFiles.push(pkgUpdated);
    } else {
      const modules = this.catalogService.discoverModules(resolvedRoot);
      const targetMod = modules.find((m) => m.name === preview.targetName);
      if (targetMod && existsSync(targetMod.manifestPath)) {
        const rawMod = safeJsonParseObject<Record<string, unknown>>(
          readFileSync(targetMod.manifestPath, 'utf8'),
        );
        const rel = catalog.modules[preview.targetName]?.releases.find(
          (r) => r.version === preview.targetVersion,
        );
        rawMod['version'] = preview.targetVersion;
        if (rel?.compatibleCoreVersion) {
          rawMod['compatibleCoreVersion'] = rel.compatibleCoreVersion;
        }
        if (rel?.peerModuleVersions) {
          rawMod['peerModuleVersions'] = rel.peerModuleVersions;
        }
        writeFileSync(targetMod.manifestPath, JSON.stringify(rawMod, null, 2) + '\n', 'utf8');
        updatedFiles.push(targetMod.manifestPath);
      }

      if (existsSync(projectManifestPath)) {
        const nextModuleVersions = {
          ...(projectManifest.moduleVersions ?? {}),
          [preview.targetName]: preview.targetVersion,
        };
        const nextProject = {
          ...projectManifest,
          moduleVersions: nextModuleVersions,
        };
        writeFileSync(projectManifestPath, JSON.stringify(nextProject, null, 2) + '\n', 'utf8');
        updatedFiles.push(projectManifestPath);
      }

      if (Object.keys(preview.packageUpdates).length > 0) {
        const pkgUpdated = this.updatePackageJson(resolvedRoot, {
          packageUpdates: preview.packageUpdates,
        });
        if (pkgUpdated) updatedFiles.push(pkgUpdated);
      }
    }

    if (input.persistHistory !== false) {
      await this.historyRepo.saveSafe({
        upgradeCode,
        targetType: preview.targetType,
        targetName: preview.targetName,
        fromVersion: preview.currentVersion,
        toVersion: preview.targetVersion,
        mode: 'APPLIED',
        compatibilityStatus: preview.compatible ? 'COMPATIBLE' : 'WARN_INCOMPATIBLE',
        hasBreakingChanges: preview.hasBreakingChanges,
        hasMigrations: preview.migrations.length > 0,
        previewSummaryJson: JSON.stringify({
          bumpType: preview.bumpType,
          configChanges: preview.configChanges,
          migrations: preview.migrations,
          breakingChanges: preview.breakingChanges,
          updatedFiles,
        }),
        rollbackGuideJson: JSON.stringify(preview.rollbackGuide),
        executedBy,
        executedAt: new Date(),
      });

      await this.auditLog
        ?.record({
          module: 'system-ops',
          feature: 'versioning',
          action: 'CORE_UPGRADE_APPLIED',
          resourceType: preview.targetType,
          resourceId: `${preview.targetName}@${preview.targetVersion}`,
          afterData: {
            upgradeCode,
            fromVersion: preview.currentVersion,
            toVersion: preview.targetVersion,
            updatedFilesCount: updatedFiles.length,
          },
        })
        .catch(() => undefined);
    }

    this.cachedUpdates = null;
    this.catalogService.clearCache?.();

    this.logger.log(
      `Upgraded ${preview.targetType}:${preview.targetName} from ${preview.currentVersion} to ${preview.targetVersion} (${upgradeCode})`,
    );

    return {
      upgradeCode,
      targetType: preview.targetType,
      targetName: preview.targetName,
      fromVersion: preview.currentVersion,
      toVersion: preview.targetVersion,
      updatedFiles,
      preview,
      rollbackGuide: preview.rollbackGuide,
    };
  }

  /** Soạn các bước quay lại phiên bản cũ, cảnh báo khi phải khôi phục dữ liệu từ bản backup */
  public generateRollbackGuide(input: {
    targetType: 'CORE' | 'MODULE';
    targetName: string;
    fromVersion: string;
    toVersion: string;
    catalogPath?: string | undefined;
    backendRoot?: string | undefined;
  }): UpgradeRollbackGuide {
    const catalog = this.catalogService.loadCatalog(input.catalogPath, input.backendRoot);
    const targetName = input.targetName.trim().toLowerCase();
    const isCore = input.targetType === 'CORE' || targetName === 'core';

    const rel = isCore
      ? catalog.coreReleases.find((r) => r.version === input.toVersion)
      : catalog.modules[targetName]?.releases.find((r) => r.version === input.toVersion);

    const hasBreaking = Boolean(rel?.breakingChanges && rel.breakingChanges.length > 0);
    const hasMigrations = Boolean(rel?.migrations && rel.migrations.length > 0);
    const strategy: UpgradeRollbackStrategy =
      rel?.rollbackStrategy ??
      (hasBreaking ? 'BACKUP_RESTORE_REQUIRED' : hasMigrations ? 'EXPAND_COMPATIBLE' : 'CODE_ONLY');

    const packageDowngradeSufficient = strategy === 'CODE_ONLY' && !hasMigrations;

    const schemaImpactWarning =
      strategy === 'BACKUP_RESTORE_REQUIRED'
        ? 'CẢNH BÁO NGHIÊM TRỌNG: Bản nâng cấp có thay đổi phá vỡ tương thích/schema Contract. Hạ phiên bản package/container ĐƠN THUẦN KHÔNG KHÔI PHỤC ĐƯỢC DỮ LIỆU — bắt buộc khôi phục từ bản Backup đã kiểm tra hoặc giữ bản mới và sửa tiến (forward-fix).'
        : strategy === 'EXPAND_COMPATIBLE'
          ? 'CẢNH BÁO: Bản nâng cấp có kèm DB migration. KHÔNG tự động chạy migration:rollback nếu dữ liệu mới đã được ghi; chỉ rollback mã ứng dụng (image/package) nếu schema thuộc pha Expand tương thích ngược.'
          : 'Bản nâng cấp không thay đổi schema phá vỡ; có thể rollback mã ứng dụng / container image theo release-manifest trước đó.';

    const steps: RollbackGuideStep[] = [
      {
        order: 1,
        title: 'Ngừng mở rộng rollout & đánh giá tác động dữ liệu',
        detail:
          'Kiểm tra xem migration hoặc job backfill mới đã chạy chưa; xác nhận không tự ý hạ schema bằng DDL phá hủy.',
        command: 'npm --prefix backend run cli -- migration:history --limit=5',
      },
    ];

    if (strategy === 'BACKUP_RESTORE_REQUIRED') {
      steps.push({
        order: 2,
        title: 'Khôi phục Database từ bản Backup trước nâng cấp',
        detail:
          'Dùng bản sao lưu đã xác thực trước khi nâng cấp để khôi phục bảng/dữ liệu bị thay đổi bởi pha Contract.',
        command:
          'npm --prefix backend run cli -- backup:restore --id=<backupId> --reason="Rollback failed upgrade" --target=production',
      });
    } else if (strategy === 'EXPAND_COMPATIBLE') {
      steps.push({
        order: 2,
        title: 'Giữ nguyên schema pha Expand & kiểm tra tương thích ngược',
        detail:
          'Không chạy migration:rollback tự động; để nguyên bảng/cột mới (nullable) và chuyển traffic về phiên bản ứng dụng trước đó.',
      });
    }

    steps.push(
      {
        order: 3,
        title: `Khôi phục release/manifest về ${input.targetName}@${input.fromVersion}`,
        detail:
          'Chuyển container image (Blue-Green/Rolling rollback) hoặc khôi phục project.manifest.json / module.manifest.json qua Git về bản ổn định trước.',
        command:
          'bash scripts/deploy/rollback.sh --env production --strategy blue-green --reason "Upgrade rollback"',
      },
      {
        order: 4,
        title: 'Hậu kiểm Schema, Compatibility & Health sau khôi phục',
        detail:
          'Xác minh bảng tương thích, trạng thái readiness của ứng dụng và kiểm tra không có dữ liệu sai lệch.',
        command:
          'npm --prefix backend run cli -- migration:verify && npm --prefix backend run cli -- version:matrix',
      },
    );

    for (const note of rel?.rollbackNotes ?? []) {
      steps.push({
        order: steps.length + 1,
        title: 'Lưu ý đặc thù của phiên bản',
        detail: note,
      });
    }

    return {
      targetType: isCore ? 'CORE' : 'MODULE',
      targetName,
      fromVersion: input.fromVersion,
      toVersion: input.toVersion,
      strategy,
      packageDowngradeSufficient,
      schemaImpactWarning,
      steps,
      verificationCommands: [
        'npm --prefix backend run cli -- migration:verify',
        'npm --prefix backend run cli -- version:matrix',
        'node scripts/deploy/smoke-test.mjs --base-url <URL>',
      ],
    };
  }

  /** Lấy các lần nâng cấp gần nhất kèm hướng dẫn quay lại của từng lần */
  public async listHistory(limit = 25): Promise<UpgradeHistoryDto[]> {
    const rows = await this.historyRepo.listRecentSafe(limit);
    return rows.map((r) => ({
      id: r.id,
      upgradeCode: r.upgradeCode,
      targetType: r.targetType,
      targetName: r.targetName,
      fromVersion: r.fromVersion,
      toVersion: r.toVersion,
      mode: r.mode,
      compatibilityStatus: r.compatibilityStatus,
      hasBreakingChanges: r.hasBreakingChanges,
      hasMigrations: r.hasMigrations,
      executedBy: r.executedBy,
      executedAt: r.executedAt instanceof Date ? r.executedAt.toISOString() : String(r.executedAt),
      errorMessage: r.errorMessage,
      rollbackGuide: r.rollbackGuideJson
        ? safeJsonParse<UpgradeRollbackGuide | null>(r.rollbackGuideJson, null)
        : null,
    }));
  }

  /** Tìm các lỗ hổng bảo mật đã công bố mà phiên bản đang dùng bị ảnh hưởng */
  private matchAdvisories(
    targetType: 'CORE' | 'MODULE',
    targetName: string,
    currentVersion: string,
    catalog: CoreReleaseCatalog,
  ): SecurityAdvisoryEntry[] {
    return catalog.securityAdvisories.filter(
      (adv) =>
        adv.targetType === targetType &&
        adv.targetName === targetName &&
        satisfiesSemverRange(currentVersion, adv.affectedRange),
    );
  }

  /** Kiểm tra trước các file migration mà không cần nối database; không kiểm tra được thì để trống kết quả */
  private async runOfflinePreflight(backendRoot: string): Promise<{
    passed: boolean | null;
    summary: string | null;
  }> {
    if (!this.preflightService) {
      return { passed: null, summary: null };
    }
    try {
      const report = await this.preflightService.analyze({
        offline: true,
        backendRoot,
        sinceTimestamp: 1764300000000,
      });
      return {
        passed: report.passed,
        summary: `Preflight (${report.mode}): ${report.errorCount} errors, ${report.warningCount} warnings`,
      };
    } catch {
      return { passed: null, summary: null };
    }
  }

  /** Sửa số phiên bản và các thư viện trong package.json rồi ghi đè file; không có gì đổi thì trả null */
  private updatePackageJson(
    backendRoot: string,
    opts: {
      version?: string | undefined;
      packageUpdates?: Readonly<Record<string, string>> | undefined;
    },
  ): string | null {
    const pkgPath = join(backendRoot, 'package.json');
    if (!existsSync(pkgPath)) return null;
    const raw = safeJsonParseObject<Record<string, unknown>>(readFileSync(pkgPath, 'utf8'));
    let changed = false;

    if (opts.version) {
      raw['version'] = opts.version;
      changed = true;
    }

    const updates = opts.packageUpdates ?? {};
    if (Object.keys(updates).length > 0) {
      const deps =
        typeof raw['dependencies'] === 'object' && raw['dependencies'] !== null
          ? (raw['dependencies'] as Record<string, string>)
          : {};
      const devDeps =
        typeof raw['devDependencies'] === 'object' && raw['devDependencies'] !== null
          ? (raw['devDependencies'] as Record<string, string>)
          : {};
      for (const [depName, depVer] of Object.entries(updates)) {
        if (depName in devDeps && !(depName in deps)) {
          devDeps[depName] = depVer;
        } else {
          deps[depName] = depVer;
        }
        changed = true;
      }
      raw['dependencies'] = deps;
      if (Object.keys(devDeps).length > 0) raw['devDependencies'] = devDeps;
    }

    if (!changed) return null;
    writeFileSync(pkgPath, JSON.stringify(raw, null, 2) + '\n', 'utf8');
    return pkgPath;
  }
}
