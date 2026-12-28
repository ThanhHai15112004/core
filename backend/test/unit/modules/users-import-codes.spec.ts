import { jest } from '@jest/globals';
import { CoreI18nService } from '@packages/i18n/index.js';
import { ForbiddenAppException, ImportRegistryService } from '@packages/kernel/index.js';
import type { BaseMessagePublisherProvider } from '@packages/messaging/index.js';
import { DATA_SCOPE, type UserIdentity } from '@packages/security/index.js';
import type { IOrganizationsPublicService } from '@modules/organizations/contracts/index.js';
import type { IRolesPublicService } from '@modules/roles/contracts/index.js';
import { UserImportService } from '@modules/users/import/user-import.service.js';
import viUsers from '@modules/users/locales/vi/users.json' with { type: 'json' };
import type { UserRepository } from '@modules/users/repositories/user.repository.js';
import type { UsersService } from '@modules/users/services/users.service.js';

const ROLES = [
  { id: 1, code: 'admin', isSystem: true, dataScope: DATA_SCOPE.ALL, permissions: [] },
  { id: 3, code: 'staff', isSystem: false, dataScope: DATA_SCOPE.SELF, permissions: [] },
  {
    id: 4,
    code: 'support_x',
    isSystem: false,
    dataScope: DATA_SCOPE.SELF,
    permissions: ['system.admin'],
  },
];

/** Nhân sự: nhập được file, tạo và sửa được người dùng, nhưng không phải Super Admin */
const hrActor: UserIdentity = {
  id: 20,
  roles: ['admin_hr'],
  permissions: ['users.import', 'users.create', 'users.update'],
};

/** Hệ thống có vai trò `admin`, `staff`, đơn vị `BRANCH_HN` và một user cũ `cu.nguyen`. */
function createHarness(currentRoleIds: number[] = []) {
  const usersService = {
    create: jest.fn(async (_user: unknown) => ({ id: 100 })),
    update: jest.fn(async (..._args: unknown[]): Promise<void> => undefined),
    assignRoles: jest.fn(async () => undefined),
    assignOrganizations: jest.fn(async () => undefined),
  };
  const oldUser = { id: 7, username: 'cu.nguyen', email: 'cu@core.vn' };
  const publish = jest.fn(async (_topic: string, _payload: unknown) => ({ id: 'job-1' }));
  const importRegistry = new ImportRegistryService();
  const importService = new UserImportService(
    usersService as unknown as UsersService,
    {
      findByEmails: async (emails: string[]) => (emails.includes(oldUser.email) ? [oldUser] : []),
      findByUsernames: async () => [],
    } as unknown as UserRepository,
    {
      findByCodes: async (codes: string[]) =>
        ROLES.filter((role) => codes.some((code) => code.toLowerCase() === role.code)),
      findByIds: async (ids: number[]) => ROLES.filter((role) => ids.includes(role.id)),
      findUserRoleLinksByUserIds: async () =>
        currentRoleIds.map((roleId) => ({ userId: oldUser.id, roleId })),
    } as unknown as IRolesPublicService,
    {
      findByCodes: async (codes: string[]) =>
        codes.some((code) => code.toUpperCase() === 'BRANCH_HN')
          ? [{ id: 5, code: 'BRANCH_HN', name: 'Chi nhánh Hà Nội' }]
          : [],
    } as unknown as IOrganizationsPublicService,
    undefined,
    { publish } as unknown as BaseMessagePublisherProvider,
    importRegistry,
  );
  return { importService, importRegistry, usersService, publish };
}

const HEADER = 'Username,Email,Họ và tên,Vai trò,Mã Đơn vị';

new CoreI18nService().registerNamespace('users', { vi: viUsers, en: viUsers });

