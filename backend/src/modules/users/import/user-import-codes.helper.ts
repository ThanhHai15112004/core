import type { ImportCellIssue, ResolvedImportColumnMatch } from '@packages/kernel/index.js';
import type { IOrganizationsPublicService } from '@modules/organizations/contracts/index.js';
import type { IRolesPublicService, RoleSummary } from '@modules/roles/contracts/index.js';
import type { BulkImportUserRowInput } from '../requests/users.requests.js';

interface ImportRow {
  readonly row: number;
  readonly sheetRowNumber: number;
  readonly data: BulkImportUserRowInput;
}

/** Id của các vai trò và đơn vị có trong file, tra theo mã. */
export interface ImportCodeLookup {
  readonly roles: readonly RoleSummary[];
  readonly roleIds: ReadonlyMap<string, number>;
  readonly organizationIds: ReadonlyMap<string, number>;
}

/** Bỏ khoảng trắng và chữ hoa để so mã không phân biệt cách gõ. */
const toKey = (code: string): string => code.trim().toLowerCase();

/** Tra một lần mọi mã vai trò và mã đơn vị có trong file. */
export async function loadImportCodes(
  rows: readonly ImportRow[],
  rolesService: IRolesPublicService,
  organizationsService: IOrganizationsPublicService | null,
): Promise<ImportCodeLookup> {
  const roleCodes = [...new Set(rows.flatMap(({ data }) => data.roleCodes).map(toKey))];
  const organizationCodes = [
    ...new Set(rows.flatMap(({ data }) => data.organizationCodes).map(toKey)),
  ];
  const [roles, organizations] = await Promise.all([
    roleCodes.length > 0 ? rolesService.findByCodes(roleCodes) : [],
    organizationCodes.length > 0 && organizationsService
      ? organizationsService.findByCodes(organizationCodes)
      : [],
  ]);
  return {
    roles,
    roleIds: mapIdsByCode(roles),
    organizationIds: mapIdsByCode(organizations),
  };
}

/** Lập bảng tra từ mã sang id. */
function mapIdsByCode(
  items: ReadonlyArray<{ readonly id: number; readonly code: string }>,
): Map<string, number> {
  return new Map(items.map(({ id, code }) => [toKey(code), Number(id)]));
}

/** Đổi danh sách mã thành danh sách id, bỏ id trùng. */
export function findIdsByCodes(
  codes: readonly string[],
  idByKey: ReadonlyMap<string, number>,
): number[] {
  const ids = codes.map((code) => idByKey.get(toKey(code)));
  return [...new Set(ids.filter((id): id is number => id !== undefined))];
}

/** Tìm các mã vai trò hoặc đơn vị không tồn tại trong một dòng: mỗi cột sai là một lỗi. */
export function findUnknownCodeIssues(
  { row, sheetRowNumber, data }: ImportRow,
  lookup: ImportCodeLookup,
  columnMatches: readonly ResolvedImportColumnMatch[],
): ImportCellIssue[] {
  const columnsToCheck = [
    { field: 'roleCodes', label: 'role', idByKey: lookup.roleIds },
    { field: 'organizationCodes', label: 'organization', idByKey: lookup.organizationIds },
  ] as const;

  const issues: ImportCellIssue[] = [];
  for (const { field, label, idByKey } of columnsToCheck) {
    const unknownCodes = data[field].filter((code) => !idByKey.has(toKey(code))).join(', ');
    if (!unknownCodes) continue;

    const column = columnMatches.find((match) => match.field === field);
    issues.push({
      row,
      sheetRowNumber,
      column: column?.matchedHeader ?? column?.header ?? field,
      columnLetter: column?.matchedColumnLetter ?? null,
      field,
      code: 'UNKNOWN_CODE',
      value: unknownCodes,
      message: `Unknown ${label} code: ${unknownCodes}`,
    });
  }
  return issues;
}
