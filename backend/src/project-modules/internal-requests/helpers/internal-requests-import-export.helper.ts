import {
  type DeclarativeExportColumn,
  type ExportRegistryService,
  type ImportColumnDefinition,
  type ImportRegistryService,
  type ImportTemplateFileResult,
  buildDeclarativeSpreadsheetExport,
  buildImportTemplateFile,
  defaultExportRegistry,
  defaultImportRegistry,
  extractMappedRowsFromMatrix,
  parseImportSpreadsheetToMatrix,
  resolveImportColumnMapping,
  validateImportRowsAndCells,
} from '@packages/kernel/index.js';
import { LocaleContext, LocaleFormatter } from '@packages/i18n/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import {
  INTERNAL_REQUESTS_PERMISSIONS,
  normalizeCategoryCode,
  normalizePriorityCode,
} from '../constants/internal-requests.constants.js';
import {
  type BulkImportInternalRequestRowInput,
  type BulkImportInternalRequestsInput,
  type ExportInternalRequestsQuery,
  bulkImportInternalRequestRowSchema,
} from '../requests/internal-requests.requests.js';
import type {
  BulkImportInternalRequestsResultResponse,
  ExportInternalRequestsResponse,
  InternalRequestResponse,
} from '../responses/internal-requests.response.js';

export const INTERNAL_REQUEST_IMPORT_COLUMNS: readonly ImportColumnDefinition[] = [
  {
    field: 'code',
    header: 'Mã yêu cầu (Tùy chọn)',
    aliases: ['code', 'ma', 'ma yeu cau', 'request_code'],
    required: false,
    width: 20,
    isText: true,
    sampleValues: ['REQ-PILOT-001', 'REQ-PILOT-002'],
  },
  {
    field: 'title',
    header: 'Tiêu đề yêu cầu*',
    aliases: ['title', 'tieu de', 'ten yeu cau', 'subject'],
    required: true,
    width: 38,
    sampleValues: ['Cấp laptop làm việc cho nhân sự mới', 'Cấp quyền truy cập VPN staging'],
  },
  {
    field: 'description',
    header: 'Mô tả chi tiết',
    aliases: ['description', 'mo ta', 'noi dung', 'detail'],
    required: false,
    width: 44,
    sampleValues: [
      'MacBook/ThinkPad 16GB RAM cho khối kỹ thuật',
      'Truy cập kiểm thử pilot 30 ngày',
    ],
  },
  {
    field: 'categoryCode',
    header: 'Phân loại',
    aliases: ['category', 'categorycode', 'phan loai', 'loai'],
    required: false,
    width: 20,
    isCenter: true,
    sampleValues: ['PROCUREMENT', 'ACCESS_REQUEST'],
  },
  {
    field: 'priorityCode',
    header: 'Mức ưu tiên',
    aliases: ['priority', 'prioritycode', 'uu tien', 'muc uu tien'],
    required: false,
    width: 16,
    isCenter: true,
    sampleValues: ['HIGH', 'NORMAL'],
  },
  {
    field: 'estimatedAmount',
    header: 'Chi phí dự kiến',
    aliases: ['estimatedamount', 'amount', 'chi phi', 'so tien', 'budget'],
    required: false,
    width: 18,
    sampleValues: [28000000, 0],
  },
  {
    field: 'organizationUnitId',
    header: 'ID Đơn vị',
    aliases: ['organizationunitid', 'org_unit_id', 'don vi', 'id don vi'],
    required: false,
    width: 14,
    isCenter: true,
    sampleValues: [1, 1],
  },
] as const;