describe('Import user có mã vai trò hoặc đơn vị không tồn tại', () => {
  it('báo đúng dòng, đúng cột và không tạo user đó; dòng đúng vẫn được tạo', async () => {
    const { importService, importRegistry, usersService } = createHarness();

    const result = await importService.bulkImport(
      {
        csvContent: [
          HEADER,
          'an.nguyen,an@core.vn,Nguyễn An,Staff,branch_hn',
          'binh.le,binh@core.vn,Lê Bình,staff|stafff,BRANCH_HN',
          'chi.tran,chi@core.vn,Trần Chi,boss,BRANCH_XX',
        ].join('\n'),
        skipDuplicates: true,
      },
      hrActor.id,
      undefined,
      hrActor,
    );

    expect(result).toMatchObject({ importedCount: 1, failedCount: 2, status: 'PARTIAL' });
    expect(usersService.create).toHaveBeenCalledTimes(1);
    expect(usersService.create.mock.calls[0]?.[0]).toMatchObject({
      username: 'an.nguyen',
      roleIds: [3],
      organizationUnits: [{ organizationUnitId: 5 }],
    });
    expect(result.errors).toMatchObject([
      {
        row: 2,
        sheetRowNumber: 3,
        identifier: 'binh@core.vn',
        field: 'roleCodes',
        column: 'Vai trò',
        columnLetter: 'D',
        code: 'UNKNOWN_CODE',
        value: 'stafff',
        message: 'Unknown role code: stafff',
      },
      {
        row: 3,
        code: 'UNKNOWN_CODE',
        message: 'Unknown role code: boss; Unknown organization code: BRANCH_XX',
      },
    ]);
    const history = importRegistry.getHistoryById(result.historyId!);
    expect(history?.errors?.map(({ row, field }) => [row, field])).toEqual([
      [2, 'roleCodes'],
      [3, 'roleCodes'],
      [3, 'organizationCodes'],
    ]);
  });

  it('chỉ nhận mã, không nhận tên, kể cả khi dòng khác trong file có mã đó', async () => {
    const { importService } = createHarness();
    const result = await importService.bulkImport(
      {
        csvContent: [
          HEADER,
          'an.nguyen,an@core.vn,Nguyễn An,staff,BRANCH_HN',
          'binh.le,binh@core.vn,Lê Bình,Nhân viên,BRANCH_HN',
        ].join('\n'),
        skipDuplicates: true,
      },
      hrActor.id,
      undefined,
      hrActor,
    );

    expect(result).toMatchObject({ importedCount: 1, failedCount: 1 });
    expect(result.errors).toMatchObject([{ row: 2, field: 'roleCodes', code: 'UNKNOWN_CODE' }]);
  });

  it('cập nhật user cũ: có mã sai thì không sửa gì của user đó', async () => {
    const { importService, usersService } = createHarness();
    const result = await importService.bulkImport({
      csvContent: [HEADER, 'cu.nguyen,cu@core.vn,Nguyễn Cũ,stafff,BRANCH_HN'].join('\n'),
      duplicateStrategy: 'UPDATE',
      skipDuplicates: false,
    });

    expect(result).toMatchObject({ updatedCount: 0, failedCount: 1, status: 'FAILED' });
    expect(usersService.update).not.toHaveBeenCalled();
    expect(usersService.assignOrganizations).not.toHaveBeenCalled();
  });

  it('xem trước báo cùng lỗi, trừ dòng sẽ bị bỏ qua vì user đã có', async () => {
    const { importService } = createHarness();
    const preview = await importService.previewImport({
      csvContent: [
        HEADER,
        'cu.nguyen,cu@core.vn,Nguyễn Cũ,stafff,BRANCH_HN',
        'binh.le,binh@core.vn,Lê Bình,stafff,BRANCH_HN',
      ].join('\n'),
      duplicateStrategy: 'SKIP',
      skipDuplicates: true,
    });

    expect(preview).toMatchObject({ willSkipCount: 1, willCreateCount: 0, invalidRowsCount: 1 });
    expect(preview.issues).toMatchObject([{ row: 2, field: 'roleCodes', code: 'UNKNOWN_CODE' }]);
  });
});

