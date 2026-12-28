import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  AppException,
  defaultModuleStateRegistry,
  ImportRegistryService,
  NotFoundAppException,
  SettingRegistryService,
  buildImportPreviewResult,
  buildImportTemplateFile,
  defaultImportRegistry,
  defaultSettingRegistry,
  parseDeclarativeImportPayload,
  pickQueuedImportActor,
  resolveImportDuplicateStrategy,
  validateImportRowsAndCells,
  type ExistingDuplicateMatch,
  type ImportCellIssue,
  type ImportDuplicateStrategy,
  type ImportHistoryRecord,
  type ImportPayloadInput,
  type ImportPreviewResult,
  type ImportProgressSnapshot,
  type ResolvedImportColumnMatch,
} from '@packages/kernel/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import {
  BaseMessagePublisherProvider,
  JOB_PRIORITIES,
  QUEUES,
  type MessageEnvelope,
} from '@packages/messaging/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import {
  type IOrganizationsPublicService,
  ORGANIZATIONS_PUBLIC_SERVICE,
} from '@modules/organizations/contracts/index.js';
import { type IRolesPublicService, ROLES_PUBLIC_SERVICE } from '@modules/roles/contracts/index.js';
import { USER_STATUS, resolveVietnameseNameParts } from '../contracts/index.js';
import type { UserEntity } from '../entities/user.entity.js';
import { UserRepository } from '../repositories/user.repository.js';
import { UsersService } from '../services/users.service.js';
import {
  type BulkImportUserRowInput,
  type BulkImportUsersRequest,
  type ListUserImportHistoriesQuery,
  type PreviewImportUsersRequest,
  bulkImportUserRowSchema,
} from '../requests/users.requests.js';
import type {
  BulkImportUsersErrorItem,
  BulkImportUsersResultResponse,
} from '../responses/users.response.js';
import { USER_IMPORT_TEMPLATE_COLUMNS } from '../export/user-export.formatter.js';
import {
  findIdsByCodes,
  findUnknownCodeIssues,
  loadImportCodes,
} from './user-import-codes.helper.js';
import {
  type ImportRowRefusal,
  findChangedRoles,
  findImportRowRefusal,
  loadCurrentRoles,
} from './user-import-permission.helper.js';
import { USER_IMPORT_COLUMNS, mapExtractedUserImportRow } from './user-import.parser.js';

const DEFAULT_BULK_PASSWORD = 'Abcd@454647#';
const USERS_IMPORT_PROFILE_CODE = 'users';

/** Gộp mọi lỗi của một dòng thành một mục trong kết quả import (vị trí lấy theo lỗi đầu tiên). */
function toRowError(
  identifier: string,
  rowIssues: readonly ImportCellIssue[],
): BulkImportUsersErrorItem {
  const { row, sheetRowNumber, field, column, columnLetter, code, value } = rowIssues[0]!;
  const message = rowIssues.map((issue) => issue.message).join('; ');
  return { row, sheetRowNumber, identifier, field, column, columnLetter, code, value, message };
}

@Injectable()
export class UserImportService {
  private readonly logger = new Logger(UserImportService.name);
  private readonly settingRegistry: SettingRegistryService;
  private readonly importRegistry: ImportRegistryService;

  constructor(
    private readonly usersService: UsersService,
    private readonly userRepository: UserRepository,
    @Inject(ROLES_PUBLIC_SERVICE)
    private readonly rolesPublicService: IRolesPublicService,
    @Optional()
    @Inject(ORGANIZATIONS_PUBLIC_SERVICE)
    private readonly organizationsPublicService: IOrganizationsPublicService | null = null,
    @Optional() settingRegistry?: SettingRegistryService,
    @Optional()
    private readonly messagePublisher?: BaseMessagePublisherProvider | null,
    @Optional() importRegistry?: ImportRegistryService,
    @Optional() private readonly i18n: CoreI18nService = new CoreI18nService(),
  ) {
    this.settingRegistry = settingRegistry ?? defaultSettingRegistry;
    this.importRegistry = importRegistry ?? defaultImportRegistry;
    this.registerUsersImportProfile();
  }

