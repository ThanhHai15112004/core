import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  InMemoryTtlCache,
  safeJsonParse,
  scanModuleManifests,
  type ModuleManifest,
  type ModuleOwnershipManifest,
  type ModuleOwnershipTier,
} from '@packages/kernel/index.js';

export interface OwnershipTeamConfig {
  readonly handle: string;
  readonly name: string;
  readonly domain: string;
  readonly primaryOwner: string;
  readonly reviewers: readonly string[];
  readonly escalationChannel: string;
  readonly reviewSla: string;
}

export interface OwnershipAssignmentEntry {
  readonly team: string;
  readonly primaryOwner?: string | undefined;
  readonly reviewers?: readonly string[] | undefined;
  readonly escalationChannel?: string | undefined;
  readonly tier?: ModuleOwnershipTier | undefined;
}

export interface PathOwnershipRule {
  readonly pattern: string;
  readonly owners: readonly string[];
  readonly note?: string | undefined;
}

export interface ModuleOwnershipRegistry {
  readonly schemaVersion: string;
  readonly updatedAt: string;
  readonly defaultOwners: readonly string[];
  readonly requiredDocs: readonly string[];
  readonly teams: Readonly<Record<string, OwnershipTeamConfig>>;
  readonly apps: Readonly<Record<string, OwnershipAssignmentEntry>>;
  readonly packages: Readonly<Record<string, OwnershipAssignmentEntry>>;
  readonly modules: Readonly<Record<string, OwnershipAssignmentEntry>>;
  readonly pathRules: readonly PathOwnershipRule[];
}

export interface ResolvedOwnershipInfo {
  readonly team: string;
  readonly teamName: string;
  readonly primaryOwner: string;
  readonly reviewers: readonly string[];
  readonly escalationChannel: string;
  readonly reviewSla: string;
  readonly tier: ModuleOwnershipTier;
  readonly source: 'manifest' | 'registry' | 'unassigned';
}

export interface OwnershipTargetItem {
  readonly name: string;
  readonly kind: 'app' | 'package' | 'module';
  readonly moduleType?: 'core' | 'project' | undefined;
  readonly ownership: ResolvedOwnershipInfo;
}

export interface OwnershipAuditReport {
  readonly passed: boolean;
  readonly checkedAt: string;
  readonly registryPath: string | null;
  readonly codeownersPath: string;
  readonly codeownersInSync: boolean;
  readonly totalApps: number;
  readonly totalPackages: number;
  readonly totalModules: number;
  readonly assignedCount: number;
  readonly unassignedItems: readonly string[];
  readonly unknownTeamRefs: readonly string[];
  readonly staleEntries: readonly string[];
  readonly missingDocs: readonly string[];
  readonly teams: readonly OwnershipTeamConfig[];
  readonly apps: readonly OwnershipTargetItem[];
  readonly packages: readonly OwnershipTargetItem[];
  readonly modules: readonly OwnershipTargetItem[];
}

const EMPTY_REGISTRY: ModuleOwnershipRegistry = {
  schemaVersion: '1.0.0',
  updatedAt: new Date(0).toISOString(),
  defaultOwners: ['@core-platform-team'],
  requiredDocs: [],
  teams: {},
  apps: {},
  packages: {},
  modules: {},
  pathRules: [],
};

const UNASSIGNED_OWNERSHIP: ResolvedOwnershipInfo = {
  team: 'unassigned',
  teamName: 'Unassigned',
  primaryOwner: 'unassigned',
  reviewers: [],
  escalationChannel: '-',
  reviewSla: '-',
  tier: 'standard',
  source: 'unassigned',
};

const OWNERSHIP_CACHE_TTL_MS = 60_000;

