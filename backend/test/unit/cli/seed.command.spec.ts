import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { DatabaseConnectionService, DatabaseSeederService } from '@packages/database/index.js';
import { SeedCommand } from '../../../src/apps/cli/commands/database/seed.command.js';

describe('SeedCommand --if-empty', () => {
  const runSeeders = jest.fn(async () => ({
    environment: 'development',
    completed: 0,
    skipped: 0,
    failed: 0,
    items: [],
  }));

  /** Tạo SeedCommand với DB giả: `totalUsers` là số user đang có, `null` là chưa kết nối được DB */
  function createCommand(totalUsers: number | string | null): SeedCommand {
    const dataSource = totalUsers === null ? null : { query: async () => [{ total: totalUsers }] };
    return new SeedCommand({ runSeeders } as unknown as DatabaseSeederService, undefined, {
      connected: () => dataSource,
    } as unknown as DatabaseConnectionService);
  }

  beforeEach(() => {
    runSeeders.mockClear();
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('seeds when the database has no users', async () => {
    await createCommand(0).runSeed(['--if-empty']);
    expect(runSeeders).toHaveBeenCalledTimes(1);
  });

  /** Postgres trả COUNT(*) dạng chuỗi, MySQL trả dạng số */
  it.each([1010, '1010'])('skips seeding when users already exist (%p)', async (totalUsers) => {
    await createCommand(totalUsers).runSeed(['--if-empty']);
    expect(runSeeders).not.toHaveBeenCalled();
  });

  it('still seeds an existing database when --if-empty is not given', async () => {
    await createCommand(1010).runSeed([]);
    expect(runSeeders).toHaveBeenCalledTimes(1);
  });

  it('fails instead of guessing when the database is not connected', async () => {
    await expect(createCommand(null).runSeed(['--if-empty'])).rejects.toThrow('not connected');
    expect(runSeeders).not.toHaveBeenCalled();
  });
});
