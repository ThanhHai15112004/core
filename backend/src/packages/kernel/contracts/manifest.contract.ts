import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { safeJsonParse, safeJsonParseObject } from '../utils/json.util.js';
import type { CodeTypeManifestItem } from './code-lookup.contract.js';
import type {
  CustomFieldManifestItem,
  ExtensibleEntityManifestItem,
} from './custom-field.contract.js';
import type { FeatureFlagManifestItem } from './feature-flag.contract.js';
import type { MenuManifestItem } from './menu.contract.js';
import { LOCKED_CORE_MODULES } from './module-state.contract.js';
import type { ReportManifestItem } from './report.contract.js';
import type { SearchableEntityManifestItem } from './search.contract.js';
import type { SequenceManifestItem } from './sequence.contract.js';
import type { SettingGroupManifestItem, SettingManifestItem } from './setting-lookup.contract.js';
import type { ModuleDeprecationItem } from './versioning.contract.js';

export type ModuleType = 'core' | 'project';

export interface ModuleEventsManifest {
  published?: string[];
  subscribed?: string[];
}

export interface ModuleDatabaseManifest {
  hasMigrations?: boolean;
  tables?: string[];
}

export type ModuleOwnershipTier = 'critical' | 'core' | 'standard' | 'experimental';

export interface ModuleOwnershipManifest {
  team: string;
  primaryOwner?: string;
  reviewers?: string[];
  escalationChannel?: string;
  tier?: ModuleOwnershipTier;
}

export interface ModuleManifest {
  $schema?: string;
  name: string;
  displayName: string;
  version: string;
  compatibleCoreVersion?: string;
  peerModuleVersions?: Record<string, string>;
  changelogUrl?: string;
  deprecations?: ModuleDeprecationItem[];
  description?: string;
  type: ModuleType;
  category?: string;
  author?: string;
  ownership?: ModuleOwnershipManifest;
  entryModule: string;
  dependencies?: string[];
  /** Module dùng thêm nếu có; tắt nó thì module này vẫn chạy. */
  optionalDependencies?: string[];
  permissions?: string[];
  codeTypes?: CodeTypeManifestItem[];
  settingGroups?: SettingGroupManifestItem[];
  settings?: SettingManifestItem[];
  featureFlags?: FeatureFlagManifestItem[];
  sequences?: SequenceManifestItem[];
  menus?: MenuManifestItem[];
  reports?: ReportManifestItem[];
  searchableEntities?: SearchableEntityManifestItem[];
  extensibleEntities?: ExtensibleEntityManifestItem[];
  customFields?: CustomFieldManifestItem[];
  locales?: Record<string, unknown>[];
  timezones?: Record<string, unknown>[];
  translations?: Record<string, unknown>[];
  events?: ModuleEventsManifest;
  database?: ModuleDatabaseManifest;
}

export interface ProjectManifestSettings {
  defaultLocale?: string;
  supportedLocales?: string[];
}

export interface ProjectManifest {
  $schema?: string;
  name: string;
  version: string;
  coreVersion: string;
  releaseChannel?: 'stable' | 'rc' | 'lts';
  releaseCatalogPath?: string;
  description?: string;
  environment?: string;
  enabledModules: string[];
  moduleVersions?: Record<string, string>;
  settings?: ProjectManifestSettings;
}

/** Dự án tự chọn module bằng biến môi trường; để trống thì đọc `project.manifest.json` của backend. */
export interface ProjectModuleChoice {
  /** Tên module cách nhau bằng dấu phẩy (`CORE_ENABLED_MODULES`). */
  readonly enabledModules?: string | null;
  /** Đường dẫn file manifest riêng (`CORE_PROJECT_MANIFEST_PATH`). */
  readonly manifestPath?: string | null;
}

export interface DiscoveredModuleManifestEntry<T = Record<string, unknown>> {
  readonly moduleName: string;
  readonly directoryName: string;
  readonly manifestPath: string;
  readonly raw: T;
}

/**
 * Quét tập trung toàn bộ các tệp `module.manifest.json` trong `modules/*` và `project-modules/*`.
 * Dùng chung cho `discoverManifestCodeTypes()`, `discoverManifestSettings()`,
 * `discoverManifestFeatureFlags()`, `discoverManifestI18n()` và `RolesService` để tránh lặp code đọc filesystem.
 */