export const INTERNAL_REQUEST_EXPORT_COLUMNS: readonly DeclarativeExportColumn<InternalRequestResponse>[] =
  [
    { field: 'stt', header: 'STT', width: 8, isCenter: true, value: (_item, idx) => idx + 1 },
    { field: 'code', header: 'Mã yêu cầu', width: 20, isText: true, value: (r) => r.code },
    { field: 'title', header: 'Tiêu đề', width: 38, value: (r) => r.title },
    {
      field: 'categoryCode',
      header: 'Phân loại',
      width: 18,
      isCenter: true,
      value: (r) => r.categoryCode,
    },
    {
      field: 'priorityCode',
      header: 'Mức ưu tiên',
      width: 14,
      isCenter: true,
      value: (r) => r.priorityCode,
    },
    {
      field: 'statusCode',
      header: 'Trạng thái',
      width: 18,
      isCenter: true,
      value: (r) => r.statusCode,
    },
    {
      field: 'estimatedAmount',
      header: 'Chi phí dự kiến',
      width: 18,
      value: (r) => (r.estimatedAmount !== null ? r.estimatedAmount : ''),
    },
    {
      field: 'requesterId',
      header: 'ID Người tạo',
      width: 14,
      isCenter: true,
      value: (r) => r.requesterId,
    },
    {
      field: 'organizationUnitId',
      header: 'ID Đơn vị',
      width: 14,
      isCenter: true,
      value: (r) => r.organizationUnitId ?? '',
    },
    {
      field: 'createdAt',
      header: 'Ngày tạo',
      width: 22,
      value: (r) => r.createdAt,
    },
  ] as const;

/** Tạo tệp mẫu Excel hoặc CSV để người dùng điền và nhập yêu cầu nội bộ hàng loạt */
export function buildInternalRequestsImportTemplate(
  format: 'csv' | 'xlsx' = 'xlsx',
): ImportTemplateFileResult {
  return buildImportTemplateFile({
    fileBaseName: 'mau_import_yeu_cau_noi_bo',
    format,
    sheetName: 'InternalRequestsTemplate',
    title: 'MẪU NHẬP HÀNG LOẠT YÊU CẦU NỘI BỘ (CORE V1 SAMPLE)',
    subtitle:
      'Hỗ trợ ánh xạ cột tự động, kiểm tra lỗi từng ô và xử lý trùng mã (SKIP/UPDATE/REJECT)',
    columns: INTERNAL_REQUEST_IMPORT_COLUMNS,
  });
}

/** Tạo tệp Excel hoặc CSV từ danh sách yêu cầu nội bộ; tệp Excel có thêm dòng ghi ngày xuất và tổng số */
export function buildInternalRequestsExportPayload(params: {
  readonly items: readonly InternalRequestResponse[];
  readonly format: 'csv' | 'xlsx';
  readonly title?: string | undefined;
}): ExportInternalRequestsResponse {
  const datePart = new Date().toISOString().slice(0, 10);
  const tz = LocaleFormatter.resolveActiveTimezone(LocaleContext.getTimezone());
  const subtitle = `Ngày xuất dữ liệu: ${LocaleFormatter.formatReportDateTime(new Date(), tz)} · Tổng số: ${params.items.length}`;

  const built = buildDeclarativeSpreadsheetExport({
    fileBaseName: `danh_sach_yeu_cau_noi_bo_${datePart}`,
    format: params.format,
    columns: INTERNAL_REQUEST_EXPORT_COLUMNS,
    items: params.items,
    sheetName: 'InternalRequests',
    title: params.title?.trim() || 'DANH SÁCH YÊU CẦU NỘI BỘ',
    subtitle,
  });

  return {
    fileName: built.fileName,
    contentType: built.contentType,
    format: built.format,
    totalExported: built.totalExported,
    csvContent: built.csvContent,
    xlsxBase64: built.xlsxBase64,
  };
}

