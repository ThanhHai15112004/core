const PREFIX = 'internal-requests';

export const INTERNAL_REQUESTS_ROUTES = {
  PREFIX,
  ROOT: '/',
  STATS: '/stats',
  IMPORT_TEMPLATE: '/import/template',
  IMPORT_PREVIEW: '/import/preview',
  IMPORT_EXECUTE: '/import',
  EXPORT: '/export',
  BY_ID: '/:id',
  SUBMIT: '/:id/submit',
  APPROVE: '/:id/approve',
  REJECT: '/:id/reject',
  buildByIdPath: (id: number | string) => `/${PREFIX}/${id}`,
} as const;
