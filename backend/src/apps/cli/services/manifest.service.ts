import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import {
  LOCKED_CORE_MODULES,
  type ModuleManifest,
  type ProjectManifest,
  ModuleManifestSchema,
  ProjectManifestSchema,
} from '@packages/kernel/index.js';

export interface ModuleDiscoveryItem {
  name: string;
  type: 'core' | 'project';
  directory: string;
  manifest: ModuleManifest;
  isEnabled: boolean;
  hasManifestFile: boolean;
}

const INFRASTRUCTURE_DEPENDENCY_NAMES = new Set([
  'kernel',
  'config',
  'database',
  'redis',
  'cache',
  'storage',
  'messaging',
  'queue',
  'security',
  'http',
  'http-client',
  'i18n',
  'logging',
  'metrics',
  'tracing',
  'runtime',
]);

@Injectable()
export class ManifestService {
  private readonly logger = new Logger(ManifestService.name);

  /** Tìm đường dẫn gốc của project backend (nơi chứa project.manifest.json hoặc package.json) */
  public getBackendRoot(): string {
    // __dirname ở dist/apps/cli/services hoặc src/apps/cli/services
    let current = process.cwd();
    // Nếu chạy từ root repo, backend nằm trong backend/
    if (fsExistsSync(path.join(current, 'backend', 'project.manifest.json'))) {
      return path.join(current, 'backend');
    }
    // Nếu đang ở trong thư mục backend
    if (fsExistsSync(path.join(current, 'project.manifest.json'))) {
      return current;
    }
    // Fallback tìm ngược lên
    while (current !== path.dirname(current)) {
      if (fsExistsSync(path.join(current, 'project.manifest.json'))) {
        return current;
      }
      current = path.dirname(current);
    }
    return process.cwd();
  }

  /** Lấy đường dẫn tuyệt đối đến tệp project.manifest.json */
  public getProjectManifestPath(): string {
    return path.join(this.getBackendRoot(), 'project.manifest.json');
  }

  /** Lấy đường dẫn thư mục gốc chứa các core modules hoặc project modules */
  public getModulesRoot(type: 'core' | 'project'): string {
    const backendRoot = this.getBackendRoot();
    return type === 'core'
      ? path.join(backendRoot, 'src', 'modules')
      : path.join(backendRoot, 'src', 'project-modules');
  }

  /** Đọc và validate project.manifest.json */
  public async loadProjectManifest(): Promise<ProjectManifest> {
    const manifestPath = this.getProjectManifestPath();
    try {
      const content = await fs.readFile(manifestPath, 'utf8');
      const raw = JSON.parse(content) as unknown;
      return ProjectManifestSchema.parse(raw) as ProjectManifest;
    } catch (error) {
      this.logger.warn(`Could not read project manifest at ${manifestPath}: ${String(error)}`);
      // Fallback
      return {
        name: 'core-backend',
        version: '1.0.0',
        coreVersion: '1.0.0',
        enabledModules: [],
      };
    }
  }

  /** Lưu project.manifest.json */
  public async saveProjectManifest(manifest: ProjectManifest): Promise<void> {
    const manifestPath = this.getProjectManifestPath();
    const validated = ProjectManifestSchema.parse(manifest);
    await fs.writeFile(manifestPath, JSON.stringify(validated, null, 2) + '\n', 'utf8');
  }

  /** Đọc module.manifest.json từ một thư mục module */
  public async loadModuleManifest(
    moduleDir: string,
    defaultName: string,
    type: 'core' | 'project',
  ): Promise<{ manifest: ModuleManifest; hasFile: boolean }> {
    const manifestPath = path.join(moduleDir, 'module.manifest.json');
    try {
      const content = await fs.readFile(manifestPath, 'utf8');
      const raw = JSON.parse(content) as unknown;
      return {
        manifest: ModuleManifestSchema.parse(raw) as ModuleManifest,
        hasFile: true,
      };
    } catch {
      // Fallback cho module chưa có file manifest
      return {
        manifest: {
          name: defaultName,
          displayName: defaultName
            .split('-')
            .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
            .join(' '),
          version: '1.0.0',
          type,
          entryModule:
            defaultName
              .split('-')
              .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
              .join('') + 'Module',
          dependencies: [],
          permissions: [],
          database: { hasMigrations: false, tables: [] },
        },
        hasFile: false,
      };
    }
  }

