import { lazy, useCallback, type ComponentType } from 'react';
import { useSearchParams } from 'react-router-dom';

export {
  BrowserRouter,
  MemoryRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  Link,
  NavLink,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';

/** Helper nạp component xuất theo tên (named export) qua `React.lazy`. */
export const lazyNamed = <K extends string, P = object>(
  loader: () => Promise<Record<K, ComponentType<P>>>,
  exportName: K,
) => lazy(() => loader().then((mod) => ({ default: mod[exportName] })));

/** Một tham số query trên URL; đặt về `defaultValue` / `null` / `''` → xoá khỏi URL. */
export function useQueryState(
  key: string,
  defaultValue: string,
): [string, (value: string | null) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const value = searchParams.get(key) ?? defaultValue;
  const setValue = useCallback(
    (next: string | null) => {
      setSearchParams(
        (prev) => {
          const updated = new URLSearchParams(prev);
          if (next === null || next === '' || next === defaultValue) {
            updated.delete(key);
          } else {
            updated.set(key, next);
          }
          return updated;
        },
        { replace: true },
      );
    },
    [defaultValue, key, setSearchParams],
  );
  return [value, setValue];
}