  /** Đăng ký profile Import người dùng và Worker Executor vào `ImportRegistryService` dùng chung (Mục 8.2) */
  private registerUsersImportProfile(): void {
    const profileHandler = {
      profileCode: USERS_IMPORT_PROFILE_CODE,
      module: 'users',
      columns: USER_IMPORT_COLUMNS,
      rowSchema: bulkImportUserRowSchema,
      uniqueKeyFields: ['email', 'username'],
      requiredPermission: 'users.import',
      exportTemplate: (format: 'csv' | 'xlsx') =>
        buildImportTemplateFile({
          fileBaseName: 'mau_import_nhan_vien',
          format,
          columns: USER_IMPORT_TEMPLATE_COLUMNS,
        }),
      findExistingDuplicates: (
        rows: ReadonlyArray<{ readonly row: number; readonly data: BulkImportUserRowInput }>,
      ) => this.findExistingUserDuplicates(rows),
      previewImport: (dto: ImportPayloadInput<BulkImportUserRowInput>) =>
        this.previewImport(dto as never),
      // Dùng đúng người đang nhập để giữ phạm vi dữ liệu và quyền gán vai trò của họ
      executeImport: async (
        dto: Readonly<Record<string, unknown>>,
        actorId?: number,
        actor?: unknown,
      ) =>
        (await this.bulkImport(
          dto as never,
          actorId,
          undefined,
          actor as UserIdentity | undefined,
        )) as unknown as Readonly<Record<string, unknown>>,
    };
    this.importRegistry.registerProfile<BulkImportUserRowInput>(profileHandler);
    if (this.importRegistry !== defaultImportRegistry) {
      defaultImportRegistry.registerProfile<BulkImportUserRowInput>(profileHandler);
    }

    const workerExecutor = {
      profileCode: USERS_IMPORT_PROFILE_CODE,
      module: 'users',
      topic: 'users.import',
      parseImportRows: (input: {
        readonly items?: readonly BulkImportUserRowInput[] | undefined;
        readonly csvContent?: string | undefined;
        readonly xlsxBase64?: string | undefined;
        readonly columnMapping?: Record<string, string | number | null> | undefined;
        readonly duplicateStrategy?: ImportDuplicateStrategy | undefined;
        readonly skipDuplicates?: boolean | undefined;
      }) =>
        this.parseImportRows({
          skipDuplicates: input.skipDuplicates ?? true,
          ...(input.duplicateStrategy ? { duplicateStrategy: input.duplicateStrategy } : {}),
          ...(input.columnMapping
            ? {
                columnMapping: Object.fromEntries(
                  Object.entries(input.columnMapping).filter(
                    (entry): entry is [string, string | number] => entry[1] !== null,
                  ),
                ),
              }
            : {}),
          ...(input.csvContent ? { csvContent: input.csvContent } : {}),
          ...(input.xlsxBase64 ? { xlsxBase64: input.xlsxBase64 } : {}),
          ...(input.items ? { items: [...input.items] } : {}),
        }),
      executeChunkImport: async (input: {
        readonly items?: readonly BulkImportUserRowInput[] | undefined;
        readonly skipDuplicates?: boolean | undefined;
        readonly duplicateStrategy?: ImportDuplicateStrategy | undefined;
        readonly defaultPassword?: string | undefined;
        readonly actorId?: number | undefined;
        readonly actor?: unknown;
        readonly options?:
          | {
              readonly skipQueuePublish?: boolean | undefined;
              readonly skipHistoryRecord?: boolean | undefined;
            }
          | undefined;
      }) =>
        this.bulkImport(
          {
            items: input.items ? [...input.items] : [],
            skipDuplicates: input.skipDuplicates ?? true,
            ...(input.duplicateStrategy ? { duplicateStrategy: input.duplicateStrategy } : {}),
            ...(input.defaultPassword !== undefined
              ? { defaultPassword: input.defaultPassword }
              : {}),
          },
          input.actorId,
          input.options ?? { skipQueuePublish: true, skipHistoryRecord: true },
          input.actor as UserIdentity | undefined,
        ),
    };

    this.importRegistry.registerWorkerExecutor(workerExecutor);
    if (this.importRegistry !== defaultImportRegistry) {
      defaultImportRegistry.registerWorkerExecutor(workerExecutor);
    }
  }