@Injectable()
export class ModuleOwnershipService {
  private readonly logger = new Logger(ModuleOwnershipService.name);
  private readonly registryCache = new InMemoryTtlCache<{
    registry: ModuleOwnershipRegistry;
    registryPath: string | null;
  }>({ defaultTtlMs: OWNERSHIP_CACHE_TTL_MS });
  private readonly auditCache = new InMemoryTtlCache<OwnershipAuditReport>({
    defaultTtlMs: OWNERSHIP_CACHE_TTL_MS,
  });

  constructor(@Optional() private readonly defaultBackendRoot?: string) {}

  /** Xóa cache danh sách người phụ trách và kết quả kiểm tra để lần sau đọc lại từ file */
  public clearCache(): void {
    this.registryCache.clear();
    this.auditCache.clear();
  }

  /** Tìm thư mục gốc của backend trên máy, kể cả khi lệnh được chạy từ thư mục cha */
  public resolveBackendRoot(explicitRoot?: string | undefined): string {
    if (explicitRoot) return resolve(explicitRoot);
    if (this.defaultBackendRoot) return resolve(this.defaultBackendRoot);
    const cwd = process.cwd();
    if (existsSync(join(cwd, 'backend', 'project.manifest.json'))) {
      return join(cwd, 'backend');
    }
    return cwd;
  }

  /** Tìm thư mục gốc của cả kho mã nguồn (thư mục chứa backend) */
  public resolveRepoRoot(explicitBackendRoot?: string | undefined): string {
    const backendRoot = this.resolveBackendRoot(explicitBackendRoot);
    return basename(backendRoot) === 'backend' ? dirname(backendRoot) : backendRoot;
  }

  /** Lấy bảng phân công đội phụ trách module; có cache trừ khi chỉ định thư mục riêng */
  public loadRegistry(backendRoot?: string | undefined): {
    registry: ModuleOwnershipRegistry;
    registryPath: string | null;
  } {
    if (!backendRoot && !this.defaultBackendRoot) {
      return this.registryCache.getOrLoadSync('default', () => this.readRegistryUncached());
    }
    return this.readRegistryUncached(backendRoot);
  }

  /** Đọc file module-ownership.json ở các vị trí có thể có; không thấy hoặc file hỏng thì trả bảng rỗng */
  private readRegistryUncached(backendRoot?: string | undefined): {
    registry: ModuleOwnershipRegistry;
    registryPath: string | null;
  } {
    const resolvedBackend = this.resolveBackendRoot(backendRoot);
    const candidates = [
      join(resolvedBackend, 'module-ownership.json'),
      resolve(process.cwd(), 'module-ownership.json'),
      resolve(process.cwd(), 'backend', 'module-ownership.json'),
    ];

    for (const candidate of candidates) {
      if (!existsSync(candidate)) continue;
      try {
        const parsed = safeJsonParse<ModuleOwnershipRegistry | null>(
          readFileSync(candidate, 'utf8'),
          null,
        );
        if (parsed && typeof parsed.teams === 'object' && parsed.teams !== null) {
          return { registry: parsed, registryPath: candidate };
        }
      } catch (err) {
        this.logger.warn(`Invalid module ownership registry at ${candidate}: ${String(err)}`);
      }
    }

    return { registry: EMPTY_REGISTRY, registryPath: null };
  }

