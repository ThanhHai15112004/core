import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { defaultModuleStateRegistry } from '@packages/kernel/index.js';
import { AuditLogService, defaultPrivilegedAccessHookRegistry } from '@packages/security/index.js';
import { UserIdentityResolverService } from '../../../src/modules/auth/services/user-identity-resolver.service.js';
import type { ServiceAccountService } from '../../../src/modules/machine-identities/index.js';
import { AuthLoginHistoryRepository } from '../../../src/modules/sessions/repositories/auth-login-history.repository.js';
import { AuthSessionRepository } from '../../../src/modules/sessions/repositories/auth-session.repository.js';
import { SessionService } from '../../../src/modules/sessions/services/session.service.js';
import type { IUsersPublicService } from '../../../src/modules/users/contracts/index.js';
import { UserRepository } from '../../../src/modules/users/repositories/user.repository.js';

describe('IAM access guards', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    defaultPrivilegedAccessHookRegistry.clearAll();
  });

  it('rejects machine tokens while machine-identities is disabled', async () => {
    jest.spyOn(defaultModuleStateRegistry, 'isModuleEnabled').mockReturnValue(false);
    const resolveApiClientTokenIdentity = jest.fn(async () => ({ id: 1 }));
    const resolver = new UserIdentityResolverService(
      {} as SessionService,
      {} as IUsersPublicService,
      { resolveApiClientTokenIdentity } as unknown as ServiceAccountService,
    );

    await expect(resolver.resolveIdentity({ sub: 'sa:1' })).resolves.toBeNull();
    expect(resolveApiClientTokenIdentity).not.toHaveBeenCalled();
  });

  it('evaluates temporary access before the session check so an expiry seal applies at once', async () => {
    let sessionRevoked = false;
    defaultPrivilegedAccessHookRegistry.registerGrantResolver({
      resolveActiveTemporaryAccess: async () => {
        sessionRevoked = true;
        return null;
      },
    });
    const resolver = new UserIdentityResolverService(
      { isSessionActive: async () => !sessionRevoked } as unknown as SessionService,
      {} as IUsersPublicService,
    );

    await expect(resolver.resolveIdentity({ sub: 7, sid: 3 })).resolves.toBeNull();
  });

  it('records session activity with a targeted update instead of saving the whole session', async () => {
    const repository = {
      findById: async () => ({
        id: 5,
        userId: 7,
        createdAt: new Date(),
        lastActiveAt: new Date(),
        expiresAt: new Date(Date.now() + 3_600_000),
        revokedAt: null,
      }),
      saveEntity: jest.fn(),
      touchLastActive: jest.fn(async () => undefined),
    };
    const sessionService = new SessionService(
      repository as unknown as AuthSessionRepository,
      {} as never,
      {} as never,
      {} as never,
    );
    Object.assign(sessionService, {
      resolveSessionPolicy: async () => ({ idleTimeoutMs: 0, maxLifetimeMs: 0 }),
    });

    await expect(sessionService.isSessionActive(5, 7)).resolves.toBe(true);
    expect(repository.touchLastActive).toHaveBeenCalledWith(5, expect.any(Date));
    expect(repository.saveEntity).not.toHaveBeenCalled();
  });

  it('clears login names, IPs and devices of one user only, in sessions and in login history', async () => {
    const updateSessions = jest.fn(async () => ({ affected: 2 }));
    const updateHistory = jest.fn(async () => ({ affected: 3 }));
    const createRepository = <T extends object>(prototype: T, update: unknown): T =>
      Object.create(prototype, { repository: { value: { update } } }) as T;
    const sessionService = new SessionService(
      createRepository(AuthSessionRepository.prototype, updateSessions),
      {} as never,
      {} as never,
      undefined,
      undefined,
      undefined,
      createRepository(AuthLoginHistoryRepository.prototype, updateHistory),
    );

    await expect(sessionService.clearLoginTraces(7)).resolves.toBe(5);
    const noDevice = { ipAddress: null, userAgent: null, deviceName: null };
    expect(updateSessions).toHaveBeenCalledWith({ userId: 7 }, noDevice);
    expect(updateHistory).toHaveBeenCalledWith({ userId: 7 }, { ...noDevice, identifier: null });
  });

  it('logs an audit save failure and caps the in-memory list', async () => {
    const service = new AuditLogService();
    service.registerPersistencePort({
      saveRecord: async () => {
        throw new Error('table is full');
      },
    } as never);
    const logger = (service as unknown as { logger: { error: (message: string) => void } }).logger;
    const logError = jest.spyOn(logger, 'error').mockImplementation(() => undefined);

    for (let i = 0; i < 1001; i++) {
      await service.record({ module: 'roles', feature: 'roles', action: 'update' });
    }

    expect(logError).toHaveBeenCalledWith(expect.stringContaining('action=UPDATE'));
    const store = (service as unknown as { inMemoryStore: unknown[] }).inMemoryStore;
    expect(store).toHaveLength(1000);
  });

  it('reads subordinates level by level instead of loading every user', async () => {
    const users = [
      { id: 2, managerId: 1 },
      { id: 3, managerId: 2 },
      { id: 4, temporaryManagerId: 1, temporaryManagerUntil: new Date(Date.now() + 60_000) },
      { id: 5, temporaryManagerId: 1, temporaryManagerUntil: new Date(Date.now() - 60_000) },
    ];
    type Where = { managerId?: { value: number[] }; temporaryManagerId?: { value: number[] } };
    const find = jest.fn(async (options: { where: Where[] }) =>
      users.filter((user) =>
        options.where.some((condition) =>
          condition.managerId
            ? condition.managerId.value.includes(user.managerId ?? 0)
            : condition.temporaryManagerId!.value.includes(user.temporaryManagerId ?? 0),
        ),
      ),
    );
    const repository = Object.create(UserRepository.prototype) as UserRepository;
    Object.defineProperty(repository, 'repository', { value: { find } });

    await expect(repository.findSubordinateRelations(1)).resolves.toEqual([
      { userId: 2, level: 1, relationType: 'DIRECT' },
      { userId: 4, level: 1, relationType: 'TEMPORARY' },
      { userId: 3, level: 2, relationType: 'INDIRECT' },
    ]);
  });
});
