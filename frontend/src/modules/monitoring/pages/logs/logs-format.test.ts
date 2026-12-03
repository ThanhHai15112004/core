import { describe, expect, it } from 'vitest';
import type { LogRowDto, TraceSpanDto } from '../../types/logs-ops.types';
import {
  auditDomainTone,
  buildSpanWaterfall,
  countAdvancedLogFilters,
  dependencyToPageId,
  EMPTY_LOGS_FILTERS,
  errorTrendTone,
  hasAnyLogFilter,
  logsOverviewStatusTone,
  mergeLiveTailRows,
  parseAuditUrlFilters,
  parseLogsUrlFilters,
  parseTraceUrlId,
  remainingMinutesUntil,
  spanCategoryTone,
  toUiLogLevel,
  traceStatusTone,
} from './logs-format';

function makeLog(id: string, at: string): LogRowDto {
  return {
    id,
    at,
    level: 'info',
    service: 'core',
    runtime: 'api',
    instance: 'api-1',
    module: 'Auth',
    action: null,
    message: `msg ${id}`,
    correlationId: null,
    requestId: null,
    traceId: null,
    jobId: null,
    jobType: null,
    messageId: null,
    executionId: null,
    userId: null,
    route: null,
    errorType: null,
    errorCode: null,
    durationMs: null,
    slowRequest: false,
    status: null,
    fingerprint: null,
    hasStack: false,
    hasMetadata: false,
  };
}

function makeSpan(
  spanId: string,
  parentSpanId: string | null,
  startTimeMs: number,
  endTimeMs: number,
): TraceSpanDto {
  return {
    traceId: 'trace-1',
    spanId,
    parentSpanId,
    name: `span-${spanId}`,
    category: parentSpanId ? 'db' : 'api',
    kind: parentSpanId ? 'client' : 'server',
    runtime: 'api',
    service: 'core',
    startTimeMs,
    endTimeMs,
    durationMs: endTimeMs - startTimeMs,
    status: 'ok',
    statusMessage: null,
    attributes: {},
  };
}

describe('logs-format', () => {
  it('maps overview status, log level, error trend, trace, span and audit tones', () => {
    expect(logsOverviewStatusTone('streaming')).toBe('ok');
    expect(logsOverviewStatusTone('idle')).toBe('info');
    expect(logsOverviewStatusTone('degraded')).toBe('warn');
    expect(logsOverviewStatusTone('unavailable')).toBe('crit');

    expect(toUiLogLevel('FATAL')).toBe('fatal');
    expect(toUiLogLevel('err')).toBe('error');
    expect(toUiLogLevel('warning')).toBe('warn');
    expect(toUiLogLevel('debug')).toBe('debug');
    expect(toUiLogLevel('verbose')).toBe('verbose');
    expect(toUiLogLevel('other')).toBe('info');

    expect(errorTrendTone('new', true)).toBe('crit');
    expect(errorTrendTone('new', false)).toBe('info');
    expect(errorTrendTone('up', false)).toBe('warn');
    expect(errorTrendTone('down', false)).toBe('ok');
    expect(errorTrendTone('flat', false)).toBe('unknown');

    expect(traceStatusTone('ok')).toBe('ok');
    expect(traceStatusTone('failed')).toBe('crit');
    expect(traceStatusTone('running')).toBe('info');
    expect(traceStatusTone('unknown')).toBe('unknown');

    expect(spanCategoryTone('db')).toBe('warn');
    expect(spanCategoryTone('internal')).toBe('unknown');
    expect(auditDomainTone('database')).toBe('warn');
    expect(auditDomainTone('jobs')).toBe('info');
    expect(dependencyToPageId('database')).toBe('database');
    expect(dependencyToPageId('http')).toBe('resilience');
    expect(dependencyToPageId(null)).toBeNull();
  });

  it('parses stream, trace, and audit URL params accurately', () => {
    const logSearch = new URLSearchParams(
      'search=timeout&level=error,fatal,invalid&runtime=api&module=Auth&window=1h&correlationId=corr-9&slowOnly=true',
    );
    expect(parseLogsUrlFilters(logSearch)).toEqual({
      q: 'timeout',
      levels: ['error', 'fatal'],
      runtime: 'api',
      module: 'Auth',
      window: '1h',
      correlationId: 'corr-9',
      slowOnly: true,
    });

    const merged = { ...EMPTY_LOGS_FILTERS, ...parseLogsUrlFilters(logSearch) };
    expect(countAdvancedLogFilters(merged)).toBe(2);
    expect(hasAnyLogFilter(merged)).toBe(true);
    expect(hasAnyLogFilter(EMPTY_LOGS_FILTERS)).toBe(false);

    expect(parseTraceUrlId(new URLSearchParams('requestId=req-12&q=fallback'))).toBe('req-12');
    expect(parseTraceUrlId(new URLSearchParams('traceId=tr-5'))).toBe('tr-5');
    expect(parseTraceUrlId(new URLSearchParams('q=corr-1'))).toBe('corr-1');

    expect(
      parseAuditUrlFilters(
        new URLSearchParams('domain=cache&result=failed&window=24h&q=flush'),
      ),
    ).toEqual({
      domain: 'cache',
      result: 'failed',
      window: '24h',
      q: 'flush',
    });

    expect(
      parseAuditUrlFilters(new URLSearchParams('domain=invalid&result=unknown&window=bad')),
    ).toEqual({
      domain: '',
      result: '',
      window: '',
      q: '',
    });
  });

  it('merges live tail logs without duplicates and preserves newest-first limit', () => {
    const existing = [
      makeLog('2', '2026-01-01T00:00:02.000Z'),
      makeLog('1', '2026-01-01T00:00:01.000Z'),
    ];
    const incoming = [
      makeLog('4', '2026-01-01T00:00:04.000Z'),
      makeLog('3', '2026-01-01T00:00:03.000Z'),
      makeLog('2', '2026-01-01T00:00:02.000Z'),
    ];

    const merged = mergeLiveTailRows(incoming, existing, 3);
    expect(merged.map((m) => m.id)).toEqual(['4', '3', '2']);
  });

  it('builds span waterfall tree ordering with offsets and clamped minimum widths', () => {
    const spans = [
      makeSpan('child-b', 'root', 1050, 1090),
      makeSpan('grandchild', 'child-a', 1020, 1020),
      makeSpan('root', null, 1000, 1100),
      makeSpan('child-a', 'root', 1010, 1040),
    ];

    const waterfall = buildSpanWaterfall(spans);
    expect(waterfall.totalMs).toBe(100);
    expect(waterfall.minStartMs).toBe(1000);
    expect(waterfall.rows.map((r) => `${r.span.spanId}@d${r.depth}`)).toEqual([
      'root@d0',
      'child-a@d1',
      'grandchild@d2',
      'child-b@d1',
    ]);
    expect(waterfall.rows[0]!.offsetPct).toBe(0);
    expect(waterfall.rows[0]!.widthPct).toBe(100);
    // Zero-duration span gets clamped to >= 1.5% so it remains visible
    expect(waterfall.rows[2]!.offsetPct).toBe(20);
    expect(waterfall.rows[2]!.widthPct).toBe(1.5);
  });

  it('calculates remaining override TTL minutes', () => {
    const now = Date.parse('2026-01-01T00:00:00.000Z');
    expect(remainingMinutesUntil(null, now)).toBeNull();
    expect(remainingMinutesUntil('2025-12-31T23:59:00.000Z', now)).toBe(0);
    expect(remainingMinutesUntil('2026-01-01T00:14:10.000Z', now)).toBe(15);
  });
});
