import { beforeAll, describe, it, expect } from '@jest/globals';
import { CoreConfigService } from '@packages/config/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import type { RuntimeEvent, RuntimeHeartbeat } from '@packages/runtime/index.js';
import { RuntimesService } from '@modules/runtimes/services/runtimes.service.js';
import type { RuntimeStoreService } from '@modules/runtimes/services/runtime-store.service.js';
import { applyTestEnv } from '../../fixtures/env.fixture.js';

describe('RuntimesService — dịch stopReason và xử lý exitCode trong sự kiện stopped', () => {
  let config: CoreConfigService;
  let i18n: CoreI18nService;

  beforeAll(() => {
    applyTestEnv();
    config = new CoreConfigService();
    i18n = new CoreI18nService();
  });

  function makeService(events: RuntimeEvent[]) {
    const store = {
      isAvailable: () => true,
      events: async () => events,
      heartbeats: async () => new Map<string, RuntimeHeartbeat>(),
      cliHistory: async () => [],
    } as unknown as RuntimeStoreService;
    return new RuntimesService(store, config, i18n);
  }

  it('không lộ raw key runtime.stopReason.* hay placeholder {exitCode}', async () => {
    // RuntimeStoreService.events() trả về mới nhất trước (newest-first)
    const events: RuntimeEvent[] = [
      {
        id: 'ev-4',
        runtime: 'worker',
        type: 'started',
        at: '2026-12-03T07:11:00.000Z',
        data: {},
      },
      {
        id: 'ev-3',
        runtime: 'worker',
        type: 'stopped',
        at: '2026-12-03T07:10:00.000Z',
        data: { reason: 'CUSTOM_UNKNOWN_CODE', exitCode: 1 },
      },
      {
        id: 'ev-2',
        runtime: 'worker',
        type: 'stopped',
        at: '2026-12-03T07:05:00.000Z',
        data: { reason: 'graceful_shutdown', exitCode: 0, uptimeSec: 200 },
      },
      {
        id: 'ev-1',
        runtime: 'worker',
        type: 'stopped',
        at: '2026-12-03T07:00:00.000Z',
        data: { reason: 'SIGTERM', uptimeSec: 120 },
      },
    ];

    const service = makeService(events);
    const out = await service.getEvents('worker', 10);
    const byId = Object.fromEntries(out.map((e) => [e.id, e]));

    expect(byId['ev-1']?.message).not.toContain('runtime.stopReason.');
    expect(byId['ev-1']?.message).not.toContain('{exitCode}');
    expect(byId['ev-1']?.message).toContain('SIGTERM');

    expect(byId['ev-2']?.message).not.toContain('runtime.stopReason.');
    expect(byId['ev-2']?.message).toContain('0');

    expect(byId['ev-3']?.message).not.toContain('runtime.stopReason.');
    expect(byId['ev-3']?.message).toContain('CUSTOM_UNKNOWN_CODE');

    const detail = await service.getDetail('worker');
    expect(detail.restartHistory[0]?.reason).toBe('CUSTOM_UNKNOWN_CODE');
  });
});
