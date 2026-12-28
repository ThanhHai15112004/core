import { z } from 'zod';
import { INFRA_CAPABILITY_KEYS, MODULE_GROUP_KEYS } from '@packages/kernel/index.js';

export const moduleNameParamSchema = z.object({
  moduleName: z.string().trim().min(1).max(64),
});

export const moduleGroupParamSchema = z.object({
  groupKey: z.enum(MODULE_GROUP_KEYS),
});

export const infraKeyParamSchema = z.object({
  key: z.enum(INFRA_CAPABILITY_KEYS),
});

export const toggleModuleStateSchema = z.object({
  enabled: z.boolean(),
  reason: z.string().trim().max(255).optional(),
  cascade: z.boolean().optional(),
  withDependencies: z.boolean().optional(),
});

export const bulkToggleModuleStatesSchema = z.object({
  items: z
    .array(
      z.object({
        moduleName: z.string().trim().min(1).max(64),
        enabled: z.boolean(),
        reason: z.string().trim().max(255).optional(),
      }),
    )
    .min(1)
    .max(100),
  cascade: z.boolean().optional(),
  withDependencies: z.boolean().optional(),
});

export const toggleInfraCapabilitySchema = z.object({
  enabled: z.boolean(),
  reason: z.string().trim().max(255).optional(),
});

export type ToggleModuleStateRequest = z.infer<typeof toggleModuleStateSchema>;
export type BulkToggleModuleStatesRequest = z.infer<typeof bulkToggleModuleStatesSchema>;
export type ToggleInfraCapabilityRequest = z.infer<typeof toggleInfraCapabilitySchema>;
