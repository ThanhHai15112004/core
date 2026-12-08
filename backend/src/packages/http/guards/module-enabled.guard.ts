import { type CanActivate, type ExecutionContext, Injectable, Optional } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { CoreConfigService } from '@packages/config/index.js';
import {
  ModuleStateRegistryService,
  ServiceUnavailableAppException,
  defaultModuleStateRegistry,
  resolveModuleFromApiPath,
} from '@packages/kernel/index.js';
import { MODULE_OWNER_KEY } from '../decorators/module-owner.decorator.js';

/**
 * Guard toàn cục kiểm tra module sở hữu API hiện đang được bật hay đã tắt trong `ModuleStateRegistryService`.
 * Nếu module đã bị tắt, chặn trước khi vào Controller với HTTP 503 (`MODULE_DISABLED`).
 */
@Injectable()
export class ModuleEnabledGuard implements CanActivate {
  private readonly registry: ModuleStateRegistryService;

  constructor(
    private readonly reflector: Reflector,
    @Optional() moduleStateRegistry?: ModuleStateRegistryService,
    @Optional() private readonly config?: CoreConfigService,
  ) {
    this.registry = moduleStateRegistry ?? defaultModuleStateRegistry;
  }

  public canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const explicitModule = this.reflector.getAllAndOverride<string | undefined>(MODULE_OWNER_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const rawUrl = request?.routeOptions?.url ?? request?.url ?? '';
    const moduleName =
      explicitModule?.trim().toLowerCase() ||
      resolveModuleFromApiPath(rawUrl, this.config?.app.apiPrefix ?? 'api/v1');

    if (!moduleName || this.registry.isLockedModule(moduleName)) {
      return true;
    }

    if (!this.registry.isModuleEnabled(moduleName)) {
      throw new ServiceUnavailableAppException(
        'MODULE_DISABLED',
        [{ module: moduleName }],
        { module: moduleName },
        'MODULE_DISABLED',
      );
    }

    return true;
  }
}