  /**
   * Tra cứu hàng loạt (Batch IN query) toàn bộ người dùng đã tồn tại theo danh sách email & username
   * để loại bỏ triệt để N+1 query khi Preview hoặc Bulk Import.
   */
  private async batchResolveExistingUsers(
    items: ReadonlyArray<{ readonly email: string; readonly username: string }>,
  ): Promise<{
    readonly byEmail: Map<string, UserEntity>;
    readonly byUsername: Map<string, UserEntity>;
  }> {
    const uniqueEmails = [
      ...new Set(items.map((item) => item.email.trim().toLowerCase()).filter(Boolean)),
    ];
    const uniqueUsernames = [
      ...new Set(items.map((item) => item.username.trim().toLowerCase()).filter(Boolean)),
    ];

    const byEmail = new Map<string, UserEntity>();
    const byUsername = new Map<string, UserEntity>();

    if (uniqueEmails.length === 0 && uniqueUsernames.length === 0) {
      return { byEmail, byUsername };
    }

    const [foundByEmails, foundByUsernames] = await Promise.all([
      typeof this.userRepository.findByEmails === 'function'
        ? this.userRepository.findByEmails(uniqueEmails, true)
        : Promise.all(uniqueEmails.map((email) => this.userRepository.findByEmail(email, true))),
      typeof this.userRepository.findByUsernames === 'function'
        ? this.userRepository.findByUsernames(uniqueUsernames, true)
        : Promise.all(
            uniqueUsernames.map((username) => this.userRepository.findByUsername(username, true)),
          ),
    ]);

    for (const user of foundByEmails) {
      if (user?.email) {
        byEmail.set(user.email.trim().toLowerCase(), user);
      }
    }
    for (const user of foundByUsernames) {
      if (user?.username) {
        byUsername.set(user.username.trim().toLowerCase(), user);
      }
    }

    return { byEmail, byUsername };
  }

  /** Kiểm tra trùng lặp email/username trong DB cho tập dòng hợp lệ (Batch 1 lần chống N+1 query) */
  private async findExistingUserDuplicates(
    rows: ReadonlyArray<{ readonly row: number; readonly data: BulkImportUserRowInput }>,
  ): Promise<ReadonlyMap<number, ExistingDuplicateMatch>> {
    const matches = new Map<number, ExistingDuplicateMatch>();
    if (rows.length === 0) {
      return matches;
    }

    const { byEmail, byUsername } = await this.batchResolveExistingUsers(
      rows.map((item) => item.data),
    );

    for (const item of rows) {
      const normalizedEmail = item.data.email.trim().toLowerCase();
      const normalizedUsername = item.data.username.trim().toLowerCase();
      const existingEmail = byEmail.get(normalizedEmail);
      const existingUsername = byUsername.get(normalizedUsername);

      if (existingEmail) {
        matches.set(item.row, {
          existingId: Number(existingEmail.id),
          matchedField: 'email',
          matchedValue: normalizedEmail,
        });
      } else if (existingUsername) {
        matches.set(item.row, {
          existingId: Number(existingUsername.id),
          matchedField: 'username',
          matchedValue: normalizedUsername,
        });
      }
    }
    return matches;
  }

  /** Giải mã dữ liệu đầu vào (.xlsx base64, CSV hoặc mảng JSON) thành danh sách dòng import qua Declarative Import Engine */
  public parseImportRows(dto: BulkImportUsersRequest): BulkImportUserRowInput[] {
    return this.parseImportDataWithMatrixContext(dto).rows;
  }

  /** Phân tích dữ liệu kèm thông tin ánh xạ cột (`mapping`) và toạ độ dòng/ô (`extractedRows`) */
  private parseImportDataWithMatrixContext(dto: BulkImportUsersRequest) {
    return parseDeclarativeImportPayload({
      dto,
      columns: USER_IMPORT_COLUMNS,
      mapRawRow: mapExtractedUserImportRow,
      invalidXlsxErrorKey: 'users.invalidXlsxFile',
    });
  }

  /**
   * 8.2.3, 8.2.4, 8.2.5 — Xem trước dữ liệu trước khi nhập (Preview / Dry-run):
   * Hiển thị bảng ánh xạ cột, các dòng mẫu, lỗi chi tiết theo từng dòng/cột và số dòng sẽ Tạo mới / Cập nhật / Bỏ qua / Từ chối.
   */
  public async previewImport(
    dto: PreviewImportUsersRequest,
  ): Promise<ImportPreviewResult<BulkImportUserRowInput>> {
    const duplicateStrategy = resolveImportDuplicateStrategy(
      dto.duplicateStrategy,
      dto.skipDuplicates,
    );
    const { mapping, extractedRows, rows } = this.parseImportDataWithMatrixContext(dto);
    const { validRows, issues } = validateImportRowsAndCells(
      rows,
      extractedRows,
      mapping,
      bulkImportUserRowSchema,
      ['email', 'username'],
    );
    const existingDuplicates = await this.findExistingUserDuplicates(validRows);

    const codeLookup = await loadImportCodes(
      validRows,
      this.rolesPublicService,
      this.organizationsPublicService,
    );
    const unknownCodeIssues = validRows
      .filter(({ row }) => !existingDuplicates.has(row) || duplicateStrategy === 'UPDATE')
      .flatMap((validRow) => findUnknownCodeIssues(validRow, codeLookup, mapping.matches));

    return buildImportPreviewResult({
      profileCode: USERS_IMPORT_PROFILE_CODE,
      mapping,
      extractedRows,
      validRows,
      validationIssues: [...issues, ...unknownCodeIssues],
      existingDuplicates,
      duplicateStrategy,
      ...(dto.previewLimit !== undefined ? { previewLimit: dto.previewLimit } : {}),
    });
  }