export function scanModuleManifests<T extends { name?: string } = ModuleManifest>(
  backendRoot?: string,
): DiscoveredModuleManifestEntry<T>[] {
  const results: DiscoveredModuleManifestEntry<T>[] = [];
  const candidateDirs = backendRoot
    ? [resolve(backendRoot, 'src/modules'), resolve(backendRoot, 'src/project-modules')]
    : [
        resolve(process.cwd(), 'src/modules'),
        resolve(process.cwd(), 'src/project-modules'),
        resolve(process.cwd(), 'backend/src/modules'),
        resolve(process.cwd(), 'backend/src/project-modules'),
      ];

  for (const baseDir of candidateDirs) {
    if (!existsSync(baseDir)) continue;
    try {
      const entries = readdirSync(baseDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const manifestPath = join(baseDir, entry.name, 'module.manifest.json');
        if (!existsSync(manifestPath)) continue;
        try {
          const raw = safeJsonParse<T | null>(readFileSync(manifestPath, 'utf8'), null);
          if (!raw) continue;
          const moduleName = (raw.name ?? entry.name).trim().toLowerCase();
          results.push({
            moduleName,
            directoryName: entry.name,
            manifestPath,
            raw,
          });
        } catch {
          // Ignore malformed manifest file
        }
      }
    } catch {
      // Ignore inaccessible directory
    }
  }

  return results;
}

/** Các vị trí có thể đặt file manifest của dự án, xếp theo thứ tự ưu tiên */
function projectManifestPaths(customPath?: string | null): string[] {
  return customPath
    ? [resolve(process.cwd(), customPath), resolve(process.cwd(), '..', customPath)]
    : [
        resolve(process.cwd(), 'project.manifest.json'),
        resolve(process.cwd(), 'backend/project.manifest.json'),
      ];
}

/** Tìm file manifest của dự án (file riêng hoặc file mặc định); không có thì trả về `null` */
export function findProjectManifestPath(customPath?: string | null): string | null {
  return projectManifestPaths(customPath).find((filePath) => existsSync(filePath)) ?? null;
}

/**
 * Đọc và parse `project.manifest.json` từ root backend hoặc thư mục hiện tại.
 * Trả về `null` nếu không tìm thấy hoặc file không hợp lệ.
 */
export function loadProjectManifest(customPath?: string | null): Partial<ProjectManifest> | null {
  for (const filePath of projectManifestPaths(customPath)) {
    if (!existsSync(filePath)) continue;
    try {
      const raw = safeJsonParseObject<Partial<ProjectManifest>>(readFileSync(filePath, 'utf8'));
      if (Object.keys(raw).length > 0) {
        return raw;
      }
    } catch {
      // Ignore malformed project manifest
    }
  }
  return null;
}

/** Viết thường, bỏ khoảng trắng, bỏ tên trống và tên trùng trong danh sách module */
export function normalizeModuleNames(names: readonly string[]): string[] {
  return [...new Set(names.map((name) => String(name).trim().toLowerCase()).filter(Boolean))];
}

/** Thêm phần còn thiếu cho danh sách module: module lõi và mọi module mà các module đã chọn cần tới */
export function addRequiredModules(chosenModules: readonly string[]): string[] {
  const dependenciesByModule = new Map(
    scanModuleManifests().map(({ moduleName, raw }) => [
      moduleName,
      normalizeModuleNames(raw.dependencies ?? []),
    ]),
  );
  const complete = new Set<string>();

  const add = (name: string): void => {
    if (complete.has(name)) return;
    complete.add(name);
    for (const dependency of dependenciesByModule.get(name) ?? []) {
      // Tên không có manifest là gói hạ tầng trong `packages/`, luôn có sẵn
      if (dependenciesByModule.has(dependency)) add(dependency);
    }
  };
  for (const name of [...chosenModules, ...LOCKED_CORE_MODULES]) add(name);
  return [...complete];
}

/**
 * Danh sách module dự án đã cài: lấy theo lựa chọn của dự án rồi thêm các module bắt buộc.
 * Dự án không chọn gì và cũng không có `project.manifest.json` thì coi như cài đủ mọi module.
 */
export function discoverInstalledModules(choice?: ProjectModuleChoice): string[] {
  const namesFromEnv = normalizeModuleNames((choice?.enabledModules ?? '').split(','));
  const chosenModules =
    namesFromEnv.length > 0
      ? namesFromEnv
      : loadProjectManifest(choice?.manifestPath)?.enabledModules;

  const installedModules = Array.isArray(chosenModules)
    ? addRequiredModules(normalizeModuleNames(chosenModules))
    : scanModuleManifests().map((entry) => entry.moduleName);
  return [...new Set(['core', ...installedModules])];
}
