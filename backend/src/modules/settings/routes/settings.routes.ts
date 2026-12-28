export const SETTINGS_ROUTES = {
  ROOT: 'settings',
  SYNC: 'sync',
  GROUPS: 'groups',
  RESOLVE: 'resolve',
  BULK: 'bulk',
  HISTORY: 'history',
  DETAIL: ':key',
  KEY_SCOPES: ':key/scopes',
  KEY_HISTORY: ':key/history',
} as const;

export const MODULE_STATES_ROUTES = {
  ROOT: 'settings/modules',
  ACTIVE: 'active',
  TOGGLE: ':moduleName/toggle',
  BULK: 'bulk',
  GROUP_TOGGLE: 'groups/:groupKey/toggle',
  INFRA_TOGGLE: 'infra/:key/toggle',
} as const;