  /** Đẩy công việc Import người dùng hàng loạt vào hàng đợi `system.heavy` để Worker xử lý theo lô */
  public async enqueueBulkImport(
    dto: BulkImportUsersRequest,
    actorId?: number,
    existingHistoryId?: number,
    actor?: UserIdentity,
  ): Promise<MessageEnvelope<{
    readonly operation: 'import';
    readonly executeInWorker: true;
    readonly totalItems: number;
    readonly items: readonly BulkImportUserRowInput[];
    readonly defaultPassword?: string | undefined;
    readonly skipDuplicates?: boolean | undefined;
    readonly duplicateStrategy?: ImportDuplicateStrategy | undefined;
    readonly columnMapping?: Readonly<Record<string, string | number | null>> | undefined;
    readonly fileName?: string | undefined;
    readonly historyId?: number | undefined;
    readonly actorId?: number | undefined;
    readonly actor?: UserIdentity | undefined;
  }> | null> {
    if (!this.messagePublisher) return null;
    const { format, rows: rawRows } = this.parseImportDataWithMatrixContext(dto);
    const duplicateStrategy = resolveImportDuplicateStrategy(
      dto.duplicateStrategy,
      dto.skipDuplicates,
    );
    const historyRecord =
      existingHistoryId !== undefined
        ? this.importRegistry.getHistoryById(existingHistoryId)
        : this.importRegistry.startImportHistory({
            profileCode: USERS_IMPORT_PROFILE_CODE,
            module: 'users',
            fileName: dto.fileName ?? `users_import_${Date.now()}.${format}`,
            format,
            duplicateStrategy,
            actorId: actorId ?? null,
            totalRows: rawRows.length,
            status: 'QUEUED',
            columnMapping: dto.columnMapping ?? null,
          });

    const publishing = this.messagePublisher.publish(
      'users.import',
      {
        operation: 'import' as const,
        executeInWorker: true as const,
        totalItems: rawRows.length,
        items: rawRows,
        ...(dto.defaultPassword !== undefined ? { defaultPassword: dto.defaultPassword } : {}),
        ...(dto.skipDuplicates !== undefined ? { skipDuplicates: dto.skipDuplicates } : {}),
        duplicateStrategy,
        ...(dto.columnMapping !== undefined ? { columnMapping: dto.columnMapping } : {}),
        ...(dto.fileName !== undefined ? { fileName: dto.fileName } : {}),
        ...(historyRecord ? { historyId: historyRecord.id } : {}),
        ...(actorId !== undefined ? { actorId } : {}),
        ...(actor ? { actor: pickQueuedImportActor(actor) } : {}),
      },
      QUEUES.SYSTEM_HEAVY,
      {
        priority: JOB_PRIORITIES.LOW,
        index: {
          operation: 'import',
          totalRows: rawRows.length,
          duplicateStrategy,
          ...(historyRecord ? { historyId: historyRecord.id } : {}),
          ...(actorId !== undefined ? { actorId } : {}),
        },
      },
    );

    // Gửi vào hàng đợi không được thì lịch sử phải ghi là thất bại, không để treo "đang chờ"
    const envelope = await publishing.catch((err: unknown) => {
      if (historyRecord) {
        this.importRegistry.updateImportHistory(historyRecord.id, {
          status: 'FAILED',
          completedAt: new Date().toISOString(),
        });
      }
      throw err;
    });

    if (historyRecord && envelope?.id) {
      this.importRegistry.updateImportHistory(historyRecord.id, {
        jobId: envelope.id,
        status: 'QUEUED',
      });
    }

    return envelope;
  }

