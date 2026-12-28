import {
  type InfraCapabilityKey,
  MODULE_INFRA_REQUIREMENTS,
  scanModuleManifests,
} from '@packages/kernel/index.js';

/** Gói hạ tầng trong `packages/`, không phải module nên không tính là phụ thuộc giữa các module. */
const INFRA_PACKAGES = new Set([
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

export interface ModuleInfo {
  readonly name: string;
  readonly displayName: string;
  readonly version: string;
  readonly type: 'core' | 'project';
  readonly category: string;
  readonly description: string | null;
  /** Module bắt buộc phải bật thì module này mới chạy được. */
  readonly dependencies: readonly string[];
  /** Module này có dùng thêm nếu đang bật, tắt đi vẫn chạy được. */
  readonly optionalDependencies: readonly string[];
}

export interface ModuleMap {
  readonly modules: ReadonlyMap<string, ModuleInfo>;
  /** Tên module → các module đang cần nó. */
  readonly dependents: ReadonlyMap<string, readonly string[]>;
}

type ModuleCheck = (moduleName: string) => boolean;

export interface ActiveDependents {
  /** Module sẽ phải tắt theo. */
  readonly toTurnOff: readonly string[];
  /** Module lõi đang cần nó: không tắt theo được, một số chức năng trong đó sẽ ngừng chạy. */
  readonly locked: readonly string[];
}

/** Đọc khai báo của mọi module để biết module nào cần module nào, và ngược lại ai đang cần nó */
export function readModuleMap(): ModuleMap {
  const modules = new Map<string, ModuleInfo>();
  for (const { moduleName, raw } of scanModuleManifests()) {
    const name = moduleName.trim().toLowerCase();
    modules.set(name, {
      name,
      displayName: raw.displayName?.trim() || name,
      version: raw.version?.trim() || '1.0.0',
      type: raw.type === 'project' ? 'project' : 'core',
      category: raw.category?.trim() || 'general',
      description: raw.description?.trim() || null,
      dependencies: cleanModuleNames(raw.dependencies, name),
      optionalDependencies: cleanModuleNames(raw.optionalDependencies, name),
    });
  }

  const dependents = new Map<string, string[]>();
  for (const { name, dependencies } of modules.values()) {
    for (const dependency of dependencies) {
      dependents.set(dependency, [...(dependents.get(dependency) ?? []), name].sort());
    }
  }
  return { modules, dependents };
}

/** Chuẩn hóa danh sách phụ thuộc trong khai báo: bỏ gói hạ tầng và bỏ chính nó */
function cleanModuleNames(names: readonly string[] | undefined, self: string): string[] {
  return (names ?? [])
    .map((name) => String(name).trim().toLowerCase())
    .filter((name) => name && name !== self && !INFRA_PACKAGES.has(name));
}

/** Tìm mọi module đang bật bị ảnh hưởng nếu tắt module này, kể cả phụ thuộc gián tiếp */
export function findActiveDependents(
  moduleName: string,
  { dependents }: ModuleMap,
  isOn: ModuleCheck,
  isLocked: ModuleCheck,
): ActiveDependents {
  const toTurnOff = new Set<string>();
  const locked = new Set<string>();
  const waiting = [...(dependents.get(moduleName) ?? [])];
  while (waiting.length > 0) {
    const current = waiting.shift()!;
    if (current === moduleName || toTurnOff.has(current) || !isOn(current)) continue;
    if (isLocked(current)) {
      locked.add(current);
      continue;
    }
    toTurnOff.add(current);
    waiting.push(...(dependents.get(current) ?? []));
  }
  return { toTurnOff: [...toTurnOff].sort(), locked: [...locked].sort() };
}

/** Tìm các module đang tắt cần bật trước thì module này mới chạy được, xếp theo thứ tự bật */
export function findDisabledDependencies(
  moduleName: string,
  { modules }: ModuleMap,
  isOn: ModuleCheck,
): string[] {
  const visited = new Set<string>([moduleName]);
  const needed: string[] = [];

  const visit = (name: string): void => {
    for (const dependency of modules.get(name)?.dependencies ?? []) {
      if (visited.has(dependency)) continue;
      visited.add(dependency);
      visit(dependency);
      if (!isOn(dependency)) needed.push(dependency);
    }
  };
  visit(moduleName);
  return needed;
}

/** Tìm các hạ tầng (Redis, hàng đợi…) mà module cần nhưng hiện đang tắt */
export function findMissingInfra(
  moduleName: string,
  isInfraOn: (key: InfraCapabilityKey) => boolean,
): InfraCapabilityKey[] {
  return (MODULE_INFRA_REQUIREMENTS[moduleName] ?? []).filter((key) => !isInfraOn(key));
}
