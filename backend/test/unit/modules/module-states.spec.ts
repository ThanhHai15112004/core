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
import type { CacheInvalidationService } from '@packages/cache/index.js';
import type { DatabaseConnectionService } from '@packages/database/index.js';
import { ModuleEnabledGuard, MODULE_OWNER_KEY } from '@packages/http/index.js';
import { ModuleStatesService } from '@modules/settings/index.js';
import type { SystemModuleStateEntity } from '@modules/settings/entities/system-module-state.entity.js';
import type {
  ModuleStateToSave,
  SystemModuleStateRepository,
} from '@modules/settings/repositories/system-module-state.repository.js';

function createInMemoryStateRepo(): SystemModuleStateRepository {
  const store = new Map<string, SystemModuleStateEntity>();
  let seq = 1;

  return {
    findAllStates: async () => [...store.values()],
    findByTarget: async (targetType: 'module' | 'infra', targetKey: string) =>
      store.get(`${targetType}:${targetKey.trim().toLowerCase()}`) ?? null,
    isReady: () => true,
    saveStates: async (states: readonly ModuleStateToSave[]) => {
      for (const state of states) {
        const key = `${state.targetType}:${state.targetKey}`;
        const now = new Date();
        store.set(key, {
          id: store.get(key)?.id ?? seq++,
          createdAt: now,
          ...state,
          updatedAt: now,
        } as SystemModuleStateEntity);
      }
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

  it('nhớ module đã tắt sau khi khởi động lại, dù database nối xong muộn hơn lúc khởi động', async () => {
    const savedStates = createInMemoryStateRepo();
    await new ModuleStatesService(savedStates, registry).toggleModule('calendar', {
      enabled: false,
      reason: 'Không dùng lịch',
    });

    // Khởi động lại: lúc onModuleInit database chưa nối nên chưa đọc được gì.
    let databaseReady = false;
    let reloadWhenConnected: () => Promise<unknown> = async () => undefined;
    const slowDatabase = {
      onConnected: (_name: string, reload: () => Promise<unknown>) => {
        reloadWhenConnected = reload;
      },
    } as unknown as DatabaseConnectionService;
    const newRegistry = new ModuleStateRegistryService();
    const restarted = new ModuleStatesService(
      { ...savedStates, isReady: () => databaseReady } as SystemModuleStateRepository,
      newRegistry,
      null,
      null,
      null,
      null,
      null,
      slowDatabase,
    );
    await restarted.onModuleInit();
    expect(newRegistry.isModuleEnabled('calendar')).toBe(true);

    databaseReady = true;
    await reloadWhenConnected();
    expect(newRegistry.isModuleEnabled('calendar')).toBe(false);
    restarted.onModuleDestroy();
  });

  it('báo lỗi và giữ nguyên trạng thái khi không lưu được xuống database', async () => {
    const notConnected = { ...createInMemoryStateRepo(), isReady: () => false };
    const offline = new ModuleStatesService(notConnected as SystemModuleStateRepository, registry);
    await expect(offline.toggleModule('calendar', { enabled: false })).rejects.toThrow(
      ServiceUnavailableAppException,
    );
    expect(registry.isModuleEnabled('calendar')).toBe(true);
  });

  it('tắt/bật cả nhóm giám sát bằng một thao tác', async () => {
    const off = await service.toggleModuleGroup('monitoring', { enabled: false, cascade: true });
    expect(off.group).toMatchObject({ key: 'monitoring', enabledCount: 0, isEnabled: false });
    expect(off.affectedModules).toEqual(
      expect.arrayContaining(['system-ops', 'metrics-ops', 'logs-ops', 'worker-ops']),
    );
    expect(registry.isModuleEnabled('users')).toBe(true);

    // Hàng đợi đang tắt: các module cần hàng đợi được bỏ qua, phần còn lại vẫn bật.
    registry.setInfraRuntimeEnabled('queue', false);
    const on = await service.toggleModuleGroup('monitoring', { enabled: true });
    expect(on.skippedModules).toEqual(expect.arrayContaining(['worker-ops', 'jobs-ops']));
    expect(registry.isModuleEnabled('system-ops')).toBe(true);
    expect(registry.isModuleEnabled('worker-ops')).toBe(false);
  });

  it('tắt nhiều module mà vướng một cái thì không đổi cái nào', async () => {
    await expect(
      service.bulkToggleModules({
        items: [
          { moduleName: 'calendar', enabled: false },
          { moduleName: 'approvals', enabled: false },
        ],
      }),
    ).rejects.toThrow(ConflictAppException);
    expect(registry.isModuleEnabled('calendar')).toBe(true);
  });

  it('cảnh báo khi module lõi đang cần module sắp tắt', async () => {
    await expect(
      service.toggleModule('machine-identities', { enabled: false }),
    ).rejects.toMatchObject({
      code: 'MODULE_HAS_ACTIVE_DEPENDENTS',
      details: [expect.objectContaining({ lockedDependents: ['auth'] })],
    });
    const result = await service.toggleModule('machine-identities', {
      enabled: false,
      cascade: true,
    });
    expect(result.lockedDependents).toEqual(['auth']);
    expect(result.affectedModules).toEqual(['machine-identities']);
  });

  it('không cho tắt sessions, credentials, mfa; outbox và idempotency bị khóa khi đã cài', async () => {
    for (const name of ['sessions', 'credentials', 'mfa', 'outbox', 'idempotency']) {
      await expect(service.toggleModule(name, { enabled: false, cascade: true })).rejects.toThrow(
        ConflictAppException,
      );
    }
    registry.setBootEnabledModules(['calendar']);
    expect(registry.isModuleEnabled('outbox')).toBe(false);
    await expect(service.toggleModule('payments', { enabled: true })).rejects.toMatchObject({
      code: 'MODULE_NOT_INSTALLED',
    });
  });

  it('tắt Redis: gửi tin cho tiến trình khác trước khi áp dụng', async () => {
    const redisWasOnWhenSending: boolean[] = [];
    const cacheInvalidation = {
      subscribe: () => () => undefined,
      publish: async () => {
        redisWasOnWhenSending.push(registry.isInfraEnabled('redis'));
      },
    } as unknown as CacheInvalidationService;
    const withBroadcast = new ModuleStatesService(
      createInMemoryStateRepo(),
      registry,
      null,
      null,
      null,
      null,
      cacheInvalidation,
    );
    await withBroadcast.toggleInfraCapability('redis', { enabled: false });
    expect(redisWasOnWhenSending).toEqual([true]);
    expect(registry.isInfraEnabled('redis')).toBe(false);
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