  /**
   * Nhập người dùng hàng loạt từ file Excel (.xlsx base64), chuỗi CSV hoặc mảng JSON (Mục 3.1.7 & 8.2).
   * Hỗ trợ đầy đủ:
   * - Ánh xạ cột động (`columnMapping`)
   * - Kiểm tra lỗi theo từng dòng và cột (`row`, `sheetRowNumber`, `column`, `columnLetter`, `field`, `code`, `value`, `message`)
   * - Xử lý trùng lặp theo 3 chiến lược: `SKIP` (bỏ qua), `UPDATE` (cập nhật), `REJECT` (từ chối)
   * - Chạy nền qua Queue (`async: true`) + theo dõi tiến độ & lưu lịch sử Import
   * - Kiểm tra quyền theo `actor` như khi làm tay; không có `actor` thì chỉ tạo được người mới không kèm vai trò
   */
  public async bulkImport(
    dto: BulkImportUsersRequest,
    actorId?: number,
    options?: {
      readonly skipQueuePublish?: boolean | undefined;
      readonly skipHistoryRecord?: boolean | undefined;
    },
    actor?: UserIdentity,
  ): Promise<BulkImportUsersResultResponse> {
    const duplicateStrategy = resolveImportDuplicateStrategy(
      dto.duplicateStrategy,
      dto.skipDuplicates,
    );
    const {
      format,
      mapping,
      extractedRows,
      rows: rawRows,
    } = this.parseImportDataWithMatrixContext(dto);

    // 8.2.7 — Nếu yêu cầu chạy bất đồng bộ qua Queue (`async: true`), đẩy vào `system.heavy` và trả về ngay không treo request
    if (
      dto.async === true &&
      !options?.skipQueuePublish &&
      this.messagePublisher &&
      defaultModuleStateRegistry.isInfraEnabled('queue')
    ) {
      const history = this.importRegistry.startImportHistory({
        profileCode: USERS_IMPORT_PROFILE_CODE,
        module: 'users',
        fileName: dto.fileName ?? `users_import_${Date.now()}.${format}`,
        format,
        duplicateStrategy,
        actorId: actorId ?? null,
        totalRows: rawRows.length,
        status: 'QUEUED',
        columnMapping: dto.columnMapping ?? null,
      });
      const envelope = await this.enqueueBulkImport(dto, actorId, history.id, actor);
      return {
        totalRows: rawRows.length,
        importedCount: 0,
        updatedCount: 0,
        successCount: 0,
        skippedCount: 0,
        failedCount: 0,
        remainingCount: rawRows.length,
        duplicateStrategy,
        historyId: history.id,
        jobId: envelope?.id ?? null,
        status: 'QUEUED',
        importedUserIds: [],
        updatedUserIds: [],
        errors: [],
      };
    }

    const historyRecord = !options?.skipHistoryRecord
      ? this.importRegistry.startImportHistory({
          profileCode: USERS_IMPORT_PROFILE_CODE,
          module: 'users',
          fileName: dto.fileName ?? `users_import_${Date.now()}.${format}`,
          format,
          duplicateStrategy,
          actorId: actorId ?? null,
          totalRows: rawRows.length,
          status: 'PROCESSING',
          columnMapping: dto.columnMapping ?? null,
        })
      : null;

    const errors: BulkImportUsersErrorItem[] = [];
    const historyIssues: ImportCellIssue[] = [];
    const importedUserIds: number[] = [];
    const updatedUserIds: number[] = [];
    let skippedCount = 0;

    // 8.2.5 — Kiểm tra lỗi chi tiết theo từng dòng và cột + phát hiện trùng ngay trong file
    const { validRows, issues: cellValidationIssues } = validateImportRowsAndCells(
      rawRows,
      extractedRows,
      mapping,
      bulkImportUserRowSchema,
      ['email', 'username'],
    );

    const issuesByRow = new Map<number, ImportCellIssue[]>();
    for (const iss of cellValidationIssues) {
      const list = issuesByRow.get(iss.row) ?? [];
      list.push(iss);
      issuesByRow.set(iss.row, list);
      historyIssues.push(iss);
    }

    for (const [rowNumber, rowIssues] of issuesByRow.entries()) {
      if (
        duplicateStrategy === 'SKIP' &&
        rowIssues.every((iss) => iss.code === 'DUPLICATE_IN_FILE')
      ) {
        skippedCount++;
        continue;
      }
      const raw = rawRows[rowNumber - 1];
      const identifier = raw?.email || raw?.username || `row-${rowNumber}`;
      errors.push(toRowError(identifier, rowIssues));
    }

    const codeLookup = await loadImportCodes(
      validRows,
      this.rolesPublicService,
      this.organizationsPublicService,
    );
    const matchByField = new Map(mapping.matches.map((m) => [m.field, m]));

    // Tra cứu hàng loạt (Batch IN query) toàn bộ email & username của các dòng hợp lệ 1 lần để chống N+1 query
    const { byEmail: existingUserByEmail, byUsername: existingUserByUsername } =
      await this.batchResolveExistingUsers(validRows.map((item) => item.data));

    // File có ghi đè vai trò thì cần biết vai trò hiện có, để biết dòng nào thêm hoặc gỡ vai trò đặc quyền
    const replacesRoles = duplicateStrategy === 'UPDATE' && codeLookup.roles.length > 0;
    const existingUsers = [...existingUserByEmail.values(), ...existingUserByUsername.values()];
    const existingUserIds = [...new Set(existingUsers.map((user) => Number(user.id)))];
    const currentRolesByUser = await loadCurrentRoles(
      replacesRoles ? existingUserIds : [],
      this.rolesPublicService,
    );

    for (const validItem of validRows) {
      const rowNumber = validItem.row;
      const sheetRowNumber = validItem.sheetRowNumber;
      const validRow = validItem.data;
      const identifier = validRow.email || validRow.username || `row-${rowNumber}`;
      const normalizedEmail = validRow.email.trim().toLowerCase();
      const normalizedUsername = validRow.username.trim().toLowerCase();

      const existingEmail = existingUserByEmail.get(normalizedEmail) ?? null;
      const existingUsername = existingUserByUsername.get(normalizedUsername) ?? null;

      const existingUser = existingEmail ?? existingUsername;
      const willSaveRow = !existingUser || duplicateStrategy === 'UPDATE';

      // Dòng sắp được lưu mà có mã vai trò/đơn vị không tồn tại: báo lỗi, không lưu thiếu.
      if (willSaveRow) {
        const unknownCodeIssues = findUnknownCodeIssues(validItem, codeLookup, mapping.matches);
        if (unknownCodeIssues.length > 0) {
          historyIssues.push(...unknownCodeIssues);
          errors.push(toRowError(identifier, unknownCodeIssues));
          continue;
        }
      }

      const roleIds = findIdsByCodes(validRow.roleCodes, codeLookup.roleIds);

      // Người nhập không được phép làm việc này khi làm tay thì dòng đó cũng bị từ chối, chưa ghi gì
      const newRoles = codeLookup.roles.filter((role) => roleIds.includes(Number(role.id)));
      const currentRoles = existingUser ? currentRolesByUser.get(Number(existingUser.id)) : [];
      const refusal = willSaveRow
        ? findImportRowRefusal({
            actor,
            isUpdate: existingUser !== null,
            changedRoles: findChangedRoles(newRoles, currentRoles ?? []),
          })
        : null;
      if (refusal) {
        const refusedIssue: ImportCellIssue = {
          row: rowNumber,
          sheetRowNumber,
          ...this.toRefusedCell(refusal, matchByField.get('roleCodes'), identifier),
        };
        historyIssues.push(refusedIssue);
        errors.push(toRowError(identifier, [refusedIssue]));
        continue;
      }

      const matchedOrgIds = findIdsByCodes(validRow.organizationCodes, codeLookup.organizationIds);

      const organizationUnits = matchedOrgIds.map((organizationUnitId, idx) => ({
        organizationUnitId,
        isPrimary: idx === 0,
        positionTitle: idx === 0 ? (validRow.positionTitle ?? null) : null,
      }));

      // Tạo mới mà file không có tên thì lấy tạm username; cập nhật thì giữ tên cũ
      const hasName = Boolean(validRow.fullName || validRow.firstName || validRow.lastName);
      const nameParts = resolveVietnameseNameParts({
        firstName: validRow.firstName,
        lastName: validRow.lastName,
        fullName: hasName ? validRow.fullName : validRow.username,
      });

      // 8.2.6 — Xử lý dữ liệu trùng theo 3 chiến lược: SKIP | UPDATE | REJECT
      if (existingUser) {
        if (duplicateStrategy === 'SKIP') {
          skippedCount++;
          continue;
        }

        if (duplicateStrategy === 'UPDATE') {
          try {
            const targetUserId = Number(existingUser.id);
            await this.usersService.update(
              targetUserId,
              {
                ...(hasName ? nameParts : {}),
                ...(validRow.phone !== undefined ? { phone: validRow.phone } : {}),
              },
              actorId,
              actor,
            );
            if (roleIds.length > 0) {
              // Nhập từ file không xác thực lại được: vai trò đặc quyền đã bị chặn ở bước kiểm tra phía trên
              await this.usersService.assignRoles(targetUserId, { roleIds }, actorId, actor, {
                bypassStepUpForInternalSystem: true,
              });
            }
            if (organizationUnits.length > 0) {
              await this.usersService.assignOrganizations(
                targetUserId,
                { organizationUnits },
                actorId,
                actor,
              );
            }
            updatedUserIds.push(targetUserId);
          } catch (err: unknown) {
            const message = this.describeError(err, 'Failed to update existing user');
            const issue: ImportCellIssue = {
              row: rowNumber,
              sheetRowNumber,
              column: null,
              columnLetter: null,
              field: existingEmail ? 'email' : 'username',
              code: 'UPDATE_FAILED',
              value: identifier,
              message,
            };
            historyIssues.push(issue);
            errors.push({
              row: rowNumber,
              sheetRowNumber,
              identifier,
              field: issue.field,
              column: null,
              columnLetter: null,
              code: 'UPDATE_FAILED',
              value: identifier,
              message,
            });
          }
          continue;
        }

        // duplicateStrategy === 'REJECT'
        const dupField = existingEmail ? 'email' : 'username';
        const colMatch = matchByField.get(dupField);
        const dupMessage = existingEmail
          ? `Duplicate email: ${normalizedEmail}`
          : `Duplicate username: ${normalizedUsername}`;
        const dupIssue: ImportCellIssue = {
          row: rowNumber,
          sheetRowNumber,
          column: colMatch?.matchedHeader ?? colMatch?.header ?? dupField,
          columnLetter: colMatch?.matchedColumnLetter ?? null,
          field: dupField,
          code: 'DUPLICATE_IN_DB',
          value: existingEmail ? normalizedEmail : normalizedUsername,
          message: dupMessage,
        };
        historyIssues.push(dupIssue);
        errors.push({
          row: rowNumber,
          sheetRowNumber,
          identifier,
          field: dupIssue.field,
          column: dupIssue.column,
          columnLetter: dupIssue.columnLetter,
          code: dupIssue.code,
          value: dupIssue.value,
          message: dupMessage,
        });
        continue;
      }

      const fallbackPassword =
        this.settingRegistry.getString(
          'users.import.default_password',
          matchedOrgIds[0] ? { organizationUnitId: matchedOrgIds[0] } : undefined,
          DEFAULT_BULK_PASSWORD,
        ) || DEFAULT_BULK_PASSWORD;

      try {
        const created = await this.usersService.create(
          {
            username: normalizedUsername,
            email: normalizedEmail,
            firstName: nameParts.firstName,
            lastName: nameParts.lastName,
            fullName: nameParts.fullName,
            phone: validRow.phone ?? null,
            password: validRow.password || dto.defaultPassword || fallbackPassword,
            status: validRow.status ?? USER_STATUS.ACTIVE,
            roleIds,
            organizationUnits,
          },
          actorId,
          actor,
        );
        importedUserIds.push(Number(created.id));
      } catch (err: unknown) {
        const message = this.describeError(err, 'Failed to import user row');
        const createIssue: ImportCellIssue = {
          row: rowNumber,
          sheetRowNumber,
          column: null,
          columnLetter: null,
          field: null,
          code: 'CREATE_FAILED',
          value: identifier,
          message,
        };
        historyIssues.push(createIssue);
        errors.push({
          row: rowNumber,
          sheetRowNumber,
          identifier,
          field: null,
          column: null,
          columnLetter: null,
          code: 'CREATE_FAILED',
          value: identifier,
          message,
        });
      }
    }

    const createdCount = importedUserIds.length;
    const updatedCount = updatedUserIds.length;
    const successCount = createdCount + updatedCount;
    const failedCount = errors.length;
    const finalStatus =
      failedCount === 0 ? 'COMPLETED' : successCount > 0 || skippedCount > 0 ? 'PARTIAL' : 'FAILED';

    let publishedJobId: string | null = null;
    if (!options?.skipQueuePublish && this.messagePublisher) {
      const env = await this.messagePublisher
        .publish(
          'users.import',
          {
            operation: 'import' as const,
            executeInWorker: false as const,
            totalItems: rawRows.length,
            importedCount: createdCount,
            updatedCount,
            successCount,
            skippedCount,
            failedCount,
            duplicateStrategy,
            ...(dto.skipDuplicates !== undefined ? { skipDuplicates: dto.skipDuplicates } : {}),
            ...(historyRecord ? { historyId: historyRecord.id } : {}),
            ...(actorId !== undefined ? { actorId } : {}),
          },
          QUEUES.SYSTEM_HEAVY,
          {
            priority: JOB_PRIORITIES.LOW,
            index: {
              operation: 'import',
              totalRows: rawRows.length,
              importedCount: createdCount,
              updatedCount,
              duplicateStrategy,
            },
          },
        )
        .catch((err) => {
          this.logger.warn(
            `Failed to publish user import telemetry job: ${err instanceof Error ? err.message : String(err)}`,
          );
          return null;
        });
      publishedJobId = env?.id ?? null;
    }

    if (historyRecord) {
      this.importRegistry.updateImportHistory(historyRecord.id, {
        ...(publishedJobId ? { jobId: publishedJobId } : {}),
        status: finalStatus,
        totalRows: rawRows.length,
        processedRows: rawRows.length,
        createdCount,
        updatedCount,
        skippedCount,
        failedCount,
        errors: historyIssues,
        completedAt: new Date().toISOString(),
      });
    }

    return {
      totalRows: rawRows.length,
      importedCount: createdCount,
      updatedCount,
      successCount,
      skippedCount,
      failedCount,
      remainingCount: 0,
      duplicateStrategy,
      ...(historyRecord ? { historyId: historyRecord.id } : {}),
      ...(publishedJobId ? { jobId: publishedJobId } : {}),
      status: finalStatus,
      importedUserIds,
      updatedUserIds,
      errors,
    };
  }

