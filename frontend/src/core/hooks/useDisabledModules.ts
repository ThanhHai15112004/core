import { useCallback, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getDisabledModule } from '../services/api';

/** Tên các module đang tắt mà màn hình hiện tại vừa gọi tới và bị từ chối. */
export function useDisabledModules(): string[] {
  const queryCache = useQueryClient().getQueryCache();
  const subscribe = useCallback((onChange: () => void) => queryCache.subscribe(onChange), [queryCache]);

  // Gộp thành một chuỗi để React chỉ vẽ lại khi danh sách thật sự đổi
  const joinedNames = useSyncExternalStore(subscribe, () => {
    const names = queryCache
      .getAll()
      .filter((query) => query.isActive())
      .map((query) => getDisabledModule(query.state.error))
      .filter((name) => name !== null);
    return [...new Set(names)].sort().join(',');
  });
  return joinedNames ? joinedNames.split(',') : [];
}