/** Đọc tệp Excel, CSV hoặc danh sách gửi lên thành các dòng yêu cầu, kèm lỗi từng ô */
export function extractNormalizedImportRows(input: {
  readonly items?: readonly BulkImportInternalRequestRowInput[] | undefined;
  readonly csvContent?: string | undefined;
  readonly xlsxBase64?: string | undefined;
  readonly columnMapping?: Readonly<Record<string, string | number | null>> | undefined;
}): {
  readonly mapping: ReturnType<typeof resolveImportColumnMapping>;
  readonly extractedRows: ReturnType<typeof extractMappedRowsFromMatrix>;
  readonly validated: ReturnType<
    typeof validateImportRowsAndCells<BulkImportInternalRequestRowInput>
  >;
} {
  let matrix: string[][];
  if (input.xlsxBase64?.trim() || input.csvContent?.trim()) {
    matrix = parseImportSpreadsheetToMatrix({
      ...(input.xlsxBase64?.trim() ? { xlsxBase64: input.xlsxBase64.trim() } : {}),
      ...(input.csvContent?.trim() ? { csvContent: input.csvContent } : {}),
    });
  } else if (Array.isArray(input.items) && input.items.length > 0) {
    matrix = [
      INTERNAL_REQUEST_IMPORT_COLUMNS.map((c) => c.field),
      ...input.items.map((item) => [
        item.code ?? '',
        item.title ?? '',
        item.description ?? '',
        item.categoryCode ?? '',
        item.priorityCode ?? '',
        item.estimatedAmount !== undefined ? String(item.estimatedAmount) : '',
        item.organizationUnitId !== undefined ? String(item.organizationUnitId) : '',
      ]),
    ];
  } else {
    matrix = [INTERNAL_REQUEST_IMPORT_COLUMNS.map((c) => c.field)];
  }

  const mapping = resolveImportColumnMapping(
    matrix,
    INTERNAL_REQUEST_IMPORT_COLUMNS,
    input.columnMapping ?? null,
  );
  const extractedRows = extractMappedRowsFromMatrix(matrix, mapping);

  const normalizedInputs: BulkImportInternalRequestRowInput[] = extractedRows.map((row) => ({
    ...(row.rawByField['code'] ? { code: row.rawByField['code'].trim() } : {}),
    title: (row.rawByField['title'] ?? '').trim(),
    ...(row.rawByField['description'] ? { description: row.rawByField['description'].trim() } : {}),
    ...(row.rawByField['categoryCode']
      ? { categoryCode: normalizeCategoryCode(row.rawByField['categoryCode']) }
      : {}),
    ...(row.rawByField['priorityCode']
      ? { priorityCode: normalizePriorityCode(row.rawByField['priorityCode']) }
      : {}),
    ...(row.rawByField['estimatedAmount']
      ? { estimatedAmount: Number(row.rawByField['estimatedAmount']) }
      : {}),
    ...(row.rawByField['organizationUnitId']
      ? { organizationUnitId: Number(row.rawByField['organizationUnitId']) }
      : {}),
  }));

  const validated = validateImportRowsAndCells<BulkImportInternalRequestRowInput>(
    normalizedInputs,
    extractedRows,
    mapping,
    bulkImportInternalRequestRowSchema,
    ['code'],
  );

  return { mapping, extractedRows, validated };
}

/** Lấy đúng người yêu cầu; việc cũ chỉ có id thì coi như người không có vai trò nào, chỉ đụng được dữ liệu của chính họ */
function resolveRequestingActor(actor: unknown, actorId?: number): UserIdentity {
  return (actor as UserIdentity | undefined) ?? { id: actorId ?? 0, roles: [], permissions: [] };
}

