import { Injectable, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { TracingService } from '@packages/tracing/index.js';
import {
  LOGS_STREAM_MAXLEN,
  TEXT_REDACTION_PATTERNS,
  externalLogSink,
  getSensitiveKeyNames,
  type LogLevelOverrideRecord,
} from '@packages/logging/index.js';
import { LogsStoreService } from './logs-store.service.js';
import type { OperationContext, OverrideLevel } from '../helpers/log-options.js';
import { assertLogsAvailable, coverageOf } from '../helpers/log-stats.helper.js';
import { levelStatesOf } from '../helpers/log-level.helper.js';
import { LogsActionRejectedException } from '../exceptions/logs-ops.exceptions.js';
import type {
  LevelStateDto,
  LogsBackendDto,
  LogsConfigDto,
} from '../responses/logs-ops.response.js';

/** Màn cấu hình log: xem cấu hình, đổi và trả lại mức log tạm thời. */
@Injectable()
export class LogsConfigService {
  constructor(
    private readonly config: CoreConfigService,
    private readonly store: LogsStoreService,
    @Optional() private readonly tracing?: TracingService,
  ) {}

  /** Xác định loại bộ lưu trữ log hiện đang được cấu hình */
  private backend(): LogsBackendDto {
    return {
      bufferSize: LOGS_STREAM_MAXLEN,
      consoleFormat: this.config.logs.format,
    };
  }

  /** Lấy cấu hình che giấu các trường dữ liệu nhạy cảm trong log */
  private redaction(): LogsConfigDto['redaction'] {
    return {
      keys: getSensitiveKeyNames(),
      patterns: [...TEXT_REDACTION_PATTERNS],
    };
  }

  /** Đọc tình trạng ghi log và mức đang ghi đè của từng runtime */
  private async levelStates(now: number): Promise<LevelStateDto[]> {
    const [ingest, overrides] = await Promise.all([
      this.store.ingestStates().catch(() => []),
      this.store.overrides().catch(() => new Map<string, LogLevelOverrideRecord>()),
    ]);
    return levelStatesOf(ingest, overrides, now);
  }

  /** Lấy thông tin cấu hình hoạt động của dịch vụ */
  public async getConfig(now: number): Promise<LogsConfigDto> {
    const l = this.config.logs;
    const available = this.store.isAvailable();
    const [runtimes, snap, length] = await Promise.all([
      available ? this.levelStates(now) : Promise.resolve([] as LevelStateDto[]),
      available ? this.store.logs() : Promise.resolve(null),
      available ? this.store.streamLength().catch(() => null) : Promise.resolve(null),
    ]);
    return {
      backend: this.backend(),
      serviceName: l.serviceName,
      slowRequestMs: l.slowRequestMs,
      environment: this.config.app.env,
      runtimes,
      buffers: snap ? coverageOf(snap, this.store.capacity) : [],
      retention: [
        ...(length !== null ? [{ key: 'stream', value: length }] : []),
        { key: 'streamMax', value: LOGS_STREAM_MAXLEN },
        { key: 'scan', value: this.store.capacity },
      ],
      redaction: this.redaction(),
      requestBody: {
        enabled: l.requestBody.enabled,
        allowlist: [...l.requestBody.allowlist],
        maxBytes: l.requestBody.maxBytes,
      },
      sink: externalLogSink.getStats(),
      tracing: this.tracing?.getStats() ?? null,
      permissions: {
        levelChange: l.levelChange,
        levelPermanent: l.levelPermanent,
        export: l.export,
        exportMax: l.exportMax,
        details: l.details,
        audit: l.audit,
      },
      rules: { ...l.rules },
      modules: [
        ...new Set((snap?.entries ?? []).map((e) => e.context).filter((c): c is string => !!c)),
      ]
        .sort()
        .slice(0, 200),
    };
  }

  /** Thiết lập mức độ ghi log (log level) động cho hệ thống */
  public async setLevel(
    input: { runtime: string; level: OverrideLevel; durationMin: number | null; modules: string[] },
    ctx: OperationContext,
    now: number,
  ): Promise<LevelStateDto> {
    // Bước 1: kiểm tra được phép đổi và runtime đang chạy
    if (!this.config.logs.levelChange)
      throw new LogsActionRejectedException('LEVEL_DISABLED', {}, 403);
    if (input.durationMin === null && !this.config.logs.levelPermanent)
      throw new LogsActionRejectedException('LEVEL_PERMANENT_DISABLED', {}, 403);
    assertLogsAvailable(this.store);
    const states = await this.levelStates(now);
    const state = states.find((s) => s.runtime === input.runtime);
    if (!state?.running)
      throw new LogsActionRejectedException('RUNTIME_NOT_RUNNING', { runtime: input.runtime });

    // Bước 2: lưu mức mới và ghi lại thao tác
    const previous = state.override?.level ?? state.instances[0]?.baseLevel ?? 'INFO';
    const rec: LogLevelOverrideRecord = {
      runtime: input.runtime,
      level: input.level,
      previous,
      until: input.durationMin === null ? null : now + input.durationMin * 60_000,
      modules: input.modules,
      setAt: now,
      actor: ctx.actor,
    };
    await this.store.setOverride(rec);
    await this.store.recordOperation({
      at: now,
      action: 'level_change',
      target: input.runtime,
      result: 'success',
      detail: [
        `${previous} → ${input.level}`,
        input.durationMin === null ? 'until changed' : `${input.durationMin}m`,
        input.modules.length ? `modules=${input.modules.join(',')}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      durationMs: Date.now() - now,
      actor: ctx.actor,
      ip: ctx.ip,
      error: null,
    });
    return (await this.levelStates(now)).find((s) => s.runtime === input.runtime)!;
  }

  /** Khôi phục mức độ ghi log mặc định của hệ thống */
  public async revertLevel(
    runtime: string,
    ctx: OperationContext,
    now: number,
  ): Promise<LevelStateDto> {
    if (!this.config.logs.levelChange)
      throw new LogsActionRejectedException('LEVEL_DISABLED', {}, 403);
    assertLogsAvailable(this.store);
    const current = (await this.store.overrides()).get(runtime);
    if (!current) throw new LogsActionRejectedException('NO_OVERRIDE', { runtime });
    await this.store.clearOverride(runtime);
    await this.store.recordOperation({
      at: now,
      action: 'level_revert',
      target: runtime,
      result: 'success',
      detail: `${current.level} → ${current.previous}`,
      durationMs: Date.now() - now,
      actor: ctx.actor,
      ip: ctx.ip,
      error: null,
    });
    return (await this.levelStates(now)).find((s) => s.runtime === runtime)!;
  }
}
