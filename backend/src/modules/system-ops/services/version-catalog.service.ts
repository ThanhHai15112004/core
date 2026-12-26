import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { defaultDeprecationRegistry } from '@packages/http/index.js';
import {
  InMemoryTtlCache,
  compareSemver,
  diffSemverBump,
  isValidSemver,
  loadProjectManifest,
  safeJsonParse,
  safeJsonParseObject,
  satisfiesSemverRange,
  scanModuleManifests,
  type CoreReleaseCatalog,
  type DeprecationStatusItem,
  type ModuleDeprecationItem,
  type ModuleManifest,
  type ProjectManifest,
  type SemverBumpType,
} from '@packages/kernel/index.js';

export interface DiscoveredModuleState {
  readonly name: string;
  readonly displayName: string;
  readonly type: 'core' | 'project';
  readonly version: string;
  readonly compatibleCoreVersion: string | null;
  readonly peerModuleVersions: Readonly<Record<string, string>>;
  readonly deprecations: readonly ModuleDeprecationItem[];
  readonly enabled: boolean;
  readonly manifestPath: string;
  readonly directory: string;
}

export interface ModuleCompatibilityRow {
  readonly name: string;
  readonly displayName: string;
  readonly type: 'core' | 'project';
  readonly installedVersion: string;
  readonly enabled: boolean;
  readonly compatibleCoreRange: string;
  readonly coreCompatible: boolean;
  readonly peerCompatible: boolean;
  readonly compatibilityStatus: 'COMPATIBLE' | 'INCOMPATIBLE' | 'PEER_CONFLICT';
  readonly compatibilityReasons: readonly string[];
  readonly latestAvailableVersion: string | null;
  readonly updateAvailable: boolean;
  readonly bumpType: SemverBumpType;
}

export interface CompatibilityMatrixReport {
  readonly coreVersion: string;
  readonly latestCoreVersion: string;
  readonly releaseChannel: string;
  readonly catalogVersion: string;
  readonly compatibleCount: number;
  readonly incompatibleCount: number;
  readonly updatableCount: number;
  readonly matrixRules: CoreReleaseCatalog['compatibilityMatrix'];
  readonly modules: readonly ModuleCompatibilityRow[];
}

const DEFAULT_EMPTY_CATALOG: CoreReleaseCatalog = {
  schemaVersion: '1.0.0',
  generatedAt: new Date(0).toISOString(),
  latestCoreVersion: '1.0.0',
  coreReleases: [],
  compatibilityMatrix: [{ coreVersionRange: '^1.0.0', modules: { '*': '^1.0.0' } }],
  modules: {},
  securityAdvisories: [],
};

const CATALOG_CACHE_TTL_MS = 60_000;

@Injectable()
export class VersionCatalogService {
  private readonly logger = new Logger(VersionCatalogService.name);
  private readonly modulesCache = new InMemoryTtlCache<DiscoveredModuleState[]>({
    defaultTtlMs: CATALOG_CACHE_TTL_MS,
  });
  private readonly catalogCache = new InMemoryTtlCache<CoreReleaseCatalog>({
    defaultTtlMs: CATALOG_CACHE_TTL_MS,
  });
  private readonly matrixCache = new InMemoryTtlCache<CompatibilityMatrixReport>({
    defaultTtlMs: CATALOG_CACHE_TTL_MS,
  });

  constructor(@Optional() private readonly defaultBackendRoot?: string) {}

  /** Xóa cache danh sách module, danh mục phiên bản và bảng tương thích */
  public clearCache(): void {
    this.modulesCache.clear();
    this.catalogCache.clear();
    this.matrixCache.clear();
  }

  /** Tìm thư mục gốc của backend, kể cả khi lệnh được chạy từ thư mục cha */
  public resolveBackendRoot(explicitRoot?: string | undefined): string {
    if (explicitRoot) return explicitRoot;
    if (this.defaultBackendRoot) return this.defaultBackendRoot;
    const cwd = process.cwd();
    if (existsSync(join(cwd, 'backend', 'project.manifest.json'))) {
      return join(cwd, 'backend');
    }
    return cwd;
  }

