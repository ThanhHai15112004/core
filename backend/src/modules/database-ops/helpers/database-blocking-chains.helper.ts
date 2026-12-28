import type { DbLockWait } from '@packages/database/index.js';
import type { BlockingNodeDto } from '../responses/database-ops.response.js';

/**
 * Cây chặn: gốc là session đang chặn người khác nhưng không bị ai chặn. Có vòng (deadlock đang hình thành)
 * thì dừng ở node đã thăm.
 */
export function buildBlockingChains(waits: DbLockWait[]): BlockingNodeDto[] {
  const children = new Map<string, DbLockWait[]>();
  const info = new Map<string, { runtime: string | null; query: string | null }>();
  for (const w of waits) {
    children.set(w.blockingSession, [...(children.get(w.blockingSession) ?? []), w]);
    info.set(w.blockingSession, { runtime: w.blockingRuntime, query: w.blockingQuery });
    if (!info.has(w.waitingSession))
      info.set(w.waitingSession, { runtime: w.waitingRuntime, query: w.waitingQuery });
  }
  const waiting = new Set(waits.map((w) => w.waitingSession));
  /** Khởi tạo hoặc xây dựng đối tượng dữ liệu hoàn chỉnh */
  const build = (session: string, via: DbLockWait | null, seen: Set<string>): BlockingNodeDto => {
    const next = new Set(seen).add(session);
    return {
      session,
      runtime: via?.waitingRuntime ?? info.get(session)?.runtime ?? null,
      query: via?.waitingQuery ?? info.get(session)?.query ?? null,
      waitMs: via?.waitMs ?? null,
      object: via?.object ?? null,
      lockMode: via?.lockMode ?? null,
      children: (children.get(session) ?? [])
        .filter((w) => !next.has(w.waitingSession))
        .map((w) => build(w.waitingSession, w, next)),
    };
  };
  const roots = [...children.keys()].filter((s) => !waiting.has(s));
  // Toàn bộ là vòng (không có gốc) → lấy session đầu tiên làm gốc để vẫn hiện được.
  return (roots.length ? roots : [...children.keys()].slice(0, 1)).map((s) =>
    build(s, null, new Set()),
  );
}
