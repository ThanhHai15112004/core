import type {
  InfraCapabilityKey,
  ModuleGroupKey,
  ModuleStateSnapshot,
} from '@packages/kernel/index.js';

export const MODULE_STATES_PUBLIC_SERVICE = Symbol('MODULE_STATES_PUBLIC_SERVICE');

export interface ModuleStateView {
  readonly name: string;
  readonly displayName: string;
  readonly version: string;
  readonly type: 'core' | 'project';
  readonly category: string;
  readonly description: string | null;
  readonly bootEnabled: boolean;
  readonly runtimeEnabled: boolean;
  readonly effectiveEnabled: boolean;
  readonly isLocked: boolean;
  readonly requiresRestart: boolean;
  /** Module chưa được cài: phải thêm vào project.manifest.json rồi khởi động lại mới bật được. */
  readonly notInstalled: boolean;
  readonly disabledReason: string | null;
  readonly dependencies: readonly string[];
  readonly optionalDependencies: readonly string[];
  readonly dependents: readonly string[];
  readonly missingInfra: readonly InfraCapabilityKey[];
  readonly updatedAt: string | null;
}

export interface InfraCapabilityView {
  readonly key: InfraCapabilityKey;
  readonly bootEnabled: boolean;
  readonly runtimeEnabled: boolean;
  readonly effectiveEnabled: boolean;
  readonly requiresRestart: boolean;
  readonly disabledReason: string | null;
  readonly dependents: readonly string[];
  readonly updatedAt: string | null;
}

/** Một nhóm module bật/tắt chung bằng một công tắc. */
export interface ModuleGroupView {
  readonly key: ModuleGroupKey;
  /** Các module trong nhóm mà dự án có cài. */
  readonly modules: readonly string[];
  readonly enabledCount: number;
  /** Nhóm còn ít nhất một module đang bật. */
  readonly isEnabled: boolean;
}

export interface ModuleStatesListResult {
  readonly summary: {
    readonly total: number;
    readonly effectiveEnabled: number;
    readonly disabled: number;
    readonly locked: number;
  };
  readonly capabilities: readonly InfraCapabilityView[];
  readonly modules: readonly ModuleStateView[];
  readonly groups: readonly ModuleGroupView[];
}

export interface ToggleModuleStateResult {
  readonly module: ModuleStateView;
  readonly affectedModules: readonly string[];
  /** Module lõi vẫn chạy nhưng có chức năng cần module vừa tắt. */
  readonly lockedDependents: readonly string[];
  readonly requiresRestart: boolean;
}

export interface ToggleModuleGroupResult {
  readonly group: ModuleGroupView;
  readonly affectedModules: readonly string[];
  readonly lockedDependents: readonly string[];
  /** Module trong nhóm chưa bật được vì hạ tầng nó cần đang tắt. */
  readonly skippedModules: readonly string[];
}

export interface ToggleInfraCapabilityResult {
  readonly capability: InfraCapabilityView;
  readonly requiresRestart: boolean;
}

export type ActiveModulesSnapshot = ModuleStateSnapshot;

export interface IModuleStatesPublicService {
  listModuleStates(): Promise<ModuleStatesListResult>;
  getActiveModulesSnapshot(): Promise<ActiveModulesSnapshot>;
  isModuleEnabled(moduleName: string): boolean;
  isInfraEnabled(key: InfraCapabilityKey): boolean;
}