  /** Đọc file project.manifest.json để biết phiên bản Core và module đang bật; thiếu file thì dùng mặc định 1.0.0 */
  public readProjectState(backendRoot?: string | undefined): {
    manifest: Partial<ProjectManifest>;
    manifestPath: string;
    backendRoot: string;
  } {
    const resolvedRoot = this.resolveBackendRoot(backendRoot);
    if (!backendRoot) {
      const loaded = loadProjectManifest();
      const candidatePath = existsSync(join(resolvedRoot, 'project.manifest.json'))
        ? join(resolvedRoot, 'project.manifest.json')
        : resolve(process.cwd(), 'project.manifest.json');
      return {
        manifest: loaded ?? {
          name: 'core-backend',
          version: '1.0.0',
          coreVersion: '1.0.0',
          enabledModules: [],
        },
        manifestPath: candidatePath,
        backendRoot: resolvedRoot,
      };
    }

    const manifestPath = join(resolvedRoot, 'project.manifest.json');
    const raw = existsSync(manifestPath)
      ? safeJsonParseObject<Partial<ProjectManifest>>(readFileSync(manifestPath, 'utf8'))
      : {};
    return {
      manifest:
        Object.keys(raw).length > 0
          ? raw
          : { name: 'core-backend', version: '1.0.0', coreVersion: '1.0.0', enabledModules: [] },
      manifestPath,
      backendRoot: resolvedRoot,
    };
  }

  /** Lấy danh sách module đang có trong mã nguồn kèm phiên bản; có cache trừ khi chỉ định thư mục riêng */
  public discoverModules(backendRoot?: string | undefined): DiscoveredModuleState[] {
    if (!backendRoot && !this.defaultBackendRoot) {
      return this.modulesCache.getOrLoadSync('default', () => this.scanDiscoveredModules());
    }
    return this.scanDiscoveredModules(backendRoot);
  }

