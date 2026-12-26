import { z } from 'zod';
import { createPaginationQuerySchema, optionalQueryParam } from '@packages/http/index.js';

export const createSampleOrdersSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(4000).nullable().optional(),
});

/** Khi sửa thì trường nào cũng có thể bỏ trống. */
export const updateSampleOrdersSchema = createSampleOrdersSchema.partial();

export const listSampleOrdersQuerySchema = createPaginationQuerySchema().and(
  z.object({ search: optionalQueryParam(z.string().trim().max(150)) }),
);

export type CreateSampleOrdersInput = z.infer<typeof createSampleOrdersSchema>;
export type UpdateSampleOrdersInput = z.infer<typeof updateSampleOrdersSchema>;
export type ListSampleOrdersQuery = z.infer<typeof listSampleOrdersQuerySchema>;
