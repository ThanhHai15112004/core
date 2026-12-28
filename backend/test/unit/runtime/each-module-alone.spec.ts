import 'reflect-metadata';
import { beforeAll, describe, expect, it } from '@jest/globals';
import { addRequiredModules, scanModuleManifests } from '@packages/kernel/index.js';
import { applyPresetFlags, buildWithModules } from '../../concerns/preset-boot.concern.js';

const MANIFESTS = scanModuleManifests();
const ALL_MODULES = MANIFESTS.map((entry) => entry.moduleName);

/** data-governance cố ý nạp thêm các module này để xóa đủ dữ liệu cá nhân khi có yêu cầu */
const LOADED_TO_ERASE_PERSONAL_DATA = [
  'audit',
  'custom-fields',
  'exports',
  'federated-identity',
  'files',
  'identity-provisioning',
  'notification-delivery',
  'notifications',
  'privileged-access',
];

/** Tên các module được nạp dù dự án không chọn và không module đã chọn nào bắt buộc cần */
function findUnchosenModules(chosenModule: string, loadedClassNames: readonly string[]): string[] {
  const expectedModules = addRequiredModules([chosenModule]);
  return MANIFESTS.filter((entry) => loadedClassNames.includes(entry.raw.entryModule ?? ''))
    .map((entry) => entry.moduleName)
    .filter((name) => !expectedModules.includes(name))
    .sort();
}

describe('Dự án chỉ chọn một module', () => {
  beforeAll(() => applyPresetFlags('web-worker'));

  it.each(ALL_MODULES)(
    '%s: API và worker dựng được và chỉ nạp module bắt buộc đi kèm',
    async (moduleName) => {
      const allowedExtras = moduleName === 'data-governance' ? LOADED_TO_ERASE_PERSONAL_DATA : [];

      const loadedByApi = await buildWithModules('api', [moduleName]);
      expect(loadedByApi).toContain('SelectiveApiModule');
      expect(findUnchosenModules(moduleName, loadedByApi)).toEqual(allowedExtras);

      const loadedByWorker = await buildWithModules('worker', [moduleName]);
      expect(loadedByWorker).toContain('SelectiveWorkerModule');
      expect(findUnchosenModules(moduleName, loadedByWorker)).toEqual(allowedExtras);
    },
    60_000,
  );
});
