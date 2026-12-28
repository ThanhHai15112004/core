import { describe, beforeAll, afterAll, it, expect } from '@jest/globals';
import { defaultModuleStateRegistry } from '@packages/kernel/index.js';
import { SystemModuleStateRepository } from '@modules/settings/repositories/system-module-state.repository.js';
import { actingAs } from '../../../concerns/permission.concern.js';
import { createTestApp, type TestAppContext } from '../../../concerns/test-app.concern.js';

describe('Feature: Settings Module & Infra Toggles (/settings/modules)', () => {
  let context: TestAppContext;
  let adminHeaders: Record<string, string>;

  beforeAll(async () => {
    defaultModuleStateRegistry.resetForTest();
    context = await createTestApp();
    // Test không có database thật: coi như đã nối và lưu thành công
    Object.assign(context.moduleFixture.get(SystemModuleStateRepository, { strict: false }), {
      isReady: () => true,
      findAllStates: async () => [],
      saveStates: async () => undefined,
    });
    adminHeaders = actingAs(context.app, {
      roles: ['super_admin'],
      permissions: ['settings.read', 'settings.manage'],
    }).headers;
  });

  afterAll(async () => {
    defaultModuleStateRegistry.resetForTest();
    if (context) {
      await context.close();
    }
  });

  it('lists modules and infra capabilities via GET /settings/modules and /settings/modules/active', async () => {
    const res = await context.injectJson<{
      summary: { total: number; effectiveEnabled: number };
      capabilities: Array<{ key: string; effectiveEnabled: boolean }>;
      modules: Array<{ name: string; isLocked: boolean; effectiveEnabled: boolean }>;
    }>({
      method: 'GET',
      url: '/settings/modules',
      headers: adminHeaders,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.capabilities.map((c) => c.key)).toEqual(
      expect.arrayContaining(['redis', 'queue', 'metrics', 'tracing', 'cache']),
    );
    expect(res.body.data.modules.find((m) => m.name === 'auth')?.isLocked).toBe(true);

    const activeRes = await context.injectJson<{
      enabledModules: string[];
      capabilities: Record<string, boolean>;
    }>({
      method: 'GET',
      url: '/settings/modules/active',
      headers: adminHeaders,
    });
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.data.enabledModules).toContain('payments');
  });

  it('toggles a non-core module off (blocking its endpoints with 503 MODULE_DISABLED) and back on', async () => {
    // 1. Tắt phê duyệt: quy trình cần phê duyệt nên bị tắt theo
    const disableRes = await context.injectJson<{
      module: { name: string; effectiveEnabled: boolean };
      affectedModules: string[];
    }>({
      method: 'PATCH',
      url: '/settings/modules/approvals/toggle',
      headers: adminHeaders,
      payload: { enabled: false, cascade: true, reason: 'Approvals disabled in test' },
    });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.module.effectiveEnabled).toBe(false);
    expect(disableRes.body.data.affectedModules).toContain('workflows');

    // 2. Calling any workflows endpoint now returns 503 MODULE_DISABLED
    const blockedRes = await context.injectJson({
      method: 'GET',
      url: '/workflows/definitions',
      headers: adminHeaders,
    });
    expect(blockedRes.status).toBe(503);
    expect(blockedRes.body.error.code).toBe('MODULE_DISABLED');

    // 3. Locked module cannot be disabled
    const lockedRes = await context.injectJson({
      method: 'PATCH',
      url: '/settings/modules/auth/toggle',
      headers: adminHeaders,
      payload: { enabled: false },
    });
    expect(lockedRes.status).toBe(409);

    // 4. Bật lại quy trình thì phê duyệt được bật theo
    const enableRes = await context.injectJson<{
      module: { name: string; effectiveEnabled: boolean };
    }>({
      method: 'PATCH',
      url: '/settings/modules/workflows/toggle',
      headers: adminHeaders,
      payload: { enabled: true, withDependencies: true },
    });
    expect(enableRes.status).toBe(200);
    expect(enableRes.body.data.module.effectiveEnabled).toBe(true);
  });

  it('toggles metrics infra capability at runtime and enforces METRICS_DISABLED on /metrics', async () => {
    const offRes = await context.injectJson<{
      capability: { key: string; runtimeEnabled: boolean; effectiveEnabled: boolean };
    }>({
      method: 'PATCH',
      url: '/settings/modules/infra/metrics/toggle',
      headers: adminHeaders,
      payload: { enabled: false, reason: 'No Prometheus needed' },
    });
    expect(offRes.status).toBe(200);
    expect(offRes.body.data.capability.effectiveEnabled).toBe(false);

    const scrapeDisabled = await context.injectJson({
      method: 'GET',
      url: '/metrics',
    });
    expect(scrapeDisabled.status).toBe(503);
    expect(scrapeDisabled.body.error.code).toBe('METRICS_DISABLED');

    const onRes = await context.injectJson<{
      capability: { key: string; effectiveEnabled: boolean };
    }>({
      method: 'PATCH',
      url: '/settings/modules/infra/metrics/toggle',
      headers: adminHeaders,
      payload: { enabled: true },
    });
    expect(onRes.status).toBe(200);
    expect(onRes.body.data.capability.effectiveEnabled).toBe(true);
  });
});
