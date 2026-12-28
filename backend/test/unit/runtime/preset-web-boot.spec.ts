import 'reflect-metadata';
import { beforeAll, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { applyPresetFlags, buildPreset } from '../../concerns/preset-boot.concern.js';

describe('Preset web: chỉ API + database', () => {
  beforeAll(() => applyPresetFlags('web'));

  it('worker báo một dòng rồi dừng, không nạp module nào', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { bootstrapWorker } = await import('@apps/worker/bootstrap/worker.bootstrap.js');
    const { NestFactory } = await import('@nestjs/core');
    const createApp = jest.spyOn(NestFactory, 'createApplicationContext');

    await expect(bootstrapWorker()).resolves.toBeUndefined();

    expect(createApp).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('QUEUE_ENABLED=false'));
    warn.mockRestore();
    createApp.mockRestore();
  });

  it('API dựng được, có module bán hàng, không có outbox và không kết nối hàng đợi', async () => {
    const modules = await buildPreset('api', 'web');

    expect(modules).toEqual(expect.arrayContaining(['PaymentsModule', 'FilesModule']));
    expect(modules).not.toContain('OutboxModule');
    expect(modules).not.toContain('SystemOpsModule');
    expect(modules).not.toContain('BullModule');
  }, 60_000);
});
