import type { InfraCapabilityKey, ModuleStateSnapshot } from '@packages/kernel/index.js';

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
  readonly disabledReason: string | null;
  readonly dependencies: readonly string[];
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

export interface ModuleStatesListResult {
  readonly summary: {
    readonly total: number;
    readonly effectiveEnabled: number;
    readonly disabled: number;
    readonly locked: number;
  };
  readonly capabilities: readonly InfraCapabilityView[];
  readonly modules: readonly ModuleStateView[];
}

export interface ToggleModuleStateResult {
  readonly module: ModuleStateView;
  readonly affectedModules: readonly string[];
  readonly requiresRestart: boolean;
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