describe('Import user chỉ làm được những gì người nhập được phép làm', () => {
  const NEW_STAFF = 'an.nguyen,an@core.vn,Nguyễn An,staff,BRANCH_HN';
  const OLD_USER_STAFF = 'cu.nguyen,cu@core.vn,Nguyễn Cũ,staff,BRANCH_HN';
  const file = (...rows: string[]) => ({
    csvContent: [HEADER, ...rows].join('\n'),
    duplicateStrategy: 'UPDATE' as const,
    skipDuplicates: false,
  });

  it('truyền đúng người nhập; dòng ngoài phạm vi dữ liệu thành lỗi của dòng đó, các dòng khác vẫn chạy', async () => {
    const { importService, usersService } = createHarness();
    usersService.update.mockRejectedValueOnce(
      new ForbiddenAppException('security.dataScopeForbidden'),
    );

    const result = await importService.bulkImport(
      file(OLD_USER_STAFF, NEW_STAFF),
      hrActor.id,
      undefined,
      hrActor,
    );

    expect(result).toMatchObject({ importedCount: 1, updatedCount: 0, failedCount: 1 });
    expect(result.errors).toMatchObject([{ row: 1, code: 'UPDATE_FAILED' }]);
    expect(result.errors[0]?.message).not.toContain('security.dataScopeForbidden');
    expect(usersService.update).toHaveBeenCalledWith(7, expect.anything(), hrActor.id, hrActor);
    expect(usersService.assignRoles).not.toHaveBeenCalled();
    expect(usersService.create).toHaveBeenCalledWith(expect.anything(), hrActor.id, hrActor);
  });

  it('không phải Super Admin: dòng thêm hoặc gỡ vai trò đặc quyền bị từ chối, chưa ghi gì', async () => {
    const adminToStaff = createHarness([1]);
    const demoted = await adminToStaff.importService.bulkImport(
      file(OLD_USER_STAFF),
      hrActor.id,
      undefined,
      hrActor,
    );
    expect(demoted.errors).toMatchObject([
      { row: 1, field: 'roleCodes', column: 'Vai trò', code: 'ROLE_NOT_ALLOWED', value: 'admin' },
    ]);
    expect(adminToStaff.usersService.update).not.toHaveBeenCalled();

    const staffToAdmin = createHarness([3]);
    const promoted = await staffToAdmin.importService.bulkImport(
      file(
        'cu.nguyen,cu@core.vn,Nguyễn Cũ,staff|admin,BRANCH_HN',
        'an.nguyen,an@core.vn,Nguyễn An,admin,BRANCH_HN',
      ),
      hrActor.id,
      undefined,
      hrActor,
    );
    expect(promoted.errors).toMatchObject([
      { row: 1, code: 'ROLE_NOT_ALLOWED', value: 'admin' },
      { row: 2, code: 'ROLE_NOT_ALLOWED', value: 'admin' },
    ]);
    expect(promoted.errors[0]?.message).toBe(
      viUsers.importPrivilegedRoles.replace('{roles}', 'admin'),
    );
    expect(staffToAdmin.usersService.update).not.toHaveBeenCalled();
    expect(staffToAdmin.usersService.create).not.toHaveBeenCalled();
  });

  it('vai trò tự tạo có quyền system.admin (làm được mọi việc) cũng là vai trò đặc quyền', async () => {
    const { importService, usersService } = createHarness();
    const result = await importService.bulkImport(
      file('an.nguyen,an@core.vn,Nguyễn An,support_x,BRANCH_HN'),
      hrActor.id,
      undefined,
      hrActor,
    );

    expect(result.errors).toMatchObject([{ row: 1, code: 'ROLE_NOT_ALLOWED', value: 'support_x' }]);
    expect(usersService.create).not.toHaveBeenCalled();
  });

  it('file không có số điện thoại thì giữ số cũ của người dùng, có số thì mới đổi', async () => {
    const { importService, usersService } = createHarness();
    await importService.bulkImport(file(OLD_USER_STAFF), hrActor.id, undefined, hrActor);
    expect(usersService.update.mock.calls[0]?.[1]).not.toHaveProperty('phone');

    await importService.bulkImport(
      {
        csvContent:
          'Username,Email,Họ và tên,Số điện thoại\ncu.nguyen,cu@core.vn,Nguyễn Cũ,0909888777',
        duplicateStrategy: 'UPDATE',
        skipDuplicates: false,
      },
      hrActor.id,
      undefined,
      hrActor,
    );
    expect(usersService.update.mock.calls[1]?.[1]).toMatchObject({ phone: '0909888777' });
  });

  it('file không có cột tên thì giữ tên cũ khi cập nhật, tạo mới thì lấy tạm username', async () => {
    const { importService, usersService } = createHarness();
    await importService.bulkImport(
      {
        csvContent: 'Username,Email\ncu.nguyen,cu@core.vn\nmoi.tran,moi@core.vn',
        duplicateStrategy: 'UPDATE',
        skipDuplicates: false,
      },
      hrActor.id,
      undefined,
      hrActor,
    );
    expect(usersService.update.mock.calls[0]?.[1]).not.toHaveProperty('fullName');
    expect(usersService.create.mock.calls[0]?.[0]).toMatchObject({ fullName: 'moi.tran' });
  });

  it('vai trò đặc quyền giữ nguyên như cũ thì vẫn sửa được; Super Admin gán được qua file', async () => {
    const row = 'cu.nguyen,cu@core.vn,Nguyễn Cũ,admin,BRANCH_HN';
    const unchanged = createHarness([1]);
    await expect(
      unchanged.importService.bulkImport(file(row), hrActor.id, undefined, hrActor),
    ).resolves.toMatchObject({ updatedCount: 1, failedCount: 0 });

    const superAdmin = { id: 1, roles: ['super_admin'], permissions: ['*'] };
    const promoted = createHarness([3]);
    await expect(
      promoted.importService.bulkImport(file(row), superAdmin.id, undefined, superAdmin),
    ).resolves.toMatchObject({ updatedCount: 1, failedCount: 0 });
    expect(promoted.usersService.assignRoles).toHaveBeenCalledWith(
      7,
      { roleIds: [1] },
      superAdmin.id,
      superAdmin,
      expect.anything(),
    );
  });

  it('chỉ có quyền nhập file: không gán được vai trò nào', async () => {
    const { importService, usersService } = createHarness();
    const importerOnly = { id: 30, roles: ['importer'], permissions: ['users.import'] };
    const result = await importService.bulkImport(
      file(OLD_USER_STAFF, NEW_STAFF),
      importerOnly.id,
      undefined,
      importerOnly,
    );

    expect(result.errors.map(({ row, code }) => [row, code])).toEqual([
      [1, 'ROLE_NOT_ALLOWED'],
      [2, 'ROLE_NOT_ALLOWED'],
    ]);
    expect(usersService.assignRoles).not.toHaveBeenCalled();
    expect(usersService.create).not.toHaveBeenCalled();
  });

  it('không biết ai yêu cầu: chỉ tạo người mới không kèm vai trò, không sửa ai', async () => {
    const { importService, usersService } = createHarness();
    const result = await importService.bulkImport(
      file(
        'cu.nguyen,cu@core.vn,Nguyễn Cũ,,BRANCH_HN',
        NEW_STAFF,
        'binh.le,binh@core.vn,Lê Bình,,BRANCH_HN',
      ),
      hrActor.id,
    );

    expect(result).toMatchObject({ importedCount: 1, updatedCount: 0, failedCount: 2 });
    expect(result.errors.map(({ row, code }) => [row, code])).toEqual([
      [1, 'UPDATE_NOT_ALLOWED'],
      [2, 'ROLE_NOT_ALLOWED'],
    ]);
    expect(usersService.update).not.toHaveBeenCalled();
    expect(usersService.create).toHaveBeenCalledTimes(1);
  });

  it('màn hình nhập dùng chung, hàng đợi và worker đều giữ người nhập', async () => {
    const { importService, importRegistry, usersService, publish } = createHarness();
    const actor = { ...hrActor, dataScope: DATA_SCOPE.ORG_UNIT, organizationUnitIds: [5] };

    const handler = importRegistry.getProfile('users')!;
    await handler.executeImport!(file(OLD_USER_STAFF), actor.id, actor);
    expect(usersService.update).toHaveBeenLastCalledWith(7, expect.anything(), actor.id, actor);

    await importService.bulkImport({ ...file(NEW_STAFF), async: true }, actor.id, undefined, {
      ...actor,
      preferredLocale: 'vi',
    } as UserIdentity);
    const queued = publish.mock.calls.at(-1)?.[1];
    expect(queued).toMatchObject({ executeInWorker: true, actorId: actor.id, actor });
    expect(queued).not.toHaveProperty('actor.preferredLocale');

    const worker = importRegistry.resolveWorkerExecutor({ profileCode: 'users' })!;
    await worker.executeChunkImport({
      items: [{ username: 'an.nguyen', email: 'an@core.vn', firstName: 'An', lastName: 'Nguyễn' }],
      actorId: actor.id,
      actor,
    });
    expect(usersService.create).toHaveBeenLastCalledWith(expect.anything(), actor.id, actor);
  });
});
