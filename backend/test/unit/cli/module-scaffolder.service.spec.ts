import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect, jest } from '@jest/globals';
import { ModuleManifestSchema } from '@packages/kernel/index.js';
import { ModuleScaffolderService } from '../../../src/apps/cli/services/module-scaffolder.service.js';
import { ManifestService } from '../../../src/apps/cli/services/manifest.service.js';

describe('ModuleScaffolderService', () => {
  const manifestService = new ManifestService();
  const scaffolder = new ModuleScaffolderService(manifestService);

  /** Kiểm thử hàm định dạng tên module dạng kebab thành camel, pascal, constant và title case */
  it('correctly formats names to camel, pascal, constant, title', () => {
    const names = scaffolder.formatNames('order-tracking');
    expect(names.kebab).toBe('order-tracking');
    expect(names.camel).toBe('orderTracking');
    expect(names.pascal).toBe('OrderTracking');
    expect(names.constant).toBe('ORDER_TRACKING');
    expect(names.title).toBe('Order Tracking');
  });

  /** Kiểm thử định dạng tên module chỉ gồm một từ đơn lẻ */
  it('handles single word module names', () => {
    const names = scaffolder.formatNames('billing');
    expect(names.kebab).toBe('billing');
    expect(names.camel).toBe('billing');
    expect(names.pascal).toBe('Billing');
    expect(names.constant).toBe('BILLING');
    expect(names.title).toBe('Billing');
  });

  describe('tạo module từ module mẫu', () => {
    let modulesRoot: string;
    beforeAll(async () => {
      modulesRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'module-create-'));
      jest.spyOn(manifestService, 'getModulesRoot').mockReturnValue(modulesRoot);
    });
    afterAll(() => fs.rm(modulesRoot, { recursive: true, force: true }));

    const readManifest = async (name: string) =>
      ModuleManifestSchema.parse(
        JSON.parse(await fs.readFile(path.join(modulesRoot, name, 'module.manifest.json'), 'utf8')),
      );

    it('có --with-db: đủ các file của module CRUD và không còn sót tên mẫu', async () => {
      const { createdFiles, targetDirectory } = await scaffolder.scaffold({
        name: 'customer-notes',
        withDb: true,
      });
      const migration = createdFiles.find((file) => file.startsWith('migrations/')) ?? '';
      const migrationTime = /^migrations\/(\d{13})-CreateCustomerNotesTable\.ts$/.exec(
        migration,
      )?.[1];
      expect(Number(migrationTime)).toBeGreaterThan(1_764_800_000_000);
      expect([...createdFiles].sort()).toEqual([
        'controllers/customer-notes.controller.ts',
        'customer-notes.module.ts',
        'entities/customer-notes.entity.ts',
        'index.ts',
        'locales/en/customer-notes.json',
        'locales/vi/customer-notes.json',
        'mappers/customer-notes.mapper.ts',
        migration,
        'module.manifest.json',
        'repositories/customer-notes.repository.ts',
        'requests/customer-notes.requests.ts',
        'responses/customer-notes.response.ts',
        'routes/customer-notes.routes.ts',
        'services/customer-notes.service.ts',
      ]);

      for (const file of createdFiles) {
        const content = await fs.readFile(path.join(targetDirectory, file), 'utf8');
        expect(content).not.toMatch(/sample.?orders|1700000000000/i);
      }
      expect(await fs.readFile(path.join(targetDirectory, migration), 'utf8')).toContain(
        `class CreateCustomerNotesTable${migrationTime} `,
      );
      expect(
        await fs.readFile(
          path.join(targetDirectory, 'controllers/customer-notes.controller.ts'),
          'utf8',
        ),
      ).toContain("@ModuleOwner('customer-notes')");
      expect(await readManifest('customer-notes')).toMatchObject({
        name: 'customer-notes',
        entryModule: 'CustomerNotesModule',
        permissions: [
          'customer-notes.read',
          'customer-notes.create',
          'customer-notes.update',
          'customer-notes.delete',
        ],
        database: { hasMigrations: true, tables: ['customer_notes'] },
      });
    });

    it('không có --with-db: chỉ có module và service trống', async () => {
      const { createdFiles } = await scaffolder.scaffold({ name: 'price-rules' });
      expect([...createdFiles].sort()).toEqual([
        'index.ts',
        'module.manifest.json',
        'price-rules.module.ts',
        'services/price-rules.service.ts',
      ]);
      expect((await readManifest('price-rules')).permissions).toEqual([]);
    });

    it('không ghi đè module đã có', async () => {
      await expect(scaffolder.scaffold({ name: 'price-rules' })).rejects.toThrow('already exists');
    });
  });
});
