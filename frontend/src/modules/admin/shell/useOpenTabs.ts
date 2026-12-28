import { useActiveModules } from '@core/hooks/useActiveModules';
import { getAdminTab } from '../constants/navigation';

/** Bỏ các tab thuộc module đang tắt khỏi thanh tab của một trang. */
export function useOpenTabs<T extends { to: string }>(tabs: readonly T[]): T[] {
  const { isActive } = useActiveModules();
  return tabs.filter((tab) => {
    const owner = getAdminTab(tab.to);
    return !owner || isActive(owner.module);
  });
}