  /** Quét toàn bộ module trong cả 2 thư mục modules và project-modules */
  public async discoverAllModules(): Promise<ModuleDiscoveryItem[]> {
    const projectManifest = await this.loadProjectManifest();
    const enabledSet = new Set(projectManifest.enabledModules);
    const result: ModuleDiscoveryItem[] = [];

    for (const type of ['core', 'project'] as const) {
      const dir = this.getModulesRoot(type);
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          const moduleDir = path.join(dir, entry.name);
          const { manifest, hasFile } = await this.loadModuleManifest(moduleDir, entry.name, type);
          result.push({
            name: entry.name,
            type,
            directory: moduleDir,
            manifest,
            isEnabled: enabledSet.has(entry.name),
            hasManifestFile: hasFile,
          });
        }
      } catch {
        // Thư mục chưa tồn tại (ví dụ project-modules trống)
      }
    }

    return result.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Giải quyết toàn bộ tập module bao gồm transitive dependencies (loại trừ infra packages). */
  public async resolveDependencyClosure(moduleNames: readonly string[]): Promise<{
    resolved: string[];
    unknown: string[];
  }> {
    const discovered = await this.discoverAllModules();
    const byName = new Map(discovered.map((m) => [m.name, m]));
    const visited = new Set<string>();
    const resolved: string[] = [];
    const unknown: string[] = [];

    const visit = (rawName: string): void => {
      const name = rawName.trim();
      if (!name || visited.has(name) || INFRASTRUCTURE_DEPENDENCY_NAMES.has(name)) {
        return;
      }
      const mod = byName.get(name);
      if (!mod) {
        if (!unknown.includes(name)) unknown.push(name);
        return;
      }
      visited.add(name);
      for (const dep of mod.manifest.dependencies ?? []) {
        visit(dep);
      }
      resolved.push(name);
    };

    for (const name of moduleNames) {
      visit(name);
    }

    return { resolved, unknown };
  }

  /** Thêm module vào danh sách enabledModules của project.manifest.json (hỗ trợ tự kéo dependencies) */
  public async enableModule(
    moduleName: string,
    options: { readonly withDeps?: boolean | undefined } = {},
  ): Promise<{
    success: boolean;
    message: string;
    addedModules?: string[];
    missingDependencies?: string[];
  }> {
    const modules = await this.discoverAllModules();
    const target = modules.find((m) => m.name === moduleName);

    if (!target) {
      return {
        success: false,
        message: `Module "${moduleName}" not found in modules/ or project-modules/.`,
      };
    }

    const projectManifest = await this.loadProjectManifest();
    const addedModules: string[] = [];

    if (options.withDeps) {
      const closure = await this.resolveDependencyClosure([moduleName]);
      for (const modName of closure.resolved) {
        if (!projectManifest.enabledModules.includes(modName)) {
          projectManifest.enabledModules.push(modName);
          addedModules.push(modName);
        }
      }
      if (addedModules.length === 0) {
        return {
          success: true,
          message: `Module "${moduleName}" and all its dependencies are already enabled in project.manifest.json.`,
          addedModules: [],
        };
      }
      await this.saveProjectManifest(projectManifest);
      return {
        success: true,
        message: `Enabled ${addedModules.length} module(s) including dependencies: ${addedModules.join(', ')}.`,
        addedModules,
      };
    }

    if (projectManifest.enabledModules.includes(moduleName)) {
      return {
        success: true,
        message: `Module "${moduleName}" is already enabled in project.manifest.json.`,
        addedModules: [],
      };
    }

    // Kiểm tra dependencies
    const missing: string[] = [];
    if (target.manifest.dependencies && target.manifest.dependencies.length > 0) {
      for (const dep of target.manifest.dependencies) {
        if (
          !projectManifest.enabledModules.includes(dep) &&
          !INFRASTRUCTURE_DEPENDENCY_NAMES.has(dep)
        ) {
          missing.push(dep);
        }
      }
    }

    projectManifest.enabledModules.push(moduleName);
    addedModules.push(moduleName);
    await this.saveProjectManifest(projectManifest);

    return {
      success: true,
      message: `Module "${moduleName}" has been successfully enabled in project.manifest.json.`,
      addedModules,
      ...(missing.length > 0 ? { missingDependencies: missing } : {}),
    };
  }

  /** Gỡ module khỏi danh sách enabledModules của project.manifest.json (kiểm tra dependents, hỗ trợ --cascade) */
  public async disableModule(
    moduleName: string,
    options: { readonly cascade?: boolean | undefined } = {},
  ): Promise<{
    success: boolean;
    message: string;
    removedModules?: string[];
    activeDependents?: string[];
  }> {
    const norm = moduleName.trim().toLowerCase();
    const lockedSet = new Set<string>(LOCKED_CORE_MODULES);
    if (lockedSet.has(norm)) {
      return {
        success: false,
        message: `Core module "${norm}" is locked and cannot be disabled.`,
      };
    }

    const modules = await this.discoverAllModules();
    const target = modules.find((m) => m.name === norm);
    if (!target) {
      return {
        success: false,
        message: `Module "${moduleName}" not found in modules/ or project-modules/.`,
      };
    }

    const projectManifest = await this.loadProjectManifest();
    const enabledSet = new Set(projectManifest.enabledModules.map((m) => m.trim().toLowerCase()));
    if (!enabledSet.has(norm)) {
      return {
        success: true,
        message: `Module "${norm}" is already disabled in project.manifest.json.`,
        removedModules: [],
      };
    }

    // Tìm các module đang bật phụ thuộc trực tiếp/bắc cầu vào norm
    const dependentsMap = new Map<string, string[]>();
    for (const mod of modules) {
      for (const dep of mod.manifest.dependencies ?? []) {
        const depNorm = dep.trim().toLowerCase();
        if (!depNorm || INFRASTRUCTURE_DEPENDENCY_NAMES.has(depNorm)) continue;
        const list = dependentsMap.get(depNorm) ?? [];
        list.push(mod.name);
        dependentsMap.set(depNorm, list);
      }
    }

    const activeDependents: string[] = [];
    const visited = new Set<string>();
    const queue = [...(dependentsMap.get(norm) ?? [])];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (visited.has(curr) || curr === norm) continue;
      visited.add(curr);
      if (enabledSet.has(curr)) {
        if (lockedSet.has(curr)) {
          return {
            success: false,
            message: `Cannot disable "${norm}" because locked core module "${curr}" depends on it.`,
            activeDependents: [curr],
          };
        }
        activeDependents.push(curr);
        for (const next of dependentsMap.get(curr) ?? []) {
          queue.push(next);
        }
      }
    }

    if (activeDependents.length > 0 && !options.cascade) {
      return {
        success: false,
        message: `Cannot disable "${norm}" because active module(s) depend on it: ${activeDependents.join(', ')}. Use --cascade to disable them together.`,
        activeDependents,
      };
    }

    const removeSet = new Set([norm, ...activeDependents]);
    const removedModules = projectManifest.enabledModules.filter((m) =>
      removeSet.has(m.trim().toLowerCase()),
    );
    projectManifest.enabledModules = projectManifest.enabledModules.filter(
      (m) => !removeSet.has(m.trim().toLowerCase()),
    );
    await this.saveProjectManifest(projectManifest);

    return {
      success: true,
      message: `Disabled ${removedModules.length} module(s) in project.manifest.json: ${removedModules.join(', ')}.`,
      removedModules,
    };
  }
}

/** Kiểm tra đồng bộ sự tồn tại của tệp hoặc thư mục trên đĩa */
function fsExistsSync(p: string): boolean {
  try {
    return existsSync(p);
  } catch {
    return false;
  }
}