  /** Xác định đội, người duyệt và kênh liên hệ của một phần mã; ưu tiên khai báo trong module, thiếu thì lấy của đội */
  public resolveEntry(
    entry: OwnershipAssignmentEntry | undefined,
    manifestOverride: ModuleOwnershipManifest | undefined,
    registry: ModuleOwnershipRegistry,
  ): ResolvedOwnershipInfo {
    const teamHandle = manifestOverride?.team?.trim() || entry?.team?.trim();
    if (!teamHandle) {
      return UNASSIGNED_OWNERSHIP;
    }

    const teamCfg = registry.teams[teamHandle];
    const reviewers =
      manifestOverride?.reviewers && manifestOverride.reviewers.length > 0
        ? manifestOverride.reviewers
        : entry?.reviewers && entry.reviewers.length > 0
          ? entry.reviewers
          : teamCfg?.reviewers && teamCfg.reviewers.length > 0
            ? teamCfg.reviewers
            : [teamHandle];

    return {
      team: teamHandle,
      teamName: teamCfg?.name ?? teamHandle,
      primaryOwner:
        manifestOverride?.primaryOwner?.trim() ||
        entry?.primaryOwner?.trim() ||
        teamCfg?.primaryOwner ||
        teamHandle,
      reviewers: [...reviewers],
      escalationChannel:
        manifestOverride?.escalationChannel?.trim() ||
        entry?.escalationChannel?.trim() ||
        teamCfg?.escalationChannel ||
        '#core-platform',
      reviewSla: teamCfg?.reviewSla ?? '2 business days',
      tier: manifestOverride?.tier ?? entry?.tier ?? 'standard',
      source: manifestOverride?.team ? 'manifest' : 'registry',
    };
  }

  /** Cho biết đội nào phụ trách một module, ai duyệt và liên hệ ở đâu */
  public resolveModuleOwnership(
    moduleName: string,
    manifestOverride?: ModuleOwnershipManifest | undefined,
    backendRoot?: string | undefined,
  ): ResolvedOwnershipInfo {
    const { registry } = this.loadRegistry(backendRoot);
    const normalized = moduleName.trim().toLowerCase();
    return this.resolveEntry(registry.modules[normalized], manifestOverride, registry);
  }

  /** Tạo nội dung file CODEOWNERS từ bảng phân công và khai báo của các module, chưa ghi ra đĩa */
  public generateCodeownersContent(backendRoot?: string | undefined): string {
    const resolvedBackend = this.resolveBackendRoot(backendRoot);
    const { registry } = this.loadRegistry(backendRoot);
    const manifests = new Map<string, ModuleManifest>();
    for (const m of scanModuleManifests<ModuleManifest>(resolvedBackend)) {
      manifests.set(m.moduleName, m.raw);
    }
    return this.buildCodeownersContent(resolvedBackend, registry, manifests);
  }

  /** Viết từng dòng CODEOWNERS cho apps, packages, modules; phần chưa phân công thì giao cho người phụ trách mặc định */
  private buildCodeownersContent(
    resolvedBackend: string,
    registry: ModuleOwnershipRegistry,
    manifests: ReadonlyMap<string, ModuleManifest>,
  ): string {
    const lines: string[] = [
      '# =============================================================================',
      '# Core Framework — CODEOWNERS (Auto-synced from backend/module-ownership.json)',
      '# Do not edit manually without updating backend/module-ownership.json and',
      '# running: npm --prefix backend run cli -- governance:check --sync-codeowners',
      '# =============================================================================',
      '',
      `# Default fallback owners`,
      `* ${registry.defaultOwners.join(' ')}`,
      '',
    ];

    if (registry.pathRules.length > 0) {
      lines.push('# Repository governance, docs, infrastructure & shared paths');
      for (const rule of registry.pathRules) {
        if (rule.note) {
          lines.push(`# ${rule.note}`);
        }
        lines.push(`${rule.pattern} ${rule.owners.join(' ')}`);
      }
      lines.push('');
    }

    const appNames = this.listSubdirs(join(resolvedBackend, 'src', 'apps'));
    if (appNames.length > 0) {
      lines.push('# Backend Runtime Entrypoints (apps/*)');
      for (const appName of appNames) {
        const resolved = this.resolveEntry(registry.apps[appName], undefined, registry);
        const owners = resolved.reviewers.length > 0 ? resolved.reviewers : registry.defaultOwners;
        lines.push(`/backend/src/apps/${appName}/ ${owners.join(' ')}`);
      }
      lines.push('');
    }

    const pkgNames = this.listSubdirs(join(resolvedBackend, 'src', 'packages'));
    if (pkgNames.length > 0) {
      lines.push('# Infrastructure Packages (packages/*)');
      for (const pkgName of pkgNames) {
        const resolved = this.resolveEntry(registry.packages[pkgName], undefined, registry);
        const owners = resolved.reviewers.length > 0 ? resolved.reviewers : registry.defaultOwners;
        lines.push(`/backend/src/packages/${pkgName}/ ${owners.join(' ')}`);
      }
      lines.push('');
    }

    const modNames = this.listSubdirs(join(resolvedBackend, 'src', 'modules'));
    if (modNames.length > 0) {
      lines.push('# Core Modules (modules/*)');
      for (const modName of modNames) {
        const manifestOwnership = manifests.get(modName)?.ownership;
        const resolved = this.resolveEntry(registry.modules[modName], manifestOwnership, registry);
        const owners = resolved.reviewers.length > 0 ? resolved.reviewers : registry.defaultOwners;
        lines.push(`/backend/src/modules/${modName}/ ${owners.join(' ')}`);
      }
      lines.push('');
    }

    return `${lines.join('\n').trimEnd()}\n`;
  }

