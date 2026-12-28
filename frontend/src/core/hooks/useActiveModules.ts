import { useMemo } from 'react';
import { useLiveQuery } from '../data/useLiveQuery';
import { MODULE_SWITCH_KEYS, moduleSwitchApi, type ActiveModules } from '../services/module-switch.api';

/** Mọi module của trang giám sát; tắt hết các module này thì trang giám sát cũng ẩn. */
export const MONITORING_MODULES: readonly string[] = [
  'system-ops',
  'runtimes',
  'performance',
  'traffic',
  'metrics-ops',
  'logs-ops',
  'incidents-ops',
  'database-ops',
  'cache-ops',
  'storage-ops',
  'messaging-ops',
  'worker-ops',
  'jobs-ops',
  'scheduler-ops',
  'http-client-ops',
  'backup-ops',
  'dr-ops',
];

export interface ActiveModulesView {
  readonly isActive: (moduleName: string) => boolean;
  /** Có ít nhất một module đang bật; danh sách rỗng nghĩa là không cần module nào. */
  readonly isAnyActive: (moduleNames: readonly string[]) => boolean;
}

/**
 * Cho biết module nào đang bật để ẩn/hiện menu, trang và tab.
 * Đang tải hoặc tải lỗi thì coi như bật hết, để không bao giờ khóa người quản trị ở ngoài.
 */
export function useActiveModules(request?: (path: string) => Promise<ActiveModules>): ActiveModulesView {
  const { data, isError } = useLiveQuery(
    MODULE_SWITCH_KEYS.active,
    () => moduleSwitchApi.getActive(request),
    { tier: 'slow' },
  );
  const enabledModules = isError ? undefined : data?.enabledModules;

  return useMemo(() => {
    const isActive = (moduleName: string) => !enabledModules || enabledModules.includes(moduleName);
    return {
      isActive,
      isAnyActive: (moduleNames) => moduleNames.length === 0 || moduleNames.some(isActive),
    };
  }, [enabledModules]);
}
