import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ConflictAppException,
  ModuleStateRegistryService,
  NotFoundAppException,
  ServiceUnavailableAppException,
  resolveModuleFromApiPath,
} from '@packages/kernel/index.js';
import { ModuleEnabledGuard, MODULE_OWNER_KEY } from '@packages/http/index.js';
import { ModuleStatesService } from '@modules/settings/index.js';
import type { SystemModuleStateEntity } from '@modules/settings/entities/system-module-state.entity.js';
import type { SystemModuleStateRepository } from '@modules/settings/repositories/system-module-state.repository.js';

function createInMemoryStateRepo(): SystemModuleStateRepository {
  const store = new Map<string, SystemModuleStateEntity>();
  let seq = 1;

  return {
    findAllStates: async () => [...store.values()],
    findByTarget: async (targetType: 'module' | 'infra', targetKey: string) =>
      store.get(`${targetType}:${targetKey.trim().toLowerCase()}`) ?? null,
    upsertState: async (input: {
      targetType: 'module' | 'infra';
      targetKey: string;
      isEnabled: boolean;
      isLocked: boolean;
      disabledReason: string | null;
      updatedBy: number | null;
    }) => {
      const normKey = input.targetKey.trim().toLowerCase();
      const mapKey = `${input.targetType}:${normKey}`;
      const existing = store.get(mapKey);
      const now = new Date();
      const entity = {
        id: existing?.id ?? seq++,
        targetType: input.targetType,
        targetKey: normKey,
        isEnabled: input.isEnabled,
        isLocked: input.isLocked,
        disabledReason: input.isEnabled ? null : input.disabledReason,
        updatedBy: input.updatedBy,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
      } as SystemModuleStateEntity;
      store.set(mapKey, entity);
      return entity;
    },
  } as unknown as SystemModuleStateRepository;
}

function createHttpExecutionContext(url: string, explicitModule?: string): ExecutionContext {
  const handler = () => undefined;
  class DummyController {}
  if (explicitModule) {
    Reflect.defineMetadata(MODULE_OWNER_KEY, explicitModule, DummyController);
  }
  return {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => DummyController,
    switchToHttp: () => ({
      getRequest: () => ({ url, routeOptions: { url } }),
    }),
  } as unknown as ExecutionContext;
}

