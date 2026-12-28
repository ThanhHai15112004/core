import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { DoctorCommand } from '@apps/cli/commands/health/doctor.command.js';
import { CoreConfigService } from '@packages/config/index.js';
import type { RedisService } from '@packages/redis/index.js';

describe('Lệnh doctor kiểm tra danh sách module', () => {
  const savedEnv = { ...process.env };
  let printed: string[];

  beforeEach(() => {
    printed = [];
    jest.spyOn(console, 'log').mockImplementation((...parts: unknown[]) => {
      printed.push(parts.join(' '));
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...savedEnv };
    process.exitCode = 0;
  });

  /** Chạy doctor với danh sách module và trạng thái hàng đợi cho trước, trả về phần in ra màn hình */
  async function runDoctorWith(enabledModules: string, queueEnabled: boolean): Promise<string> {
    process.env['CORE_ENABLED_MODULES'] = enabledModules;
    process.env['REDIS_ENABLED'] = String(queueEnabled);
    process.env['QUEUE_ENABLED'] = String(queueEnabled);
    const redis = {
      isEnabled: () => false,
      isReady: () => false,
    } as unknown as RedisService;
    await new DoctorCommand(new CoreConfigService(), redis).runDoctor();
    return printed.join('\n');
  }

  it('cảnh báo khi cài outbox mà tắt hàng đợi', async () => {
    expect(await runDoctorWith('outbox', false)).toContain('events are saved but never sent');
  });

  it('không cảnh báo khi hàng đợi bật hoặc không cài outbox', async () => {
    expect(await runDoctorWith('outbox', true)).not.toContain('never sent');
    printed = [];
    expect(await runDoctorWith('payments', false)).not.toContain('never sent');
  });

  it('báo rõ tên module ghi sai', async () => {
    await expect(runDoctorWith('paymentz', false)).rejects.toThrow('system failures');
    expect(printed.join('\n')).toContain('Không có module nào tên: paymentz');
  });
});