  /** Ô bị từ chối trong file: cột vai trò nếu lỗi do vai trò, còn lại là cả dòng */
  private toRefusedCell(
    refusal: ImportRowRefusal,
    roleColumn: ResolvedImportColumnMatch | undefined,
    identifier: string,
  ): Omit<ImportCellIssue, 'row' | 'sheetRowNumber'> {
    const message = this.i18n.t(refusal.messageKey, { roles: refusal.roleCodes });
    if (refusal.code === 'UPDATE_NOT_ALLOWED') {
      return {
        column: null,
        columnLetter: null,
        field: null,
        code: refusal.code,
        value: identifier,
        message,
      };
    }
    return {
      column: roleColumn?.matchedHeader ?? roleColumn?.header ?? 'roleCodes',
      columnLetter: roleColumn?.matchedColumnLetter ?? null,
      field: 'roleCodes',
      code: refusal.code,
      value: refusal.roleCodes,
      message,
    };
  }

  /** Câu báo lỗi để người nhập đọc được; lỗi của hệ thống chỉ mang khóa dịch nên phải dịch ra */
  private describeError(error: unknown, fallback: string): string {
    if (error instanceof AppException) return this.i18n.t(error.message, error.messageParams);
    return error instanceof Error ? error.message : fallback;
  }