  /** Quét file khai báo của từng module để lấy tên, phiên bản, yêu cầu Core và có đang bật không */
  private scanDiscoveredModules(backendRoot?: string | undefined): DiscoveredModuleState[] {
    const { manifest: projectManifest, backendRoot: resolvedRoot } =
      this.readProjectState(backendRoot);
    const enabledSet = new Set(
      (projectManifest.enabledModules ?? []).map((m) => m.trim().toLowerCase()),
    );
    const pinnedVersions = projectManifest.moduleVersions ?? {};

    if (!backendRoot) {
      return scanModuleManifests<ModuleManifest>()
        .map((entry) => {
          const raw = entry.raw;
          const name = entry.moduleName;
          const version = pinnedVersions[name] ?? (raw.version?.trim() || '1.0.0');
          return {
            name,
            displayName: raw.displayName?.trim() || name,
            type: (raw.type === 'project' ? 'project' : 'core') as 'core' | 'project',
            version,
            compatibleCoreVersion: raw.compatibleCoreVersion?.trim() ?? null,
            peerModuleVersions: raw.peerModuleVersions ?? {},
            deprecations: Array.isArray(raw.deprecations) ? raw.deprecations : [],
            enabled: enabledSet.size === 0 || enabledSet.has(name),
            manifestPath: entry.manifestPath,
            directory: resolve(entry.manifestPath, '..'),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    }

    const items: DiscoveredModuleState[] = [];
    for (const group of ['modules', 'project-modules'] as const) {
      const baseDir = join(resolvedRoot, 'src', group);
      if (!existsSync(baseDir)) continue;
      for (const entry of readdirSync(baseDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const manifestPath = join(baseDir, entry.name, 'module.manifest.json');
        if (!existsSync(manifestPath)) continue;
        const raw = safeJsonParse<ModuleManifest | null>(readFileSync(manifestPath, 'utf8'), null);
        if (!raw) continue;
        const name = (raw.name ?? entry.name).trim().toLowerCase();
        items.push({
          name,
          displayName: raw.displayName?.trim() || name,
          type: raw.type === 'project' ? 'project' : 'core',
          version: pinnedVersions[name] ?? (raw.version?.trim() || '1.0.0'),
          compatibleCoreVersion: raw.compatibleCoreVersion?.trim() ?? null,
          peerModuleVersions: raw.peerModuleVersions ?? {},
          deprecations: Array.isArray(raw.deprecations) ? raw.deprecations : [],
          enabled: enabledSet.size === 0 || enabledSet.has(name),
          manifestPath,
          directory: join(baseDir, entry.name),
        });
      }
    }
    return items.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Lấy danh mục các phiên bản đã phát hành; có cache trừ khi chỉ định file hoặc thư mục riêng */
  public loadCatalog(
    catalogPath?: string | undefined,
    backendRoot?: string | undefined,
  ): CoreReleaseCatalog {
    if (!catalogPath && !backendRoot && !this.defaultBackendRoot) {
      return this.catalogCache.getOrLoadSync('default', () => this.readCatalogUncached());
    }
    return this.readCatalogUncached(catalogPath, backendRoot);
  }

  /** Đọc file core-release-catalog.json ở các vị trí có thể có; không thấy hoặc hỏng thì trả danh mục rỗng */
  private readCatalogUncached(
    catalogPath?: string | undefined,
    backendRoot?: string | undefined,
  ): CoreReleaseCatalog {
    const { manifest, backendRoot: resolvedRoot } = this.readProjectState(backendRoot);
    const candidates = [
      catalogPath?.trim(),
      manifest.releaseCatalogPath?.trim(),
      join(resolvedRoot, 'core-release-catalog.json'),
      resolve(process.cwd(), 'core-release-catalog.json'),
      resolve(process.cwd(), 'backend', 'core-release-catalog.json'),
    ].filter((v): v is string => Boolean(v));

    for (const candidate of candidates) {
      if (!existsSync(candidate)) continue;
      try {
        const parsed = safeJsonParse<CoreReleaseCatalog | null>(
          readFileSync(candidate, 'utf8'),
          null,
        );
        if (parsed && typeof parsed.latestCoreVersion === 'string') {
          return parsed;
        }
      } catch (err) {
        this.logger.warn(`Invalid release catalog at ${candidate}: ${String(err)}`);
      }
    }
    return DEFAULT_EMPTY_CATALOG;
  }

  /** Tra bảng tương thích xem module phải ở khoảng phiên bản nào với bản Core này; không có quy định thì trả null */
  public resolveMatrixRangeForModule(
    coreVersion: string,
    moduleName: string,
    catalog: CoreReleaseCatalog,
  ): string | null {
    for (const row of catalog.compatibilityMatrix) {
      if (!satisfiesSemverRange(coreVersion, row.coreVersionRange)) continue;
      if (row.modules[moduleName]) return row.modules[moduleName]!;
      if (row.modules['*']) return row.modules['*']!;
    }
    return null;
  }

  /** Kiểm tra một module có hợp với bản Core và các module đi kèm không, kèm lý do nếu không hợp */
  public evaluateModuleCompatibility(input: {
    coreVersion: string;
    moduleName: string;
    moduleVersion: string;
    compatibleCoreVersion?: string | null | undefined;
    peerModuleVersions?: Readonly<Record<string, string>> | undefined;
    installedMap: ReadonlyMap<string, string>;
    catalog: CoreReleaseCatalog;
  }): {
    coreCompatible: boolean;
    peerCompatible: boolean;
    compatibleCoreRange: string;
    reasons: string[];
    peerIssues: string[];
  } {
    const reasons: string[] = [];
    const peerIssues: string[] = [];
    const matrixRange = this.resolveMatrixRangeForModule(
      input.coreVersion,
      input.moduleName,
      input.catalog,
    );
    const compatibleCoreRange = input.compatibleCoreVersion || '^1.0.0';

    let coreCompatible = true;
    if (!isValidSemver(input.coreVersion) || !isValidSemver(input.moduleVersion)) {
      coreCompatible = false;
      reasons.push(
        `Invalid SemVer format (core=${input.coreVersion}, module=${input.moduleVersion}).`,
      );
    } else {
      if (
        input.compatibleCoreVersion &&
        !satisfiesSemverRange(input.coreVersion, input.compatibleCoreVersion)
      ) {
        coreCompatible = false;
        reasons.push(
          `Module ${input.moduleName}@${input.moduleVersion} requires Core ${input.compatibleCoreVersion} (current=${input.coreVersion}).`,
        );
      }
      if (matrixRange && !satisfiesSemverRange(input.moduleVersion, matrixRange)) {
        coreCompatible = false;
        reasons.push(
          `Compatibility matrix for Core ${input.coreVersion} expects ${input.moduleName} ${matrixRange} (found ${input.moduleVersion}).`,
        );
      }
    }

    for (const [peerName, requiredRange] of Object.entries(input.peerModuleVersions ?? {})) {
      const installedPeer = input.installedMap.get(peerName);
      if (!installedPeer) {
        peerIssues.push(`Required peer module "${peerName}" (${requiredRange}) is not installed.`);
      } else if (!satisfiesSemverRange(installedPeer, requiredRange)) {
        peerIssues.push(
          `Peer module "${peerName}" is at ${installedPeer}, requires ${requiredRange}.`,
        );
      }
    }

    return {
      coreCompatible,
      peerCompatible: peerIssues.length === 0,
      compatibleCoreRange: matrixRange ?? compatibleCoreRange,
      reasons,
      peerIssues,
    };
  }

  /** Lấy bảng tương thích giữa Core và các module; có cache trừ khi chỉ định file hoặc thư mục riêng */
  public getCompatibilityMatrix(
    options: { catalogPath?: string | undefined; backendRoot?: string | undefined } = {},
  ): CompatibilityMatrixReport {
    if (!options.catalogPath && !options.backendRoot && !this.defaultBackendRoot) {
      return this.matrixCache.getOrLoadSync('default', () =>
        this.computeCompatibilityMatrix(options),
      );
    }
    return this.computeCompatibilityMatrix(options);
  }

  /** Lập bảng từng module: có tương thích với Core không, có bản mới không, kèm tổng số mỗi loại */
  private computeCompatibilityMatrix(
    options: { catalogPath?: string | undefined; backendRoot?: string | undefined } = {},
  ): CompatibilityMatrixReport {
    const { manifest } = this.readProjectState(options.backendRoot);
    const coreVersion = manifest.coreVersion?.trim() || '1.0.0';
    const releaseChannel = manifest.releaseChannel ?? 'stable';
    const catalog = this.loadCatalog(options.catalogPath, options.backendRoot);
    const modules = this.discoverModules(options.backendRoot);
    const installedMap = new Map(modules.map((m) => [m.name, m.version]));

    const rows: ModuleCompatibilityRow[] = modules.map((mod) => {
      const catEntry = catalog.modules[mod.name];
      const latestAvailableVersion = catEntry?.latestVersion ?? null;
      const bumpType: SemverBumpType =
        latestAvailableVersion && isValidSemver(latestAvailableVersion)
          ? diffSemverBump(mod.version, latestAvailableVersion)
          : 'none';
      const updateAvailable =
        Boolean(latestAvailableVersion) && compareSemver(latestAvailableVersion!, mod.version) > 0;

      const evalResult = this.evaluateModuleCompatibility({
        coreVersion,
        moduleName: mod.name,
        moduleVersion: mod.version,
        compatibleCoreVersion: mod.compatibleCoreVersion,
        peerModuleVersions: mod.peerModuleVersions,
        installedMap,
        catalog,
      });

      const compatibilityStatus: ModuleCompatibilityRow['compatibilityStatus'] =
        !evalResult.coreCompatible
          ? 'INCOMPATIBLE'
          : !evalResult.peerCompatible
            ? 'PEER_CONFLICT'
            : 'COMPATIBLE';

      return {
        name: mod.name,
        displayName: mod.displayName,
        type: mod.type,
        installedVersion: mod.version,
        enabled: mod.enabled,
        compatibleCoreRange: evalResult.compatibleCoreRange,
        coreCompatible: evalResult.coreCompatible,
        peerCompatible: evalResult.peerCompatible,
        compatibilityStatus,
        compatibilityReasons: [...evalResult.reasons, ...evalResult.peerIssues],
        latestAvailableVersion,
        updateAvailable,
        bumpType,
      };
    });

    return {
      coreVersion,
      latestCoreVersion: catalog.latestCoreVersion,
      releaseChannel,
      catalogVersion: catalog.schemaVersion,
      compatibleCount: rows.filter((r) => r.compatibilityStatus === 'COMPATIBLE').length,
      incompatibleCount: rows.filter((r) => r.compatibilityStatus !== 'COMPATIBLE').length,
      updatableCount: rows.filter((r) => r.updateAvailable).length,
      matrixRules: catalog.compatibilityMatrix,
      modules: rows,
    };
  }

  /** Liệt kê các tính năng sắp hoặc đã hết hạn dùng, hết hạn sớm nhất trước, kèm số ngày còn lại và số lần đã được gọi */
  public listDeprecations(
    options: { catalogPath?: string | undefined; backendRoot?: string | undefined } = {},
  ): DeprecationStatusItem[] {
    const nowMs = Date.now();
    const byCode = new Map<string, DeprecationStatusItem>();

    const toStatusItem = (
      item: ModuleDeprecationItem,
      source: DeprecationStatusItem['source'],
      hitCount = 0,
      lastCalledAt: string | null = null,
    ): DeprecationStatusItem => {
      const sunsetMs = Date.parse(item.sunsetAt);
      const daysRemaining = Number.isFinite(sunsetMs)
        ? Math.ceil((sunsetMs - nowMs) / 86_400_000)
        : 999;
      const status: DeprecationStatusItem['status'] =
        daysRemaining < 0 ? 'PAST_SUNSET' : daysRemaining <= 30 ? 'SOON_SUNSET' : 'ACTIVE_WARNING';

      return {
        ...item,
        source,
        daysRemaining,
        status,
        hitCount,
        lastCalledAt,
      };
    };

    const catalog = this.loadCatalog(options.catalogPath, options.backendRoot);
    for (const rel of catalog.coreReleases) {
      for (const dep of rel.deprecations ?? []) {
        byCode.set(dep.code, toStatusItem({ ...dep, module: dep.module ?? 'core' }, 'catalog'));
      }
    }
    for (const [modName, pkg] of Object.entries(catalog.modules)) {
      for (const rel of pkg.releases) {
        for (const dep of rel.deprecations ?? []) {
          byCode.set(dep.code, toStatusItem({ ...dep, module: dep.module ?? modName }, 'catalog'));
        }
      }
    }

    for (const mod of this.discoverModules(options.backendRoot)) {
      for (const dep of mod.deprecations) {
        byCode.set(dep.code, toStatusItem({ ...dep, module: dep.module ?? mod.name }, 'manifest'));
      }
    }

    for (const rt of defaultDeprecationRegistry.list()) {
      byCode.set(rt.code, toStatusItem(rt, 'runtime', rt.hitCount, rt.lastCalledAt));
    }

    return Array.from(byCode.values()).sort((a, b) => a.daysRemaining - b.daysRemaining);
  }
}