describe('ModuleStateRegistryService, ModuleStatesService & ModuleEnabledGuard', () => {
  let registry: ModuleStateRegistryService;
  let service: ModuleStatesService;

  beforeEach(async () => {
    registry = new ModuleStateRegistryService();
    registry.resetForTest();
    const repo = createInMemoryStateRepo();
    service = new ModuleStatesService(repo, registry);
    await service.onModuleInit();
  });

  afterEach(() => {
    service.onModuleDestroy();
    registry.resetForTest();
  });

  it('maps API paths cleanly to owning modules and returns null for unknown routes', () => {
    expect(resolveModuleFromApiPath('/api/v1/payments/transactions')).toBe('payments');
    expect(resolveModuleFromApiPath('/api/v1/ops/backups/policies')).toBe('backup-ops');
    expect(resolveModuleFromApiPath('/api/v1/ops/queues/system.events')).toBe('worker-ops');
    expect(resolveModuleFromApiPath('/api/v1/scim/v2/Users')).toBe('identity-provisioning');
    expect(resolveModuleFromApiPath('/api/v1/settings/modules')).toBe('settings');
    expect(resolveModuleFromApiPath('/api/v1/custom-fields/definitions')).toBe('custom-fields');
    expect(resolveModuleFromApiPath('/api/v1/api/v1/custom-fields/definitions')).toBe(
      'custom-fields',
    );
    expect(resolveModuleFromApiPath('/api/v1/test-rbac/admin-only')).toBeNull();
  });

  it('cascades redis disable to queue, runtime-agent, and log-stream effective states', () => {
    expect(registry.isInfraEnabled('redis')).toBe(true);
    expect(registry.isInfraEnabled('queue')).toBe(true);
    expect(registry.isInfraEnabled('runtime-agent')).toBe(true);
    expect(registry.isInfraEnabled('log-stream')).toBe(true);
    expect(registry.isInfraEnabled('storage')).toBe(true);

    registry.setInfraRuntimeEnabled('redis', false, 'Not needed');
    expect(registry.isInfraEnabled('redis')).toBe(false);
    expect(registry.isInfraEnabled('queue')).toBe(false);
    expect(registry.isInfraEnabled('runtime-agent')).toBe(false);
    expect(registry.isInfraEnabled('log-stream')).toBe(false);
    expect(registry.isInfraEnabled('storage')).toBe(true);
  });

  it('blocks disabling locked core modules', async () => {
    await expect(service.toggleModule('auth', { enabled: false })).rejects.toThrow(
      ConflictAppException,
    );
    await expect(service.toggleModule('settings', { enabled: false })).rejects.toThrow(
      ConflictAppException,
    );
  });

  it('rejects unknown module or infra keys', async () => {
    await expect(service.toggleModule('nonexistent-mod', { enabled: false })).rejects.toThrow(
      NotFoundAppException,
    );
    await expect(
      service.toggleInfraCapability('unknown-infra', { enabled: false }),
    ).rejects.toThrow(NotFoundAppException);
  });

  it('detects active dependents on disable and supports cascade disable + withDependencies enable', async () => {
    // workflows depends on approvals
    await expect(service.toggleModule('approvals', { enabled: false })).rejects.toThrow(
      ConflictAppException,
    );

    const disabledRes = await service.toggleModule('approvals', {
      enabled: false,
      cascade: true,
      reason: 'Unused approval engine',
    });
    expect(disabledRes.module.effectiveEnabled).toBe(false);
    expect(disabledRes.affectedModules).toContain('approvals');
    expect(disabledRes.affectedModules).toContain('workflows');
    expect(registry.isModuleEnabled('workflows')).toBe(false);

    // Re-enabling workflows requires approvals unless withDependencies: true
    await expect(service.toggleModule('workflows', { enabled: true })).rejects.toThrow(
      ConflictAppException,
    );

    const enabledRes = await service.toggleModule('workflows', {
      enabled: true,
      withDependencies: true,
    });
    expect(enabledRes.module.effectiveEnabled).toBe(true);
    expect(enabledRes.affectedModules).toContain('approvals');
    expect(enabledRes.affectedModules).toContain('workflows');
  });

  it('persists infra toggles and blocks enabling queue or dependent ops modules when redis is disabled', async () => {
    const res = await service.toggleInfraCapability('redis', {
      enabled: false,
      reason: 'Minimal mode',
    });
    expect(res.requiresRestart).toBe(true);
    expect(res.capability.runtimeEnabled).toBe(false);
    expect(res.capability.effectiveEnabled).toBe(false);

    await expect(service.toggleInfraCapability('queue', { enabled: true })).rejects.toThrow(
      ConflictAppException,
    );

    // Disable jobs-ops then try enabling while queue/redis disabled
    await service.toggleModule('jobs-ops', { enabled: false });
    await expect(service.toggleModule('jobs-ops', { enabled: true })).rejects.toThrow(
      ConflictAppException,
    );

    // Disable runtime-agent & log-stream blocked from enabling while redis is off
    await expect(service.toggleInfraCapability('runtime-agent', { enabled: true })).rejects.toThrow(
      ConflictAppException,
    );
    await expect(service.toggleInfraCapability('log-stream', { enabled: true })).rejects.toThrow(
      ConflictAppException,
    );

    // Disabling storage blocks enabling files and storage-ops
    await service.toggleInfraCapability('storage', { enabled: false, reason: 'No uploads' });
    await service.toggleModule('files', { enabled: false, cascade: true });
    await service.toggleModule('storage-ops', { enabled: false });
    await expect(service.toggleModule('files', { enabled: true })).rejects.toThrow(
      ConflictAppException,
    );
    await expect(service.toggleModule('storage-ops', { enabled: true })).rejects.toThrow(
      ConflictAppException,
    );
  });

  it('supports bulk toggling modules', async () => {
    const list = await service.bulkToggleModules({
      items: [
        { moduleName: 'inbound-webhooks', enabled: false, reason: 'No inbound webhooks' },
        { moduleName: 'calendar', enabled: false, reason: 'No calendar' },
      ],
    });
    const inbound = list.modules.find((m) => m.name === 'inbound-webhooks');
    const calendar = list.modules.find((m) => m.name === 'calendar');
    expect(inbound?.effectiveEnabled).toBe(false);
    expect(calendar?.effectiveEnabled).toBe(false);
  });

  it('ModuleEnabledGuard blocks disabled modules with 503 MODULE_DISABLED and allows locked/unknown routes', () => {
    const guard = new ModuleEnabledGuard(new Reflector(), registry);

    expect(guard.canActivate(createHttpExecutionContext('/api/v1/payments/orders'))).toBe(true);
    expect(guard.canActivate(createHttpExecutionContext('/api/v1/test-rbac/public'))).toBe(true);

    registry.setModuleRuntimeEnabled('payments', false, 'Disabled for test');
    expect(() => guard.canActivate(createHttpExecutionContext('/api/v1/payments/orders'))).toThrow(
      ServiceUnavailableAppException,
    );

    // Explicit @ModuleOwner overrides URL
    expect(() =>
      guard.canActivate(createHttpExecutionContext('/api/v1/custom/endpoint', 'payments')),
    ).toThrow(ServiceUnavailableAppException);

    // Locked core modules always pass
    expect(guard.canActivate(createHttpExecutionContext('/api/v1/auth/login'))).toBe(true);
  });
});