/** Đăng ký cách nhập và xuất yêu cầu nội bộ để trang nhập xuất chung và worker dùng được */
export function registerInternalRequestsImportExportAdapters(params: {
  readonly importRegistry: ImportRegistryService;
  readonly exportRegistry: ExportRegistryService;
  readonly exportTemplate: (format: 'csv' | 'xlsx') => ImportTemplateFileResult;
  readonly bulkImport: (
    dto: BulkImportInternalRequestsInput,
    actor?: UserIdentity,
    options?: { readonly skipQueuePublish?: boolean; readonly skipHistoryRecord?: boolean },
  ) => Promise<BulkImportInternalRequestsResultResponse>;
  readonly exportItems: (
    query: ExportInternalRequestsQuery,
    actor?: UserIdentity,
    options?: { readonly skipQueuePublish?: boolean; readonly skipHistoryRecord?: boolean },
  ) => Promise<ExportInternalRequestsResponse>;
}): void {
  const { importRegistry, exportRegistry, exportTemplate, bulkImport, exportItems } = params;

  const profileHandler = {
    profileCode: 'internal-requests',
    module: 'internal-requests',
    columns: INTERNAL_REQUEST_IMPORT_COLUMNS,
    rowSchema: bulkImportInternalRequestRowSchema,
    uniqueKeyFields: ['code'],
    requiredPermission: INTERNAL_REQUESTS_PERMISSIONS.IMPORT,
    exportTemplate: (format: 'csv' | 'xlsx') => exportTemplate(format),
    // Dùng đúng người đang nhập để giữ phạm vi dữ liệu của họ
    executeImport: async (
      dto: Readonly<Record<string, unknown>>,
      actorId?: number,
      actor?: unknown,
    ) =>
      (await bulkImport(
        dto as unknown as BulkImportInternalRequestsInput,
        resolveRequestingActor(actor, actorId),
        { skipQueuePublish: true, skipHistoryRecord: true },
      )) as unknown as Readonly<Record<string, unknown>>,
  };

  importRegistry.registerProfile<BulkImportInternalRequestRowInput>(profileHandler);
  if (importRegistry !== defaultImportRegistry) {
    defaultImportRegistry.registerProfile<BulkImportInternalRequestRowInput>(profileHandler);
  }

  const importExecutor = {
    profileCode: 'internal-requests',
    module: 'internal-requests',
    topic: 'internal-requests.import',
    parseImportRows: (input: {
      readonly items?: readonly BulkImportInternalRequestRowInput[] | undefined;
      readonly csvContent?: string | undefined;
      readonly xlsxBase64?: string | undefined;
      readonly columnMapping?: Readonly<Record<string, string | number | null>> | undefined;
    }) => {
      if (Array.isArray(input.items) && input.items.length > 0) {
        return input.items;
      }
      const { validated } = extractNormalizedImportRows(input);
      return validated.validRows.map((v) => v.data);
    },
    executeChunkImport: async (input: {
      readonly items?: readonly BulkImportInternalRequestRowInput[] | undefined;
      readonly csvContent?: string | undefined;
      readonly xlsxBase64?: string | undefined;
      readonly columnMapping?: Readonly<Record<string, string | number | null>> | undefined;
      readonly duplicateStrategy?: 'SKIP' | 'UPDATE' | 'REJECT' | undefined;
      readonly skipDuplicates?: boolean | undefined;
      readonly actorId?: number | undefined;
      readonly actor?: unknown;
    }) => {
      const res = await bulkImport(
        {
          skipDuplicates: input.skipDuplicates ?? true,
          ...(input.duplicateStrategy ? { duplicateStrategy: input.duplicateStrategy } : {}),
          ...(input.items ? { items: [...input.items] } : {}),
          ...(input.csvContent ? { csvContent: input.csvContent } : {}),
          ...(input.xlsxBase64 ? { xlsxBase64: input.xlsxBase64 } : {}),
          ...(input.columnMapping
            ? {
                columnMapping: Object.fromEntries(
                  Object.entries(input.columnMapping).filter(
                    (entry): entry is [string, string | number] => entry[1] !== null,
                  ),
                ),
              }
            : {}),
        },
        resolveRequestingActor(input.actor, input.actorId),
        { skipQueuePublish: true, skipHistoryRecord: true },
      );

      return {
        importedCount: res.importedCount,
        updatedCount: res.updatedCount,
        skippedCount: res.skippedCount,
        failedCount: res.failedCount,
        errors: res.errors,
      };
    },
  };

  importRegistry.registerWorkerExecutor(importExecutor);
  if (importRegistry !== defaultImportRegistry) {
    defaultImportRegistry.registerWorkerExecutor(importExecutor);
  }

  const exportExecutor = {
    profileCode: 'internal-requests',
    module: 'internal-requests',
    topic: 'internal-requests.export',
    requiredPermission: INTERNAL_REQUESTS_PERMISSIONS.EXPORT,
    executeExport: async (input: {
      readonly query?: Readonly<Record<string, unknown>> | undefined;
      readonly format?: string | undefined;
      readonly actor?: UserIdentity | undefined;
      readonly actorId?: number | undefined;
      readonly historyId?: number | undefined;
      readonly jobId: string;
    }) => {
      const res = await exportItems(
        {
          ...((input.query ?? {}) as ExportInternalRequestsQuery),
          format: input.format === 'csv' ? 'csv' : 'xlsx',
          async: false,
        },
        resolveRequestingActor(input.actor, input.actorId),
        { skipQueuePublish: true, skipHistoryRecord: true },
      );
      return {
        fileName: res.fileName,
        contentType: res.contentType,
        format: res.format,
        totalExported: res.totalExported,
        csvContent: res.csvContent,
        xlsxBase64: res.xlsxBase64,
        ...(input.historyId !== undefined ? { historyId: input.historyId } : {}),
        jobId: input.jobId,
      };
    },
  };

  exportRegistry.registerWorkerExecutor(exportExecutor);
  if (exportRegistry !== defaultExportRegistry) {
    defaultExportRegistry.registerWorkerExecutor(exportExecutor);
  }
}