  /** Ghi đè file .github/CODEOWNERS theo bảng phân công hiện tại, trả về đường dẫn file */
  public syncCodeowners(backendRoot?: string | undefined): { codeownersPath: string } {
    const repoRoot = this.resolveRepoRoot(backendRoot);
    const codeownersPath = join(repoRoot, '.github', 'CODEOWNERS');
    const content = this.generateCodeownersContent(backendRoot);
    mkdirSync(dirname(codeownersPath), { recursive: true });
    writeFileSync(codeownersPath, content, 'utf8');
    this.clearCache();
    return { codeownersPath };
  }

  /** Kiểm tra việc phân công người phụ trách mã nguồn; kết quả được giữ trong cache */
  public auditOwnership(backendRoot?: string | undefined): OwnershipAuditReport {
    if (!backendRoot && !this.defaultBackendRoot) {
      return this.auditCache.getOrLoadSync('default', () => this.computeAuditOwnership());
    }
    return this.computeAuditOwnership(backendRoot);
  }

  /** Rà toàn bộ apps, packages, modules: phần chưa ai phụ trách, đội không tồn tại, thiếu tài liệu, CODEOWNERS lệch */
  private computeAuditOwnership(backendRoot?: string | undefined): OwnershipAuditReport {
    const resolvedBackend = this.resolveBackendRoot(backendRoot);
    const repoRoot = this.resolveRepoRoot(resolvedBackend);
    const { registry, registryPath } = this.loadRegistry(backendRoot);
    const rawManifests = new Map<string, ModuleManifest>();
    const manifests = new Map<string, { type: 'core' | 'project'; manifest: ModuleManifest }>();
    for (const entry of scanModuleManifests<ModuleManifest>(resolvedBackend)) {
      rawManifests.set(entry.moduleName, entry.raw);
      manifests.set(entry.moduleName, {
        type: entry.raw.type === 'project' ? 'project' : 'core',
        manifest: entry.raw,
      });
    }

    const unassignedItems: string[] = [];
    const unknownTeamRefs: string[] = [];
    const staleEntries: string[] = [];

    const checkTeamRef = (label: string, teamHandle: string): void => {
      if (teamHandle !== 'unassigned' && !registry.teams[teamHandle]) {
        unknownTeamRefs.push(`${label} -> ${teamHandle}`);
      }
    };

    const appNames = this.listSubdirs(join(resolvedBackend, 'src', 'apps'));
    const apps: OwnershipTargetItem[] = appNames.map((name) => {
      const ownership = this.resolveEntry(registry.apps[name], undefined, registry);
      if (ownership.source === 'unassigned') unassignedItems.push(`app:${name}`);
      checkTeamRef(`app:${name}`, ownership.team);
      return { name, kind: 'app', ownership };
    });

    const pkgNames = this.listSubdirs(join(resolvedBackend, 'src', 'packages'));
    const packages: OwnershipTargetItem[] = pkgNames.map((name) => {
      const ownership = this.resolveEntry(registry.packages[name], undefined, registry);
      if (ownership.source === 'unassigned') unassignedItems.push(`package:${name}`);
      checkTeamRef(`package:${name}`, ownership.team);
      return { name, kind: 'package', ownership };
    });

    const coreModNames = this.listSubdirs(join(resolvedBackend, 'src', 'modules'));
    const projectModNames = this.listSubdirs(join(resolvedBackend, 'src', 'project-modules'));
    const allModules: OwnershipTargetItem[] = [];

    for (const name of coreModNames) {
      const manifestEntry = manifests.get(name);
      const ownership = this.resolveEntry(
        registry.modules[name],
        manifestEntry?.manifest.ownership,
        registry,
      );
      if (ownership.source === 'unassigned') unassignedItems.push(`module:${name}`);
      checkTeamRef(`module:${name}`, ownership.team);
      allModules.push({ name, kind: 'module', moduleType: 'core', ownership });
    }

    for (const name of projectModNames) {
      const manifestEntry = manifests.get(name);
      const ownership = this.resolveEntry(
        registry.modules[name],
        manifestEntry?.manifest.ownership,
        registry,
      );
      if (ownership.source === 'unassigned') unassignedItems.push(`project-module:${name}`);
      checkTeamRef(`project-module:${name}`, ownership.team);
      allModules.push({ name, kind: 'module', moduleType: 'project', ownership });
    }

    const appSet = new Set(appNames);
    for (const regApp of Object.keys(registry.apps)) {
      if (!appSet.has(regApp)) staleEntries.push(`app:${regApp}`);
    }
    const pkgSet = new Set(pkgNames);
    for (const regPkg of Object.keys(registry.packages)) {
      if (!pkgSet.has(regPkg)) staleEntries.push(`package:${regPkg}`);
    }
    const modSet = new Set([...coreModNames, ...projectModNames]);
    for (const regMod of Object.keys(registry.modules)) {
      if (!modSet.has(regMod)) staleEntries.push(`module:${regMod}`);
    }

    const missingDocs: string[] = [];
    for (const docRelPath of registry.requiredDocs) {
      if (!existsSync(join(repoRoot, docRelPath))) {
        missingDocs.push(docRelPath);
      }
    }

    const codeownersPath = join(repoRoot, '.github', 'CODEOWNERS');
    const expectedCodeowners = this.buildCodeownersContent(
      resolvedBackend,
      registry,
      rawManifests,
    ).replace(/\r\n/g, '\n');
    const actualCodeowners = existsSync(codeownersPath)
      ? readFileSync(codeownersPath, 'utf8').replace(/\r\n/g, '\n')
      : null;
    const codeownersInSync = actualCodeowners === expectedCodeowners;

    const totalItems = apps.length + packages.length + allModules.length;
    const assignedCount = totalItems - unassignedItems.length;
    const passed =
      Boolean(registryPath) &&
      unassignedItems.length === 0 &&
      unknownTeamRefs.length === 0 &&
      staleEntries.length === 0 &&
      missingDocs.length === 0 &&
      codeownersInSync;

    return {
      passed,
      checkedAt: new Date().toISOString(),
      registryPath,
      codeownersPath,
      codeownersInSync,
      totalApps: apps.length,
      totalPackages: packages.length,
      totalModules: allModules.length,
      assignedCount,
      unassignedItems,
      unknownTeamRefs,
      staleEntries,
      missingDocs,
      teams: Object.values(registry.teams),
      apps,
      packages,
      modules: allModules,
    };
  }

  /** Liệt kê tên các thư mục con, bỏ thư mục ẩn; thư mục không tồn tại thì trả rỗng */
  private listSubdirs(dirPath: string): string[] {
    if (!existsSync(dirPath)) return [];
    return readdirSync(dirPath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));
  }
}
