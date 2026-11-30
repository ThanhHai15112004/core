import { z } from 'zod';
import {
  booleanQueryParam,
  createPaginationQuerySchema,
  optionalQueryParam,
} from '@packages/http/index.js';
import { IMPORT_DUPLICATE_STRATEGIES } from '@packages/kernel/index.js';
import {
  INTERNAL_REQUEST_CATEGORIES,
  INTERNAL_REQUEST_PRIORITIES,
  INTERNAL_REQUEST_STATUSES,
} from '../constants/internal-requests.constants.js';

export const createInternalRequestSchema = z.object({
  title: z.string().trim().min(3).max(255),
  description: z.string().trim().max(4000).nullable().optional(),
  categoryCode: z.enum(INTERNAL_REQUEST_CATEGORIES).default('IT_SUPPORT'),
  priorityCode: z.enum(INTERNAL_REQUEST_PRIORITIES).default('NORMAL'),
  estimatedAmount: z.number().min(0).max(1_000_000_000_000).nullable().optional(),
  organizationUnitId: z.number().int().positive().nullable().optional(),
  assigneeId: z.number().int().positive().nullable().optional(),
  attachmentFileIds: z.array(z.number().int().positive()).max(20).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  submitImmediately: z.boolean().optional(),
});

export type CreateInternalRequestInput = z.infer<typeof createInternalRequestSchema>;

export const updateInternalRequestSchema = z.object({
  title: z.string().trim().min(3).max(255).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  categoryCode: z.enum(INTERNAL_REQUEST_CATEGORIES).optional(),
  priorityCode: z.enum(INTERNAL_REQUEST_PRIORITIES).optional(),
  estimatedAmount: z.number().min(0).max(1_000_000_000_000).nullable().optional(),
  organizationUnitId: z.number().int().positive().nullable().optional(),
  assigneeId: z.number().int().positive().nullable().optional(),
  attachmentFileIds: z.array(z.number().int().positive()).max(20).optional(),
  dueDate: z.string().datetime().nullable().optional(),
});

export type UpdateInternalRequestInput = z.infer<typeof updateInternalRequestSchema>;

export const decideInternalRequestSchema = z.object({
  note: z.string().trim().max(2000).nullable().optional(),
});

export type DecideInternalRequestInput = z.infer<typeof decideInternalRequestSchema>;

export const listInternalRequestsQuerySchema = createPaginationQuerySchema().and(
  z.object({
    search: optionalQueryParam(z.string().trim().max(150)),
    statusCode: optionalQueryParam(z.enum(INTERNAL_REQUEST_STATUSES)),
    categoryCode: optionalQueryParam(z.enum(INTERNAL_REQUEST_CATEGORIES)),
    priorityCode: optionalQueryParam(z.enum(INTERNAL_REQUEST_PRIORITIES)),
    organizationUnitId: optionalQueryParam(z.coerce.number().int().positive()),
    requesterId: optionalQueryParam(z.coerce.number().int().positive()),
    sortBy: optionalQueryParam(
      z.enum(['createdAt', 'updatedAt', 'priorityCode', 'estimatedAmount', 'code', 'dueDate']),
    ),
    sortOrder: optionalQueryParam(z.enum(['ASC', 'DESC', 'asc', 'desc'])),
  }),
);

export type ListInternalRequestsQuery = z.infer<typeof listInternalRequestsQuerySchema>;

export const bulkImportInternalRequestRowSchema = z.object({
  code: z.string().trim().max(64).optional(),
  title: z.string().trim().min(3).max(255),
  description: z.string().trim().max(4000).optional(),
  categoryCode: z.string().trim().max(50).optional(),
  priorityCode: z.string().trim().max(24).optional(),
  estimatedAmount: z.coerce.number().min(0).optional(),
  organizationUnitId: z.coerce.number().int().positive().optional(),
});

export type BulkImportInternalRequestRowInput = z.infer<typeof bulkImportInternalRequestRowSchema>;

const columnMappingSchema = z.record(z.string(), z.union([z.string(), z.number().int().min(0)]));

export const previewImportInternalRequestsSchema = z.object({
  fileName: z.string().trim().max(255).optional(),
  csvContent: z.string().optional(),
  xlsxBase64: z.string().optional(),
  items: z.array(bulkImportInternalRequestRowSchema).optional(),
  columnMapping: columnMappingSchema.optional(),
  duplicateStrategy: z.enum(IMPORT_DUPLICATE_STRATEGIES).optional(),
  skipDuplicates: z.boolean().optional(),
  previewLimit: z.number().int().min(1).max(100).optional(),
});

export type PreviewImportInternalRequestsInput = z.infer<
  typeof previewImportInternalRequestsSchema
>;

export const bulkImportInternalRequestsSchema = previewImportInternalRequestsSchema.extend({
  async: z.boolean().optional(),
});

export type BulkImportInternalRequestsInput = z.infer<typeof bulkImportInternalRequestsSchema>;

export const exportInternalRequestsQuerySchema = z.object({
  format: optionalQueryParam(z.enum(['csv', 'xlsx', 'pdf'])),
  search: optionalQueryParam(z.string().trim().max(150)),
  statusCode: optionalQueryParam(z.enum(INTERNAL_REQUEST_STATUSES)),
  categoryCode: optionalQueryParam(z.enum(INTERNAL_REQUEST_CATEGORIES)),
  priorityCode: optionalQueryParam(z.enum(INTERNAL_REQUEST_PRIORITIES)),
  organizationUnitId: optionalQueryParam(z.coerce.number().int().positive()),
  limit: optionalQueryParam(z.coerce.number().int().min(1).max(100000)),
  async: optionalQueryParam(booleanQueryParam()),
  title: optionalQueryParam(z.string().trim().max(200)),
});

export type ExportInternalRequestsQuery = z.infer<typeof exportInternalRequestsQuerySchema>;
