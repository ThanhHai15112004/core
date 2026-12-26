import { jest } from '@jest/globals';
import { ImportRegistryService } from '@packages/kernel/index.js';
import type { IOrganizationsPublicService } from '@modules/organizations/contracts/index.js';
import type { IRolesPublicService } from '@modules/roles/contracts/index.js';
import { UserImportService } from '@modules/users/import/user-import.service.js';
import type { UserRepository } from '@modules/users/repositories/user.repository.js';
import type { UsersService } from '@modules/users/services/users.service.js';

/** Hệ thống chỉ có vai trò `staff`, đơn vị `BRANCH_HN` và một user cũ `cu.nguyen`. */
function createHarness() {
  const usersService = {
    create: jest.fn(async (_user: unknown) => ({ id: 100 })),
    update: jest.fn(async () => undefined),
    assignRoles: jest.fn(async () => undefined),
    assignOrganizations: jest.fn(async () => undefined),
  };
  const oldUser = { id: 7, username: 'cu.nguyen', email: 'cu@core.vn' };
  const importRegistry = new ImportRegistryService();
  const importService = new UserImportService(
    usersService as unknown as UsersService,
    {
      findByEmails: async (emails: string[]) => (emails.includes(oldUser.email) ? [oldUser] : []),
      findByUsernames: async () => [],
    } as unknown as UserRepository,
    {
      findByCodes: async (codes: string[]) =>
        codes.some((code) => code.toLowerCase() === 'staff')
          ? [{ id: 3, code: 'staff', name: 'Nhân viên' }]
          : [],
    } as unknown as IRolesPublicService,
    {
      findByCodes: async (codes: string[]) =>
        codes.some((code) => code.toUpperCase() === 'BRANCH_HN')
          ? [{ id: 5, code: 'BRANCH_HN', name: 'Chi nhánh Hà Nội' }]
          : [],
    } as unknown as IOrganizationsPublicService,
    undefined,
    null,
    importRegistry,
  );
  return { importService, importRegistry, usersService };
}

const HEADER = 'Username,Email,Họ và tên,Vai trò,Mã Đơn vị';

describe('Import user có mã vai trò hoặc đơn vị không tồn tại', () => {
  it('báo đúng dòng, đúng cột và không tạo user đó; dòng đúng vẫn được tạo', async () => {
    const { importService, importRegistry, usersService } = createHarness();

    const result = await importService.bulkImport({
      csvContent: [
        HEADER,
        'an.nguyen,an@core.vn,Nguyễn An,Staff,branch_hn',
        'binh.le,binh@core.vn,Lê Bình,staff|stafff,BRANCH_HN',
        'chi.tran,chi@core.vn,Trần Chi,boss,BRANCH_XX',
      ].join('\n'),
      skipDuplicates: true,
    });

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
    const result = await importService.bulkImport({
      csvContent: [
        HEADER,
        'an.nguyen,an@core.vn,Nguyễn An,staff,BRANCH_HN',
        'binh.le,binh@core.vn,Lê Bình,Nhân viên,BRANCH_HN',
      ].join('\n'),
      skipDuplicates: true,
    });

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
