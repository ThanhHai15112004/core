import { jest } from '@jest/globals';
import {
  DomainEventBusService,
  OutboxPublisherService,
  defaultCustomFieldRegistry,
} from '@packages/kernel/index.js';
import { AuditLogService, type PasswordHasherService } from '@packages/security/index.js';
import type { IOrganizationMembersUnitPersistenceContract } from '@modules/organization-members/index.js';
import { DATA_SCOPE } from '@modules/roles/index.js';
import type { IRolesPublicService } from '@modules/roles/contracts/index.js';
import { USER_STATUS } from '@modules/users/index.js';
import type { UserEntity } from '@modules/users/entities/user.entity.js';
import type { UserProfileEntity } from '@modules/users/entities/user-profile.entity.js';
import { UsersMapper } from '@modules/users/mappers/users.mapper.js';
import type { UserProfileRepository } from '@modules/users/repositories/user-profile.repository.js';
import type { UserStatusHistoryRepository } from '@modules/users/repositories/user-status-history.repository.js';
import type { UserRepository } from '@modules/users/repositories/user.repository.js';
import { UsersService } from '@modules/users/services/users.service.js';
import { createInMemoryTransactionManager } from '../../fixtures/in-memory-transaction.fixture.js';

/** UsersService chạy với hai bảng `users`, `user_profiles` trong RAM và transaction giả lập. */
function createHarness() {
  const users = new Map<number, UserEntity>();
  const profiles = new Map<number, UserProfileEntity>();
  const auditLogService = new AuditLogService();
  const recordAudit = jest.spyOn(auditLogService, 'record');
  const eventBus = new DomainEventBusService();
  const publishEvent = jest.spyOn(eventBus, 'publish');
  const recordTransition = jest.fn(async () => undefined);
  const transactionManager = createInMemoryTransactionManager(users, profiles);

  /** Từ lúc gọi hàm này, mọi transaction chạy hết các bước rồi mới lỗi ở lúc commit. */
  const failAtCommit = (error: Error) => {
    const { runInTransaction } = transactionManager;
    transactionManager.runInTransaction = (work) =>
      runInTransaction(async (manager) => {
        await work(manager);
        throw error;
      });
  };

  const service = new UsersService(
    {
      findByUsername: async () => null,
      findByEmail: async () => null,
      findByIdWithArchived: async (id: number) => {
        const user = users.get(id);
        return user ? { ...user } : null;
      },
      saveEntity: async (user: Partial<UserEntity>) => {
        const id = user.id ?? users.size + 1;
        const now = new Date();
        users.set(id, { createdAt: now, updatedAt: now, ...user, id } as UserEntity);
        return users.get(id);
      },
    } as unknown as UserRepository,
    { findByUserIds: async () => [] } as unknown as IOrganizationMembersUnitPersistenceContract,
    new UsersMapper(),
    { hash: async () => 'hashed' } as unknown as PasswordHasherService,
    {} as IRolesPublicService,
    null,
    { recordTransition } as unknown as UserStatusHistoryRepository,
    null,
    transactionManager,
    null,
    {
      findByUserId: async (id: number) => profiles.get(id) ?? null,
      findByUserIds: async () => [...profiles.values()],
      upsertByUserId: async (userId: number, data: Partial<UserProfileEntity>) => {
        profiles.set(userId, { ...profiles.get(userId), ...data, userId } as UserProfileEntity);
      },
    } as unknown as UserProfileRepository,
    null,
    auditLogService,
    null,
    null,
    null,
    undefined,
    eventBus,
    new OutboxPublisherService(eventBus),
  );
  return { service, users, profiles, recordAudit, publishEvent, recordTransition, failAtCommit };
}

const newUser = {
  username: 'nguyen.an',
  email: 'an@example.test',
  password: 'Password@123',
  firstName: 'An',
  lastName: 'Nguyen',
  status: USER_STATUS.ACTIVE,
  roleIds: [],
  organizationUnits: [],
};

