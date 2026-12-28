import { useCallback, useSyncExternalStore } from 'react';
import { useQueryClient, type Query } from '@tanstack/react-query';
import { errorStatus } from '@core/data/error-message';
import { isModuleDisabled } from '@core/services/api';
import { MODULE_SWITCH_KEYS } from '@core/services/module-switch.api';

/** Query mà thanh trên cùng tự báo lỗi (thông báo) hoặc được phép lỗi im lặng (danh sách module). */
const SELF_HANDLED_KEYS: readonly string[] = [
  JSON.stringify(['admin', 'notifications']),
  JSON.stringify(MODULE_SWITCH_KEYS.active),
];

/** Query đang hiện trên màn hình và tải lỗi (module đang tắt không tính là lỗi). */
function isFailed(query: Query): boolean {
  return (
    query.isActive() &&
    query.state.status === 'error' &&
    !isModuleDisabled(query.state.error) &&
    !SELF_HANDLED_KEYS.includes(JSON.stringify(query.queryKey))
  );
}

/** Các lỗi tải dữ liệu của màn hình hiện tại và hàm tải lại đúng những phần đó. */
export function useFailedQueries(): { errors: unknown[]; retry: () => void } {
  const queryClient = useQueryClient();
  const queryCache = queryClient.getQueryCache();
  const subscribe = useCallback((onChange: () => void) => queryCache.subscribe(onChange), [queryCache]);
  const findFailed = () => queryCache.getAll().filter(isFailed);

  // Gộp thành một chuỗi để React chỉ vẽ lại khi danh sách lỗi thật sự đổi
  useSyncExternalStore(subscribe, () =>
    findFailed()
      .map((query) => `${query.queryHash}:${errorStatus(query.state.error)}`)
      .join(),
  );

  return {
    errors: findFailed().map((query) => query.state.error),
    retry: () => void queryClient.refetchQueries({ predicate: isFailed }),
  };
}
