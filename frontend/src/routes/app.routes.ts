export const ROUTES = {
  ADMIN: '/admin',
  MONITORING: '/monitoring',
} as const;

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES];
