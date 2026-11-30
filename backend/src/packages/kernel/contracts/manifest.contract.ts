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

/**
 * Đọc và parse `project.manifest.json` từ root backend hoặc thư mục hiện tại.
 * Trả về `null` nếu không tìm thấy hoặc file không hợp lệ.
 */
export function loadProjectManifest(): Partial<ProjectManifest> | null {
  const candidateFiles = [
    resolve(process.cwd(), 'project.manifest.json'),
    resolve(process.cwd(), 'backend/project.manifest.json'),
  ];

  for (const filePath of candidateFiles) {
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

/**
 * Đọc danh sách các module đã được cài đặt và kích hoạt từ `project.manifest.json`.
 * Nếu không tìm thấy `project.manifest.json`, fallback về danh sách module quét được từ `scanModuleManifests()`.
 */
export function discoverInstalledModules(): string[] {
  const installedSet = new Set<string>(['core']);
  const raw = loadProjectManifest();

  if (raw && Array.isArray(raw.enabledModules)) {
    for (const mod of raw.enabledModules) {
      if (typeof mod === 'string' && mod.trim().length > 0) {
        installedSet.add(mod.trim().toLowerCase());
      }
    }
    return Array.from(installedSet);
  }

  for (const entry of scanModuleManifests()) {
    installedSet.add(entry.moduleName);
  }
  return Array.from(installedSet);
}
