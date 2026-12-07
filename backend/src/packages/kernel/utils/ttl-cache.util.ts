export interface InMemoryTtlCacheOptions {
  readonly defaultTtlMs: number;
  readonly defaultStaleTtlMs?: number | undefined;
  readonly maxEntries?: number | undefined;
}

export interface InMemoryTtlLoadOptions {
  readonly ttlMs?: number | undefined;
  readonly staleTtlMs?: number | undefined;
  readonly bypassCache?: boolean | undefined;
}

export interface InMemoryTtlSyncOptions {
  readonly ttlMs?: number | undefined;
  readonly bypassCache?: boolean | undefined;
}

interface CacheEntry<V> {
  readonly value: V;
  readonly freshUntil: number;
  readonly staleUntil: number;
}

/**
 * Bộ nhớ đệm RAM dùng chung hỗ trợ:
 * - Fresh TTL + Stale-While-Revalidate (SWR)
 * - In-flight deduplication (SingleFlight)
 * - Generation/key-version guard chống ghi đè ngược sau invalidate
 */
export class InMemoryTtlCache<V> {
  private readonly defaultTtlMs: number;
  private readonly defaultStaleTtlMs: number;
  private readonly maxEntries: number | undefined;
  private readonly entries = new Map<string, CacheEntry<V>>();
  private readonly inflight = new Map<string, Promise<V>>();
  private readonly refreshing = new Set<string>();
  private readonly keyVersions = new Map<string, number>();
  private generation = 0;

  public constructor(options: InMemoryTtlCacheOptions) {
    this.defaultTtlMs = Math.max(0, options.defaultTtlMs);
    this.defaultStaleTtlMs = Math.max(0, options.defaultStaleTtlMs ?? 0);
    this.maxEntries =
      options.maxEntries !== undefined && options.maxEntries > 0
        ? Math.floor(options.maxEntries)
        : undefined;
  }

  public async getOrLoad(
    key: string,
    loader: () => Promise<V>,
    options?: InMemoryTtlLoadOptions,
  ): Promise<V> {
    const ttlMs = Math.max(0, options?.ttlMs ?? this.defaultTtlMs);
    const staleTtlMs = Math.max(0, options?.staleTtlMs ?? this.defaultStaleTtlMs);
    const bypassCache = Boolean(options?.bypassCache);

    if (!bypassCache) {
      const now = Date.now();
      const cached = this.entries.get(key);
      if (cached) {
        if (now < cached.freshUntil) {
          return cached.value;
        }
        if (now < cached.staleUntil) {
          this.triggerBackgroundRefresh(key, loader, ttlMs, staleTtlMs);
          return cached.value;
        }
      }

      const existing = this.inflight.get(key);
      if (existing) {
        return existing;
      }
    }

    const startGen = this.generation;
    const startKeyVer = this.getKeyVersion(key);

    const task = Promise.resolve()
      .then(loader)
      .then((value) => {
        if (ttlMs > 0 && this.isVersionCurrent(key, startGen, startKeyVer)) {
          this.writeEntry(key, value, ttlMs, staleTtlMs);
        }
        return value;
      });

    if (!bypassCache) {
      this.inflight.set(key, task);
    }

    try {
      return await task;
    } finally {
      if (!bypassCache && this.inflight.get(key) === task) {
        this.inflight.delete(key);
      }
    }
  }

  public getOrLoadSync(key: string, loader: () => V, options?: InMemoryTtlSyncOptions): V {
    const ttlMs = Math.max(0, options?.ttlMs ?? this.defaultTtlMs);
    const bypassCache = Boolean(options?.bypassCache);

    if (!bypassCache) {
      const now = Date.now();
      const cached = this.entries.get(key);
      if (cached && now < cached.freshUntil) {
        return cached.value;
      }
    }

    const startGen = this.generation;
    const startKeyVer = this.getKeyVersion(key);
    const value = loader();

    if (ttlMs > 0 && this.isVersionCurrent(key, startGen, startKeyVer)) {
      this.writeEntry(key, value, ttlMs, 0);
    }

    return value;
  }

  public coalesce(key: string, loader: () => Promise<V>): Promise<V> {
    return this.getOrLoad(key, loader, { ttlMs: 0, staleTtlMs: 0 });
  }

  public delete(key: string): void {
    this.entries.delete(key);
    this.inflight.delete(key);
    this.refreshing.delete(key);
    this.keyVersions.set(key, this.getKeyVersion(key) + 1);
  }

  public clear(): void {
    this.entries.clear();
    this.inflight.clear();
    this.refreshing.clear();
    this.keyVersions.clear();
    this.generation += 1;
  }

  private getKeyVersion(key: string): number {
    return this.keyVersions.get(key) ?? 0;
  }

  private isVersionCurrent(key: string, startGen: number, startKeyVer: number): boolean {
    return this.generation === startGen && this.getKeyVersion(key) === startKeyVer;
  }

  private triggerBackgroundRefresh(
    key: string,
    loader: () => Promise<V>,
    ttlMs: number,
    staleTtlMs: number,
  ): void {
    if (this.refreshing.has(key) || this.inflight.has(key)) {
      return;
    }

    const startGen = this.generation;
    const startKeyVer = this.getKeyVersion(key);
    this.refreshing.add(key);

    void Promise.resolve()
      .then(loader)
      .then((value) => {
        if (ttlMs > 0 && this.isVersionCurrent(key, startGen, startKeyVer)) {
          this.writeEntry(key, value, ttlMs, staleTtlMs);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        this.refreshing.delete(key);
      });
  }

  private writeEntry(key: string, value: V, ttlMs: number, staleTtlMs: number): void {
    const now = Date.now();
    if (
      this.maxEntries !== undefined &&
      !this.entries.has(key) &&
      this.entries.size >= this.maxEntries
    ) {
      this.evict(now);
    }
    this.entries.set(key, {
      value,
      freshUntil: now + ttlMs,
      staleUntil: now + ttlMs + staleTtlMs,
    });
  }

  private evict(now: number): void {
    if (this.maxEntries === undefined) return;
    for (const [k, entry] of this.entries) {
      if (Math.max(entry.freshUntil, entry.staleUntil) <= now) {
        this.entries.delete(k);
      }
    }
    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }
}
