import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
  Optional,
} from '@nestjs/common';
import { CacheInvalidationService } from '@packages/cache/index.js';
import { CoreConfigService } from '@packages/config/index.js';
import {
  ConflictAppException,
  FeatureFlagRegistryService,
  INFRA_CAPABILITY_DEPENDENCIES,
  INFRA_CAPABILITY_KEYS,
  INFRA_REQUIRES_RESTART,
  type InfraCapabilityKey,
  MODULE_INFRA_REQUIREMENTS,
  MenuRegistryService,
  ModuleStateRegistryService,
  NotFoundAppException,
  defaultFeatureFlagRegistry,
  defaultMenuRegistry,
  defaultModuleStateRegistry,
  scanModuleManifests,
} from '@packages/kernel/index.js';
import { AuditLogService, type UserIdentity } from '@packages/security/index.js';
import type {
  ActiveModulesSnapshot,
  IModuleStatesPublicService,
  InfraCapabilityView,
  ModuleStateView,
  ModuleStatesListResult,
  ToggleInfraCapabilityResult,
  ToggleModuleStateResult,
} from '../contracts/index.js';
import type { SystemModuleStateEntity } from '../entities/system-module-state.entity.js';
import { SystemModuleStateRepository } from '../repositories/system-module-state.repository.js';
import type {
  BulkToggleModuleStatesRequest,
  ToggleInfraCapabilityRequest,
  ToggleModuleStateRequest,
} from '../requests/module-states.requests.js';

const MODULE_STATES_INVALIDATION_TOPIC = 'settings.module_states';

const INFRA_PACKAGES_SET = new Set([
  'kernel',
  'config',
  'database',
  'redis',
  'cache',
  'storage',
  'messaging',
  'queue',
  'security',
  'http',
  'http-client',
  'i18n',
  'logging',
  'metrics',
  'tracing',
  'runtime',
]);

interface DiscoveredModuleMeta {
  readonly name: string;
  readonly displayName: string;
  readonly version: string;
  readonly type: 'core' | 'project';
  readonly category: string;
  readonly description: string | null;
  readonly dependencies: readonly string[];
}

/**
 * Quản lý trạng thái bật/tắt của các Module và Hạ tầng (`redis`, `queue`, `metrics`, `tracing`, `cache`),
 * lưu bền vững vào bảng `system_module_states` và đồng bộ tức thời sang Registry/Menu/FeatureFlags.
 */
