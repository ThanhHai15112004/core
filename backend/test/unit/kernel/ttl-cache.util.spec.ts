import { describe, expect, it, jest } from '@jest/globals';
import { InMemoryTtlCache } from '@packages/kernel/index.js';

describe('InMemoryTtlCache', () => {
  it('returns cached value within fresh TTL and reloads after expiry', async () => {
    const cache = new InMemoryTtlCache<string>({ defaultTtlMs: 30 });
    let count = 0;
    const loader = jest.fn(async () => `v${++count}`);

    expect(await cache.getOrLoad('k', loader)).toBe('v1');
    expect(await cache.getOrLoad('k', loader)).toBe('v1');
    expect(loader).toHaveBeenCalledTimes(1);

    await new Promise((r) => setTimeout(r, 45));
    expect(await cache.getOrLoad('k', loader)).toBe('v2');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('deduplicates concurrent inflight calls', async () => {
    const cache = new InMemoryTtlCache<number>({ defaultTtlMs: 1_000 });
    const loader = jest.fn(
      async () =>
        new Promise<number>((resolve) => {
          setTimeout(() => resolve(42), 20);
        }),
    );

    const [a, b, c] = await Promise.all([
      cache.getOrLoad('same', loader),
      cache.getOrLoad('same', loader),
      cache.getOrLoad('same', loader),
    ]);

    expect([a, b, c]).toEqual([42, 42, 42]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('serves stale entry immediately during SWR window and refreshes in background without throwing on failure', async () => {
    const cache = new InMemoryTtlCache<string>({
      defaultTtlMs: 25,
      defaultStaleTtlMs: 150,
    });
    let calls = 0;
    const loader = jest.fn(async () => {
      calls += 1;
      if (calls === 2) {
        throw new Error('transient failure');
      }
      return `value-${calls}`;
    });

    expect(await cache.getOrLoad('swr', loader)).toBe('value-1');
    await new Promise((r) => setTimeout(r, 35));

    // Stale hit #1 triggers background refresh (call #2 throws, must not reject caller)
    expect(await cache.getOrLoad('swr', loader)).toBe('value-1');
    await new Promise((r) => setTimeout(r, 15));
    expect(calls).toBe(2);

    // Stale hit #2 triggers another background refresh (call #3 succeeds)
    expect(await cache.getOrLoad('swr', loader)).toBe('value-1');
    await new Promise((r) => setTimeout(r, 15));
    expect(calls).toBe(3);

    expect(await cache.getOrLoad('swr', loader)).toBe('value-3');
    expect(calls).toBe(3);
  });

  it('prevents stale inflight write-back when clear() or delete() runs mid-flight', async () => {
    const cache = new InMemoryTtlCache<string>({ defaultTtlMs: 1_000 });
    let resolveFirst!: (val: string) => void;
    const firstPromise = new Promise<string>((resolve) => {
      resolveFirst = resolve;
    });

    const p1 = cache.getOrLoad('k', () => firstPromise);
    cache.clear();
    resolveFirst('stale-result');
    expect(await p1).toBe('stale-result');

    const freshLoader = jest.fn(async () => 'fresh-result');
    expect(await cache.getOrLoad('k', freshLoader)).toBe('fresh-result');
    expect(freshLoader).toHaveBeenCalledTimes(1);

    let resolveSecond!: (val: string) => void;
    const secondPromise = new Promise<string>((resolve) => {
      resolveSecond = resolve;
    });
    cache.clear();
    const p2 = cache.getOrLoad('key2', () => secondPromise);
    cache.delete('key2');
    resolveSecond('stale-key2');
    expect(await p2).toBe('stale-key2');

    const afterDeleteLoader = jest.fn(async () => 'fresh-key2');
    expect(await cache.getOrLoad('key2', afterDeleteLoader)).toBe('fresh-key2');
    expect(afterDeleteLoader).toHaveBeenCalledTimes(1);
  });

  it('supports getOrLoadSync, coalesce (no post-completion cache), and maxEntries eviction', async () => {
    const syncCache = new InMemoryTtlCache<string>({ defaultTtlMs: 500, maxEntries: 2 });
    const syncLoader = jest.fn((label: string) => label);

    expect(syncCache.getOrLoadSync('a', () => syncLoader('A'))).toBe('A');
    expect(syncCache.getOrLoadSync('a', () => syncLoader('A2'))).toBe('A');
    expect(syncCache.getOrLoadSync('b', () => syncLoader('B'))).toBe('B');
    // Adding 'c' evicts oldest ('a')
    expect(syncCache.getOrLoadSync('c', () => syncLoader('C'))).toBe('C');
    expect(syncCache.getOrLoadSync('a', () => syncLoader('A-reloaded'))).toBe('A-reloaded');
    expect(syncLoader).toHaveBeenCalledTimes(4);

    const coalCache = new InMemoryTtlCache<number>({ defaultTtlMs: 5_000 });
    let n = 0;
    const coalLoader = jest.fn(
      async () =>
        new Promise<number>((resolve) => {
          setTimeout(() => resolve(++n), 15);
        }),
    );

    const [r1, r2] = await Promise.all([
      coalCache.coalesce('probe', coalLoader),
      coalCache.coalesce('probe', coalLoader),
    ]);
    expect([r1, r2]).toEqual([1, 1]);
    expect(coalLoader).toHaveBeenCalledTimes(1);

    // Next sequential call is not cached
    expect(await coalCache.coalesce('probe', coalLoader)).toBe(2);
    expect(coalLoader).toHaveBeenCalledTimes(2);
  });
});
