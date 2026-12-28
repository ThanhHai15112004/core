import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { resolveModuleFromApiPath } from '@packages/kernel/index.js';
import { MODULE_OWNER_KEY } from '../../../src/packages/http/decorators/module-owner.decorator.js';

/** Liệt kê mọi file controller trong src/modules và src/project-modules */
function findControllerFiles(): string[] {
  return ['src/modules', 'src/project-modules'].flatMap((root) =>
    readdirSync(resolve(process.cwd(), root), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.controller.ts'))
      .map((file) => join(process.cwd(), root, file)),
  );
}

/** Ghép tiền tố controller và đường dẫn của hàm thành URL như lúc chạy thật */
function toUrl(prefix: string, path: string): string {
  return `/${prefix}/${path}`.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
}

/** Tìm các URL trong một controller mà công tắc module không nhận ra là của module nào */
function findUnownedUrls(controller: new (...args: never[]) => unknown): string[] {
  const prefix = String(Reflect.getMetadata('path', controller));
  const prototype = controller.prototype as Record<string, unknown>;
  return Object.getOwnPropertyNames(prototype).flatMap((name) => {
    const handler = Object.getOwnPropertyDescriptor(prototype, name)?.value as unknown;
    if (name === 'constructor' || typeof handler !== 'function') return [];
    const path = Reflect.getMetadata('path', handler) as string | string[] | undefined;
    if (path === undefined) return [];
    const owner =
      Reflect.getMetadata(MODULE_OWNER_KEY, handler) ??
      Reflect.getMetadata(MODULE_OWNER_KEY, controller);
    if (owner) return [];
    return [path]
      .flat()
      .map((item) => toUrl(prefix, item))
      .filter((url) => !resolveModuleFromApiPath(`/api/v1${url}`));
  });
}

describe('Chủ sở hữu của các đường dẫn API', () => {
  /** Đường dẫn không có chủ thì tắt module rồi API vẫn chạy */
  it('mọi controller của module đều thuộc về một module', async () => {
    const unowned: string[] = [];
    let controllerCount = 0;
    for (const file of findControllerFiles()) {
      const exported = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
      for (const value of Object.values(exported)) {
        if (typeof value !== 'function' || !Reflect.hasMetadata('path', value)) continue;
        controllerCount += 1;
        unowned.push(...findUnownedUrls(value as new (...args: never[]) => unknown));
      }
    }
    expect(controllerCount).toBeGreaterThan(50);
    expect(unowned).toEqual([]);
  }, 120_000);
});
