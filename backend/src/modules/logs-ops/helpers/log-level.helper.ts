import type { LogIngestState, LogLevelOverrideRecord } from '@packages/logging/index.js';
import { LONG_RUNNING_RUNTIMES } from '@packages/runtime/index.js';
import type { LevelStateDto } from '../responses/logs-ops.response.js';
import { INGEST_TTL_MS, iso } from './log-stats.helper.js';

/** Mức log hiện tại của từng runtime: instance đang chạy và mức đang ghi đè */
export function levelStatesOf(
  ingest: LogIngestState[],
  overrides: Map<string, LogLevelOverrideRecord>,
  now: number,
): LevelStateDto[] {
  return LONG_RUNNING_RUNTIMES.map((runtime) => {
    const live = ingest.filter((s) => s.runtime === runtime && s.updatedAt >= now - INGEST_TTL_MS);
    const o = overrides.get(runtime);
    return {
      runtime,
      running: live.length > 0,
      instances: live.map((s) => ({
        instance: s.instance,
        level: s.level,
        baseLevel: s.baseLevel,
        dropped: s.dropped,
        written: s.written,
        lastSuccessAt: iso(s.lastSuccessAt),
        lastError: s.lastError,
      })),
      override:
        o && (o.until === null || o.until > now)
          ? { level: o.level, previous: o.previous, until: iso(o.until), modules: o.modules }
          : null,
    };
  });
}
