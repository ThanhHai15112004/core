import { z } from 'zod';
import { INFRA_CAPABILITY_KEYS, MODULE_GROUP_KEYS } from '@packages/kernel/index.js';

export const infraCapabilityKeySchema = z.enum(INFRA_CAPABILITY_KEYS);

export const moduleStateViewResponseSchema = z.object({
  name: z.string(),
  displayName: z.string(),
  version: z.string(),
  type: z.enum(['core', 'project']),
  category: z.string(),
  description: z.string().nullable(),
  bootEnabled: z.boolean(),
  runtimeEnabled: z.boolean(),
  effectiveEnabled: z.boolean(),
  isLocked: z.boolean(),
  requiresRestart: z.boolean(),
  notInstalled: z.boolean(),
  disabledReason: z.string().nullable(),
  dependencies: z.array(z.string()),
  optionalDependencies: z.array(z.string()),
  dependents: z.array(z.string()),
  missingInfra: z.array(infraCapabilityKeySchema),
  updatedAt: z.string().nullable(),
});

export const infraCapabilityViewResponseSchema = z.object({
  key: infraCapabilityKeySchema,
  bootEnabled: z.boolean(),
  runtimeEnabled: z.boolean(),
  effectiveEnabled: z.boolean(),
  requiresRestart: z.boolean(),
  disabledReason: z.string().nullable(),
  dependents: z.array(z.string()),
  updatedAt: z.string().nullable(),
});

export const moduleGroupViewResponseSchema = z.object({
  key: z.enum(MODULE_GROUP_KEYS),
  modules: z.array(z.string()),
  enabledCount: z.number(),
  isEnabled: z.boolean(),
});

export const moduleStatesListResponseSchema = z.object({
  summary: z.object({
    total: z.number(),
    effectiveEnabled: z.number(),
    disabled: z.number(),
    locked: z.number(),
  }),
  capabilities: z.array(infraCapabilityViewResponseSchema),
  modules: z.array(moduleStateViewResponseSchema),
  groups: z.array(moduleGroupViewResponseSchema),
});

export const activeModulesSnapshotResponseSchema = z.object({
  enabledModules: z.array(z.string()),
  capabilities: z.record(infraCapabilityKeySchema, z.boolean()),
});

export const toggleModuleStateResponseSchema = z.object({
  module: moduleStateViewResponseSchema,
  affectedModules: z.array(z.string()),
  lockedDependents: z.array(z.string()),
  requiresRestart: z.boolean(),
});

export const toggleModuleGroupResponseSchema = z.object({
  group: moduleGroupViewResponseSchema,
  affectedModules: z.array(z.string()),
  lockedDependents: z.array(z.string()),
  skippedModules: z.array(z.string()),
});

export const toggleInfraCapabilityResponseSchema = z.object({
  capability: infraCapabilityViewResponseSchema,
  requiresRestart: z.boolean(),
});