  /** 8.2.8 — Xem tiến độ Import (số dòng thành công, lỗi và còn lại) theo `jobId` hoặc `historyId` */
  public getImportJobProgress(jobIdOrHistoryId: string | number): ImportProgressSnapshot {
    const progress = this.importRegistry.getProgress(jobIdOrHistoryId);
    if (!progress) {
      throw new NotFoundAppException('users.importJobNotFound', { id: jobIdOrHistoryId });
    }
    return progress;
  }

  /** 8.2.9 — Truy vấn danh sách lịch sử Import người dùng (File, người thực hiện và kết quả) */
  public listImportHistories(query?: ListUserImportHistoriesQuery): ImportHistoryRecord[] {
    return this.importRegistry.listHistories({
      profileCode: USERS_IMPORT_PROFILE_CODE,
      module: 'users',
      ...(query?.actorId !== undefined ? { actorId: query.actorId } : {}),
      ...(query?.status !== undefined ? { status: query.status } : {}),
      ...(query?.limit !== undefined ? { limit: query.limit } : {}),
    });
  }

  /** 8.2.9 — Xem chi tiết 1 bản ghi lịch sử Import theo ID */
  public getImportHistoryById(historyId: number): ImportHistoryRecord {
    const record = this.importRegistry.getHistoryById(historyId);
    if (!record || record.profileCode !== USERS_IMPORT_PROFILE_CODE) {
      throw new NotFoundAppException('users.importHistoryNotFound', { id: historyId });
    }
    return record;
  }
}