@Injectable()
export class ModuleStatesService
  implements IModuleStatesPublicService, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ModuleStatesService.name);
  private readonly registry: ModuleStateRegistryService;
  private readonly menuRegistry: MenuRegistryService;
  private readonly featureFlagRegistry: FeatureFlagRegistryService;
  private unsubscribeInvalidation: (() => void) | null = null;

  constructor(
    @Optional()
    @Inject(SystemModuleStateRepository)
    private readonly stateRepository?: SystemModuleStateRepository | null,
    @Optional()
    @Inject(ModuleStateRegistryService)
    moduleStateRegistry?: ModuleStateRegistryService | null,
    @Optional()
    @Inject(CoreConfigService)
    private readonly configService?: CoreConfigService | null,
    @Optional()
    @Inject(MenuRegistryService)
    menuRegistry?: MenuRegistryService | null,
    @Optional()
    @Inject(FeatureFlagRegistryService)
    featureFlagRegistry?: FeatureFlagRegistryService | null,
    @Optional()
    @Inject(AuditLogService)
    private readonly auditLogService?: AuditLogService | null,
    @Optional()
    @Inject(CacheInvalidationService)
    private readonly cacheInvalidation?: CacheInvalidationService | null,
  ) {
    this.registry = moduleStateRegistry ?? defaultModuleStateRegistry;
    this.menuRegistry = menuRegistry ?? defaultMenuRegistry;
    this.featureFlagRegistry = featureFlagRegistry ?? defaultFeatureFlagRegistry;
  }

  /** Khi khởi động: ghi nhận hạ tầng nào được bật, nạp trạng thái module từ database và nghe tin thay đổi */
  public async onModuleInit(): Promise<void> {
    if (this.configService) {
      this.registry.setInfraBootFlags({
        redis: this.configService.cache.redis.enabled !== false,
        queue: this.configService.messaging.enabled !== false,
        metrics: this.configService.metrics.enabled !== false,
        tracing: this.configService.tracing.enabled !== false,
        cache: this.configService.cache.enabled !== false,
        storage: this.configService.storage.enabled !== false,
        'runtime-agent': this.configService.runtime.agentEnabled !== false,
        'log-stream': this.configService.logs.streamEnabled !== false,
      });
    }

    if (this.cacheInvalidation) {
      this.unsubscribeInvalidation = this.cacheInvalidation.subscribe(
        MODULE_STATES_INVALIDATION_TOPIC,
        async () => {
          await this.hydrateFromDbSafe();
        },
      );
    }

    await this.hydrateFromDbSafe();
  }

  /** Khi tắt ứng dụng: ngừng nghe tin thay đổi trạng thái module */
  public onModuleDestroy(): void {
    this.unsubscribeInvalidation?.();
    this.unsubscribeInvalidation = null;
  }

  /** Kiểm tra một module có đang bật không; module lõi bắt buộc (như auth, users, settings) luôn được coi là bật */
  public isModuleEnabled(moduleName: string): boolean {
    return this.registry.isModuleEnabled(moduleName);
  }

  /** Kiểm tra một hạ tầng (Redis, hàng đợi, cache…) có đang bật không, tính cả hạ tầng nó phụ thuộc */
  public isInfraEnabled(key: InfraCapabilityKey): boolean {
    return this.registry.isInfraEnabled(key);
  }

  /** Trả về danh sách module đang bật và các hạ tầng đang dùng được */
  public async getActiveModulesSnapshot(): Promise<ActiveModulesSnapshot> {
    return this.registry.getSnapshot();
  }

  /** Đọc toàn bộ ghi đè trạng thái từ DB vào `ModuleStateRegistryService` (fail-soft khi bảng chưa migrate). */
  public async hydrateFromDbSafe(): Promise<void> {
    if (!this.stateRepository) {
      this.syncDependentRegistries();
      return;
    }
    try {
      const rows = await this.stateRepository.findAllStates();
      this.registry.hydrateOverrides(
        rows.map((row) => ({
          targetType: row.targetType,
          targetKey: row.targetKey,
          isEnabled: row.isEnabled,
          disabledReason: row.disabledReason ?? null,
        })),
      );
    } catch {
      // Bảng có thể chưa tồn tại trước khi chạy migration hoặc trong unit test cô lập
    }
    this.syncDependentRegistries();
  }

  /** Báo danh sách module đang bật cho phần menu và cờ tính năng để ẩn/hiện cho khớp */
  private syncDependentRegistries(): void {
    const enabled = this.registry.getEffectiveEnabledModules();
    this.menuRegistry.setInstalledModules(enabled);
    this.featureFlagRegistry.setInstalledModules(enabled);
  }

  /** Đọc khai báo của mọi module để biết module nào cần module nào, và ngược lại ai đang cần nó */
  private discoverModulesMap(): {
    modules: Map<string, DiscoveredModuleMeta>;
    dependentsMap: Map<string, string[]>;
  } {
    const entries = scanModuleManifests();
    const modules = new Map<string, DiscoveredModuleMeta>();
    const dependentsMap = new Map<string, string[]>();

    for (const entry of entries) {
      const name = entry.moduleName.trim().toLowerCase();
      const rawDeps = Array.isArray(entry.raw.dependencies) ? entry.raw.dependencies : [];
      const moduleDeps = rawDeps
        .map((d) => String(d).trim().toLowerCase())
        .filter((d) => d && !INFRA_PACKAGES_SET.has(d) && d !== name);

      modules.set(name, {
        name,
        displayName: entry.raw.displayName?.trim() || name,
        version: entry.raw.version?.trim() || '1.0.0',
        type: entry.raw.type === 'project' ? 'project' : 'core',
        category: entry.raw.category?.trim() || 'general',
        description: entry.raw.description?.trim() || null,
        dependencies: moduleDeps,
      });
    }

    for (const meta of modules.values()) {
      for (const dep of meta.dependencies) {
        if (!modules.has(dep)) continue;
        const list = dependentsMap.get(dep) ?? [];
        list.push(meta.name);
        dependentsMap.set(dep, list);
      }
    }

    for (const list of dependentsMap.values()) {
      list.sort();
    }

    return { modules, dependentsMap };
  }

  /** Tìm mọi module đang bật sẽ bị ảnh hưởng nếu tắt module này, kể cả phụ thuộc gián tiếp */
  private collectTransitiveActiveDependents(
    moduleName: string,
    dependentsMap: ReadonlyMap<string, readonly string[]>,
  ): string[] {
    const visited = new Set<string>();
    const queue = [...(dependentsMap.get(moduleName) ?? [])];
    const result: string[] = [];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current) || current === moduleName) continue;
      visited.add(current);
      if (this.registry.isModuleEnabled(current) && !this.registry.isLockedModule(current)) {
        result.push(current);
        for (const next of dependentsMap.get(current) ?? []) {
          queue.push(next);
        }
      }
    }

    return result.sort();
  }

  /** Tìm các module đang tắt cần bật trước thì module này mới chạy được, xếp theo thứ tự bật */
  private collectDisabledDependencies(
    moduleName: string,
    modulesMap: ReadonlyMap<string, DiscoveredModuleMeta>,
  ): string[] {
    const visited = new Set<string>();
    const ordered: string[] = [];

    const visit = (name: string): void => {
      const meta = modulesMap.get(name);
      if (!meta) return;
      for (const dep of meta.dependencies) {
        if (visited.has(dep)) continue;
        visited.add(dep);
        visit(dep);
        if (!this.registry.isModuleEnabled(dep)) {
          ordered.push(dep);
        }
      }
    };

    visit(moduleName);
    return ordered;
  }

  /** Tìm các hạ tầng mà module cần nhưng hiện đang tắt */
  private getMissingInfraForModule(moduleName: string): InfraCapabilityKey[] {
    const reqs = MODULE_INFRA_REQUIREMENTS[moduleName] ?? [];
    return reqs.filter((infra) => !this.registry.isInfraEnabled(infra));
  }

  /** Gom thông tin một module cho màn quản trị: đang bật/tắt, có bị khóa, cần khởi động lại, thiếu hạ tầng nào */
  private buildModuleView(
    meta: DiscoveredModuleMeta,
    dependentsMap: ReadonlyMap<string, readonly string[]>,
    dbRow?: SystemModuleStateEntity | null,
  ): ModuleStateView {
    const isLocked = this.registry.isLockedModule(meta.name);
    const bootEnabled = this.registry.isModuleBootEnabled(meta.name);
    const runtimeState = this.registry.getModuleRuntimeState(meta.name);
    const runtimeEnabled = isLocked ? true : runtimeState.enabled;
    const effectiveEnabled = this.registry.isModuleEnabled(meta.name);
    const missingInfra = this.getMissingInfraForModule(meta.name);

    return {
      name: meta.name,
      displayName: meta.displayName,
      version: meta.version,
      type: meta.type,
      category: meta.category,
      description: meta.description,
      bootEnabled,
      runtimeEnabled,
      effectiveEnabled,
      isLocked,
      requiresRestart: runtimeEnabled && !bootEnabled,
      disabledReason: isLocked ? null : (dbRow?.disabledReason ?? runtimeState.reason),
      dependencies: meta.dependencies,
      dependents: dependentsMap.get(meta.name) ?? [],
      missingInfra,
      updatedAt: dbRow?.updatedAt ? dbRow.updatedAt.toISOString() : null,
    };
  }

  /** Gom thông tin một hạ tầng cho màn quản trị: đang bật/tắt, cần khởi động lại, những phần nào đang cần nó */
  private buildInfraView(
    key: InfraCapabilityKey,
    dbRow?: SystemModuleStateEntity | null,
  ): InfraCapabilityView {
    const state = this.registry.getInfraState(key);
    const dependents: string[] = [];
    for (const otherKey of INFRA_CAPABILITY_KEYS) {
      if (INFRA_CAPABILITY_DEPENDENCIES[otherKey].includes(key)) {
        dependents.push(`infra:${otherKey}`);
      }
    }
    for (const [modName, reqs] of Object.entries(MODULE_INFRA_REQUIREMENTS)) {
      if (reqs.includes(key)) {
        dependents.push(modName);
      }
    }

    return {
      key,
      bootEnabled: state.bootEnabled,
      runtimeEnabled: state.runtimeEnabled,
      effectiveEnabled: state.effectiveEnabled,
      requiresRestart: INFRA_REQUIRES_RESTART[key],
      disabledReason: dbRow?.disabledReason ?? state.disabledReason,
      dependents,
      updatedAt: dbRow?.updatedAt ? dbRow.updatedAt.toISOString() : null,
    };
  }

  /** Liệt kê trạng thái toàn bộ các module và hạ tầng trong hệ thống. */
  public async listModuleStates(): Promise<ModuleStatesListResult> {
    const { modules, dependentsMap } = this.discoverModulesMap();
    const dbMap = new Map<string, SystemModuleStateEntity>();

    if (this.stateRepository) {
      try {
        const rows = await this.stateRepository.findAllStates();
        for (const row of rows) {
          dbMap.set(`${row.targetType}:${row.targetKey}`, row);
        }
      } catch {
        // Fallback an toàn nếu bảng chưa sẵn sàng
      }
    }

    const capabilities = INFRA_CAPABILITY_KEYS.map((key) =>
      this.buildInfraView(key, dbMap.get(`infra:${key}`) ?? null),
    );

    const moduleViews = [...modules.values()]
      .map((meta) =>
        this.buildModuleView(meta, dependentsMap, dbMap.get(`module:${meta.name}`) ?? null),
      )
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'core' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    const effectiveEnabledCount = moduleViews.filter((m) => m.effectiveEnabled).length;
    const lockedCount = moduleViews.filter((m) => m.isLocked).length;

    return {
      summary: {
        total: moduleViews.length,
        effectiveEnabled: effectiveEnabledCount,
        disabled: moduleViews.length - effectiveEnabledCount,
        locked: lockedCount,
      },
      capabilities,
      modules: moduleViews,
    };
  }

  /** Bật hoặc tắt một module runtime kèm kiểm tra ràng buộc phụ thuộc. */
  public async toggleModule(
    moduleName: string,
    input: ToggleModuleStateRequest,
    actor?: UserIdentity,
  ): Promise<ToggleModuleStateResult> {
    const norm = moduleName.trim().toLowerCase();
    const { modules, dependentsMap } = this.discoverModulesMap();
    const meta = modules.get(norm);
    if (!meta) {
      throw new NotFoundAppException('settings.moduleNotFound', { module: moduleName });
    }

    if (this.registry.isLockedModule(norm) && !input.enabled) {
      throw new ConflictAppException(
        'settings.moduleLocked',
        [{ module: norm }],
        { module: norm },
        'MODULE_LOCKED',
      );
    }

    const actorUserId = actor?.id ? Number(actor.id) || null : null;
    const reason = input.enabled ? null : input.reason?.trim() || null;
    const affectedModules: string[] = [];

    if (!input.enabled) {
      const activeDependents = this.collectTransitiveActiveDependents(norm, dependentsMap);
      if (activeDependents.length > 0 && !input.cascade) {
        throw new ConflictAppException(
          'settings.moduleHasActiveDependents',
          [{ module: norm, dependents: activeDependents }],
          { module: norm, dependents: activeDependents.join(', ') },
          'MODULE_HAS_ACTIVE_DEPENDENTS',
        );
      }
      const toDisable = [norm, ...activeDependents];
      for (const target of toDisable) {
        await this.persistStateSafe('module', target, false, false, reason, actorUserId);
        this.registry.setModuleRuntimeEnabled(target, false, reason);
        affectedModules.push(target);
      }
    } else {
      const missingInfra = this.getMissingInfraForModule(norm);
      if (missingInfra.length > 0) {
        throw new ConflictAppException(
          'settings.moduleBlockedByInfra',
          [{ module: norm, missingInfra }],
          { module: norm, infra: missingInfra.join(', ') },
          'MODULE_BLOCKED_BY_INFRA',
        );
      }
      const disabledDeps = this.collectDisabledDependencies(norm, modules);
      if (disabledDeps.length > 0 && !input.withDependencies) {
        throw new ConflictAppException(
          'settings.moduleMissingDependencies',
          [{ module: norm, dependencies: disabledDeps }],
          { module: norm, dependencies: disabledDeps.join(', ') },
          'MODULE_MISSING_DEPENDENCIES',
        );
      }
      const toEnable = [...disabledDeps, norm];
      for (const target of toEnable) {
        const depMissingInfra = this.getMissingInfraForModule(target);
        if (depMissingInfra.length > 0) {
          throw new ConflictAppException(
            'settings.moduleBlockedByInfra',
            [{ module: target, missingInfra: depMissingInfra }],
            { module: target, infra: depMissingInfra.join(', ') },
            'MODULE_BLOCKED_BY_INFRA',
          );
        }
        await this.persistStateSafe(
          'module',
          target,
          true,
          this.registry.isLockedModule(target),
          null,
          actorUserId,
        );
        this.registry.setModuleRuntimeEnabled(target, true, null);
        affectedModules.push(target);
      }
    }

    this.syncDependentRegistries();
    await this.broadcastInvalidationSafe(norm, input.enabled ? 'ENABLE' : 'DISABLE');
    await this.recordAuditSafe({
      actor,
      action: input.enabled ? 'MODULE_ENABLED' : 'MODULE_DISABLED',
      targetType: 'module',
      targetKey: norm,
      enabled: input.enabled,
      affectedModules,
      reason,
    });

    const dbRow = this.stateRepository
      ? await this.stateRepository.findByTarget('module', norm).catch(() => null)
      : null;
    const moduleView = this.buildModuleView(meta, dependentsMap, dbRow);

    return {
      module: moduleView,
      affectedModules,
      requiresRestart: moduleView.requiresRestart,
    };
  }

  /** Cập nhật hàng loạt trạng thái nhiều module. */
  public async bulkToggleModules(
    input: BulkToggleModuleStatesRequest,
    actor?: UserIdentity,
  ): Promise<ModuleStatesListResult> {
    for (const item of input.items) {
      await this.toggleModule(
        item.moduleName,
        {
          enabled: item.enabled,
          reason: item.reason,
          cascade: input.cascade,
          withDependencies: input.withDependencies,
        },
        actor,
      );
    }
    return this.listModuleStates();
  }

  /** Bật hoặc tắt một thành phần hạ tầng (`redis`, `queue`, `metrics`, `tracing`, `cache`, `storage`, `runtime-agent`, `log-stream`). */
  public async toggleInfraCapability(
    key: string,
    input: ToggleInfraCapabilityRequest,
    actor?: UserIdentity,
  ): Promise<ToggleInfraCapabilityResult> {
    const norm = key.trim().toLowerCase() as InfraCapabilityKey;
    if (!(INFRA_CAPABILITY_KEYS as readonly string[]).includes(norm)) {
      throw new NotFoundAppException('settings.infraNotFound', { key });
    }

    if (input.enabled) {
      const missingInfra = INFRA_CAPABILITY_DEPENDENCIES[norm].filter(
        (dep) => !this.registry.isInfraEnabled(dep),
      );
      if (missingInfra.length > 0) {
        const errorCode =
          missingInfra.length === 1 && missingInfra[0] === 'redis'
            ? 'INFRA_BLOCKED_BY_REDIS'
            : 'INFRA_BLOCKED_BY_DEPENDENCY';
        throw new ConflictAppException(
          'settings.moduleBlockedByInfra',
          [{ module: norm, missingInfra }],
          { module: norm, infra: missingInfra.join(', ') },
          errorCode,
        );
      }
    }

    const actorUserId = actor?.id ? Number(actor.id) || null : null;
    const reason = input.enabled ? null : input.reason?.trim() || null;

    await this.persistStateSafe('infra', norm, input.enabled, false, reason, actorUserId);
    this.registry.setInfraRuntimeEnabled(norm, input.enabled, reason);

    await this.broadcastInvalidationSafe(`infra:${norm}`, input.enabled ? 'ENABLE' : 'DISABLE');
    await this.recordAuditSafe({
      actor,
      action: input.enabled ? 'INFRA_ENABLED' : 'INFRA_DISABLED',
      targetType: 'infra',
      targetKey: norm,
      enabled: input.enabled,
      affectedModules: [norm],
      reason,
    });

    const dbRow = this.stateRepository
      ? await this.stateRepository.findByTarget('infra', norm).catch(() => null)
      : null;

    return {
      capability: this.buildInfraView(norm, dbRow),
      requiresRestart: INFRA_REQUIRES_RESTART[norm],
    };
  }

  /** Lưu trạng thái bật/tắt vào database; chưa nối database thì bỏ qua, còn lỗi khi lưu thì vẫn ném ra */
  private async persistStateSafe(
    targetType: 'module' | 'infra',
    targetKey: string,
    isEnabled: boolean,
    isLocked: boolean,
    disabledReason: string | null,
    updatedBy: number | null,
  ): Promise<void> {
    if (!this.stateRepository) return;
    if (typeof this.stateRepository.isReady === 'function' && !this.stateRepository.isReady()) {
      return;
    }
    await this.stateRepository.upsertState({
      targetType,
      targetKey,
      isEnabled,
      isLocked,
      disabledReason,
      updatedBy,
    });
  }

  /** Báo cho các tiến trình khác biết trạng thái module vừa đổi; gửi lỗi thì chỉ ghi cảnh báo */
  private async broadcastInvalidationSafe(key: string, action: string): Promise<void> {
    if (!this.cacheInvalidation) return;
    try {
      await this.cacheInvalidation.publish(MODULE_STATES_INVALIDATION_TOPIC, { key, action });
    } catch (err) {
      this.logger.warn(
        `Failed to broadcast module state change (${key}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /** Ghi nhật ký kiểm toán việc bật/tắt module hoặc hạ tầng; ghi lỗi thì bỏ qua để không chặn thao tác */
  private async recordAuditSafe(params: {
    actor?: UserIdentity | undefined;
    action: string;
    targetType: 'module' | 'infra';
    targetKey: string;
    enabled: boolean;
    affectedModules: readonly string[];
    reason: string | null;
  }): Promise<void> {
    if (!this.auditLogService) return;
    try {
      await this.auditLogService.record({
        actor: params.actor,
        module: 'settings',
        feature: 'module-states',
        action: params.action,
        resourceType: params.targetType === 'infra' ? 'infra_capability' : 'system_module',
        resourceId: params.targetKey,
        afterData: {
          enabled: params.enabled,
          affectedModules: params.affectedModules,
          reason: params.reason,
        },
      });
    } catch {
      // Không làm gián đoạn thao tác cấu hình nếu ghi audit log không khả dụng
    }
  }
}
