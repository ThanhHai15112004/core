import 'reflect-metadata';
import { beforeAll, describe, expect, it } from '@jest/globals';
import type { ProjectPresetName } from '@apps/cli/services/project-scaffolder.service.js';
import { applyPresetFlags, buildPreset } from '../../concerns/preset-boot.concern.js';

const PRESETS_WITH_WORKER: ProjectPresetName[] = ['web-worker', 'minimal', 'admin-sample', 'pilot'];

describe('Các preset có worker', () => {
  beforeAll(() => applyPresetFlags('web-worker'));

  it.each(PRESETS_WITH_WORKER)(
    'preset %s: API và worker đều dựng được',
    async (presetName) => {
      const apiModules = await buildPreset('api', presetName);
      expect(apiModules).toEqual(expect.arrayContaining(['UsersModule', 'AuthModule']));

      const workerModules = await buildPreset('worker', presetName);
      expect(workerModules).toContain('BullModule');
      expect(workerModules.includes('OutboxModule')).toBe(presetName === 'web-worker');
    },
    60_000,
  );
});
