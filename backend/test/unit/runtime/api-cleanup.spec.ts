import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { ApiCleanupRunner } from '@apps/api/runtime/api-cleanup.runner.js';
import type { CoreConfigService } from '@packages/config/index.js';
import { defaultModuleStateRegistry } from '@packages/kernel/index.js';

const FIVE_MINUTES_MS = 5 * 60_000;

describe('API tự dọn dẹp khi dự án không có worker', () => {
  const files = {
    purgeExpiredTrash: jest.fn(async () => 1),
    cleanupUnusedFiles: jest.fn(async () => 1),
  };
  const exports = { purgeExpiredExports: jest.fn(async () => 1) };
  const notifications = { retryDueDeliveries: jest.fn(async () => ({})) };
  let runner: ApiCleanupRunner;

  /** Tạo bộ dọn dẹp với hàng đợi bật hoặc tắt */
  function createRunner(queueEnabled: boolean): ApiCleanupRunner {
    runner = new ApiCleanupRunner(
      {
        messaging: { enabled: queueEnabled },
        database: { enabled: true },
      } as unknown as CoreConfigService,
      files as never,
      exports as never,
      notifications as never,
    );
    return runner;
  }

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    defaultModuleStateRegistry.resetForTest();
  });

  afterEach(() => {
    runner.onModuleDestroy();
    defaultModuleStateRegistry.resetForTest();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('tắt hàng đợi thì cứ 5 phút làm đủ bốn việc, tắt API thì ngừng', async () => {
    createRunner(false).onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(FIVE_MINUTES_MS);

    // Không có hàng đợi nên không được đẩy việc sang worker
    expect(files.purgeExpiredTrash).toHaveBeenCalledWith(undefined, { skipQueuePublish: true });
    expect(files.cleanupUnusedFiles).toHaveBeenCalledTimes(1);
    expect(exports.purgeExpiredExports).toHaveBeenCalledTimes(1);
    expect(notifications.retryDueDeliveries).toHaveBeenCalledTimes(1);

    runner.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(FIVE_MINUTES_MS);
    expect(files.purgeExpiredTrash).toHaveBeenCalledTimes(1);
  });

  it('bật hàng đợi thì để worker làm, API không hẹn giờ', async () => {
    createRunner(true).onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(FIVE_MINUTES_MS);

    expect(files.purgeExpiredTrash).not.toHaveBeenCalled();
  });

  it('bỏ qua module đang tắt; một việc lỗi không chặn các việc sau', async () => {
    defaultModuleStateRegistry.setModuleRuntimeEnabled('exports', false, 'tắt thử');
    files.purgeExpiredTrash.mockRejectedValueOnce(new Error('mất kết nối'));

    await createRunner(false).cleanUp();

    expect(exports.purgeExpiredExports).not.toHaveBeenCalled();
    expect(files.cleanupUnusedFiles).toHaveBeenCalledTimes(1);
    expect(notifications.retryDueDeliveries).toHaveBeenCalledTimes(1);
  });

  it('lượt trước chưa xong thì không chạy chồng lượt mới', async () => {
    let finishFirstRun = (_count: number): void => undefined;
    files.purgeExpiredTrash.mockImplementationOnce(
      () => new Promise<number>((resolve) => (finishFirstRun = resolve)),
    );
    createRunner(false);

    const firstRun = runner.cleanUp();
    await runner.cleanUp();
    expect(files.purgeExpiredTrash).toHaveBeenCalledTimes(1);

    finishFirstRun(0);
    await firstRun;
    await runner.cleanUp();
    expect(files.purgeExpiredTrash).toHaveBeenCalledTimes(2);
  });
});