describe('Tạo và sửa user', () => {
  afterEach(() => defaultCustomFieldRegistry.registerValuesPersistenceHook(null));

  it('tạo xong mới ghi nhật ký và phát sự kiện', async () => {
    const { service, users, recordAudit, publishEvent } = createHarness();
    const created = await service.create(newUser, 9);

    expect(created).toMatchObject({ username: 'nguyen.an', fullName: 'Nguyen An' });
    expect(users.size).toBe(1);
    expect(recordAudit).toHaveBeenCalledTimes(1);
    expect(publishEvent).toHaveBeenCalledTimes(1);
  });

  it('lỗi lúc commit: dữ liệu cũ giữ nguyên, không ghi nhật ký, không phát sự kiện', async () => {
    const { service, users, recordAudit, publishEvent, failAtCommit } = createHarness();
    const { id } = await service.create({ ...newUser, customFields: { employee_level: 'L1' } });
    recordAudit.mockClear();
    publishEvent.mockClear();

    const commitError = new Error('commit failed');
    failAtCommit(commitError);
    await expect(service.create({ ...newUser, username: 'le.binh' })).rejects.toBe(commitError);
    await expect(
      service.update(id, { email: 'new@example.test', customFields: { employee_level: 'L3' } }),
    ).rejects.toBe(commitError);

    expect(users.size).toBe(1);
    expect(await service.getById(id)).toMatchObject({
      email: 'an@example.test',
      customFields: { employee_level: 'L1' },
    });
    expect(recordAudit).not.toHaveBeenCalled();
    expect(publishEvent).not.toHaveBeenCalled();
  });

  it('người tạo không có quyền với user mới: không lưu, không ghi nhật ký, không phát sự kiện', async () => {
    const { service, users, profiles, recordAudit, publishEvent } = createHarness();
    const onlySeesSelf = {
      id: 999,
      roles: [],
      permissions: ['users.create'],
      dataScope: DATA_SCOPE.SELF,
    };

    await expect(service.create(newUser, 999, onlySeesSelf)).rejects.toThrow(
      'security.dataScopeForbidden',
    );
    expect([users.size, profiles.size]).toEqual([0, 0]);
    expect(recordAudit).not.toHaveBeenCalled();
    expect(publishEvent).not.toHaveBeenCalled();
  });

  it('không lưu được trường tùy chỉnh: giữ nguyên toàn bộ dữ liệu cũ', async () => {
    const { service, recordAudit } = createHarness();
    const { id } = await service.create({ ...newUser, customFields: { employee_level: 'L1' } });
    recordAudit.mockClear();

    const cannotSave = new Error('cannot save custom fields');
    defaultCustomFieldRegistry.registerValuesPersistenceHook(() => Promise.reject(cannotSave));
    await expect(
      service.update(id, {
        email: 'new@example.test',
        firstName: 'Binh',
        customFields: { employee_level: 'L3' },
      }),
    ).rejects.toBe(cannotSave);

    expect(await service.getById(id)).toMatchObject({
      email: 'an@example.test',
      firstName: 'An',
      customFields: { employee_level: 'L1' },
    });
    expect(recordAudit).not.toHaveBeenCalled();
  });

  it('sửa: trường không gửi lên thì giữ nguyên', async () => {
    const { service, users, profiles } = createHarness();
    const { id } = await service.create({ ...newUser, city: 'Huế', bio: 'Cũ' });

    await service.update(id, { bio: null, firstName: 'Bình' });
    expect(users.get(id)).toMatchObject({ email: 'an@example.test' });
    expect(profiles.get(id)).toMatchObject({
      firstName: 'Bình',
      fullName: 'Nguyen Bình',
      city: 'Huế',
      bio: null,
    });
  });

  it('không lưu được lịch sử trạng thái: user giữ nguyên trạng thái cũ, không ghi nhật ký', async () => {
    const { service, users, recordAudit, recordTransition } = createHarness();
    const { id } = await service.create({ ...newUser, status: USER_STATUS.INACTIVE });
    const historyError = new Error('cannot save status history');
    recordAudit.mockClear();
    recordTransition.mockRejectedValue(historyError);

    await expect(service.lockUser(id, { reason: 'Nghỉ việc' })).rejects.toBe(historyError);
    await expect(service.archiveUser(id)).rejects.toBe(historyError);
    await expect(service.markEmailVerified(id)).rejects.toBe(historyError);
    await expect(service.recordLoginFailure(id, 1)).rejects.toBe(historyError);

    expect(users.get(id)).toMatchObject({ status: USER_STATUS.INACTIVE });
    expect(users.get(id)?.emailVerifiedAt ?? null).toBeNull();
    expect(recordAudit).not.toHaveBeenCalled();
  });
});
