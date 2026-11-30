import {
  Injectable,
  Logger,
  Optional,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Observable } from 'rxjs';
import {
  DEPRECATED_API_METADATA_KEY,
  DeprecationRegistryService,
  defaultDeprecationRegistry,
  type DeprecatedApiOptions,
} from '../decorators/deprecated-api.decorator.js';

const LOG_THROTTLE_MS = 60_000;

/**
 * Interceptor toàn cục tự động gắn HTTP headers cảnh báo API sắp bị bỏ theo chuẩn RFC 8594:
 * - `Deprecation`: `@<unix-timestamp>` hoặc `true`
 * - `Sunset`: thời điểm ngừng hỗ trợ chuẩn IMF-fixdate (UTC string)
 * - `X-Deprecation-Code` & `X-Deprecation-Notice`
 * - `Link`: `<replacement>; rel="successor-version"` (nếu có)
 */
@Injectable()
export class DeprecationHeaderInterceptor implements NestInterceptor {
  private readonly logger = new Logger(DeprecationHeaderInterceptor.name);
  private readonly lastWarnAt = new Map<string, number>();

  constructor(
    @Optional() private readonly reflector?: Reflector,
    @Optional() private readonly registry: DeprecationRegistryService = defaultDeprecationRegistry,
  ) {}

  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const meta = this.resolveMetadata(context);
    if (!meta) {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<FastifyRequest | undefined>();
    const reply = http.getResponse<FastifyReply | undefined>();

    const method = request?.method ?? '';
    const routeUrl = request?.url ?? '';
    const resolvedTarget = method && routeUrl ? `${method} ${routeUrl.split('?')[0]}` : meta.target;

    this.registry.recordHit(meta.code, resolvedTarget);
    this.logThrottledWarning(meta, resolvedTarget ?? meta.code);

    if (reply && typeof reply.header === 'function') {
      const sinceMs = Date.parse(meta.since);
      const deprecationHeader = Number.isFinite(sinceMs)
        ? `@${Math.floor(sinceMs / 1000)}`
        : 'true';
      reply.header('Deprecation', deprecationHeader);

      const sunsetMs = Date.parse(meta.sunsetAt);
      if (Number.isFinite(sunsetMs)) {
        reply.header('Sunset', new Date(sunsetMs).toUTCString());
      }

      reply.header('X-Deprecation-Code', meta.code);
      reply.header('X-Deprecation-Notice', meta.message.replace(/[\r\n]+/g, ' ').slice(0, 240));
      if (meta.replacement) {
        reply.header('Link', `<${meta.replacement}>; rel="successor-version"`);
      }
    }

    return next.handle();
  }

  private resolveMetadata(context: ExecutionContext): DeprecatedApiOptions | undefined {
    const reflector = this.reflector ?? new Reflector();
    return reflector.getAllAndOverride<DeprecatedApiOptions | undefined>(
      DEPRECATED_API_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );
  }

  private logThrottledWarning(meta: DeprecatedApiOptions, target: string): void {
    const now = Date.now();
    const last = this.lastWarnAt.get(meta.code) ?? 0;
    if (now - last < LOG_THROTTLE_MS) return;
    this.lastWarnAt.set(meta.code, now);
    this.logger.warn(
      `[DeprecatedAPI:${meta.code}] ${target} is deprecated since ${meta.since} (sunset=${meta.sunsetAt})${
        meta.replacement ? ` — use ${meta.replacement}` : ''
      }`,
    );
  }
}
