import { describe, expect, it, jest } from '@jest/globals';
import type { CoreConfigService } from '@packages/config/index.js';
import { TypeOrmPinoLogger } from '@packages/database/index.js';
import { LogLevelService, redisStream } from '@packages/logging/index.js';
import { RedisStreamDestination } from '@packages/logging/providers/redis-stream.destination.js';
import type { RedisService } from '@packages/redis/index.js';

describe('Logging pipeline hygiene', () => {
  it('RedisStreamDestination lọc bỏ INFO của RouterExplorer/InstanceLoader/RoutesResolver nhưng vẫn giữ WARN/ERROR và log nghiệp vụ', async () => {
    const xadd = jest.fn();
    const pipe = { xadd, exec: jest.fn(async () => []) };
    const redis = {
      isReady: () => true,
      client: { pipeline: () => pipe },
    } as unknown as RedisService;

    const dest = new RedisStreamDestination();
    dest.attach(redis, 'core_framework:logs:test');

    dest.write(JSON.stringify({ level: 30, context: 'RouterExplorer', msg: 'Mapped route' }));
    dest.write(JSON.stringify({ level: 30, context: 'InstanceLoader', msg: 'Deps initialized' }));
    dest.write(JSON.stringify({ level: 30, context: 'RoutesResolver', msg: 'Controller mapped' }));
    dest.write(JSON.stringify({ level: 40, context: 'RouterExplorer', msg: 'Route warning' }));
    dest.write(JSON.stringify({ level: 30, context: 'AuthService', msg: 'User logged in' }));

    await dest.flush();

    expect(xadd).toHaveBeenCalledTimes(2);
    expect(String(xadd.mock.calls[0]?.[6])).toContain('Route warning');
    expect(String(xadd.mock.calls[1]?.[6])).toContain('User logged in');
  });

  it('LogLevelService với runtime cli không gắn redisStream', () => {
    const attachSpy = jest.spyOn(redisStream, 'attach');
    const redis = {
      isReady: () => true,
      key: (...p: string[]) => p.join(':'),
    } as unknown as RedisService;
    const config = {
      app: { env: 'test' },
      logs: {
        level: 'INFO',
        serviceName: 'core-test',
        sink: { enabled: false },
      },
    } as unknown as CoreConfigService;

    const svc = new LogLevelService({ runtime: 'cli' }, redis, config);
    svc.onApplicationBootstrap();

    expect(attachSpy).not.toHaveBeenCalled();
    attachSpy.mockRestore();
  });

  it('TypeOrmPinoLogger chuyển thông báo liệt kê glob pattern sang DEBUG thay vì INFO', () => {
    const logger = new TypeOrmPinoLogger();
    const internalLogger = (
      logger as unknown as {
        logger: {
          debug: (msg: unknown) => void;
          log: (msg: unknown) => void;
          warn: (msg: unknown) => void;
        };
      }
    ).logger;
    const debugSpy = jest.spyOn(internalLogger, 'debug').mockImplementation(() => undefined);
    const logSpy = jest.spyOn(internalLogger, 'log').mockImplementation(() => undefined);

    logger.log(
      'info',
      'All classes found using provided glob pattern "/app/backend/dist/modules/*/entities/*.entity.js"',
    );
    expect(debugSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();

    logger.log('info', 'Connected pool ready');
    expect(logSpy).toHaveBeenCalledTimes(1);
  });
});
