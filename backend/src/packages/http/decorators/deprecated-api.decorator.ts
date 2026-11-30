import { Injectable, SetMetadata } from '@nestjs/common';
import type { ModuleDeprecationItem } from '@packages/kernel/index.js';

export const DEPRECATED_API_METADATA_KEY = 'core:deprecated_api';

export interface DeprecatedApiOptions {
  readonly code: string;
  readonly since: string;
  readonly sunsetAt: string;
  readonly replacement?: string | undefined;
  readonly message: string;
  readonly module?: string | undefined;
  readonly target?: string | undefined;
}

export interface RegisteredDeprecationEntry extends ModuleDeprecationItem {
  readonly source: 'runtime';
  readonly hitCount: number;
  readonly lastCalledAt: string | null;
}

/**
 * Kho lưu trữ trung tâm ghi nhận các API / tính năng được đánh dấu `@DeprecatedApi(...)`
 * và thống kê số lần còn bị gọi trong runtime để lập kế hoạch chuyển đổi trước ngày Sunset.
 */
@Injectable()
export class DeprecationRegistryService {
  private readonly entries = new Map<string, RegisteredDeprecationEntry>();

  public register(options: DeprecatedApiOptions): void {
    const existing = this.entries.get(options.code);
    this.entries.set(options.code, {
      code: options.code,
      kind: 'api',
      target: options.target ?? options.code,
      since: options.since,
      sunsetAt: options.sunsetAt,
      replacement: options.replacement ?? null,
      message: options.message,
      ...(options.module ? { module: options.module } : {}),
      source: 'runtime',
      hitCount: existing?.hitCount ?? 0,
      lastCalledAt: existing?.lastCalledAt ?? null,
    });
  }

  public recordHit(code: string, resolvedTarget?: string): void {
    const existing = this.entries.get(code);
    if (!existing) return;
    this.entries.set(code, {
      ...existing,
      target: existing.target === code && resolvedTarget ? resolvedTarget : existing.target,
      hitCount: existing.hitCount + 1,
      lastCalledAt: new Date().toISOString(),
    });
  }

  public list(): RegisteredDeprecationEntry[] {
    return Array.from(this.entries.values());
  }

  public get(code: string): RegisteredDeprecationEntry | undefined {
    return this.entries.get(code);
  }
}

export const defaultDeprecationRegistry = new DeprecationRegistryService();

/**
 * Đánh dấu một endpoint hoặc controller sắp bị loại bỏ (Deprecated) kèm mốc `sunsetAt`
 * và phương án thay thế (`replacement`). Tự động gắn metadata để `DeprecationHeaderInterceptor`
 * trả RFC 8594 headers (`Deprecation`, `Sunset`, `Link`) và đăng ký vào `defaultDeprecationRegistry`.
 */
export function DeprecatedApi(options: DeprecatedApiOptions): ClassDecorator & MethodDecorator {
  defaultDeprecationRegistry.register(options);
  return SetMetadata(DEPRECATED_API_METADATA_KEY, options) as ClassDecorator & MethodDecorator;
}
