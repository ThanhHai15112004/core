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
import { DatabaseConnectionService } from '@packages/database/index.js';
import {
  ConflictAppException,
  FeatureFlagRegistryService,
  INFRA_CAPABILITY_DEPENDENCIES,
  INFRA_CAPABILITY_KEYS,
  INFRA_REQUIRES_RESTART,
  type InfraCapabilityKey,
  MODULE_GROUPS,
  MODULE_GROUP_KEYS,
  MODULE_INFRA_REQUIREMENTS,
  MenuRegistryService,
  type ModuleGroupKey,
  ModuleStateRegistryService,
  NotFoundAppException,
  ServiceUnavailableAppException,
  defaultFeatureFlagRegistry,
  defaultMenuRegistry,
  defaultModuleStateRegistry,
} from '@packages/kernel/index.js';
import { AuditLogService, type UserIdentity } from '@packages/security/index.js';
import type {
  ActiveModulesSnapshot,
  IModuleStatesPublicService,
  InfraCapabilityView,
  ModuleGroupView,
  ModuleStateView,
  ModuleStatesListResult,
  ToggleInfraCapabilityResult,
  ToggleModuleGroupResult,
  ToggleModuleStateResult,
} from '../contracts/index.js';
import type { SystemModuleStateEntity } from '../entities/system-module-state.entity.js';
import {
  type ModuleInfo,
  type ModuleMap,
  findActiveDependents,
  findDisabledDependencies,
  findMissingInfra,
  readModuleMap,
} from '../helpers/module-dependencies.helper.js';
import {
  type ModuleStateToSave,
  SystemModuleStateRepository,
} from '../repositories/system-module-state.repository.js';
import type {
  BulkToggleModuleStatesRequest,
  ToggleInfraCapabilityRequest,
  ToggleModuleStateRequest,
} from '../requests/module-states.requests.js';

const MODULE_STATES_INVALIDATION_TOPIC = 'settings.module_states';

/** Cứ 1 phút đọc lại một lần, phòng khi Redis tắt nên không nhận được tin báo từ tiến trình khác. */
const REFRESH_INTERVAL_MS = 60_000;

interface RequestedChange {
  readonly moduleName: string;
  readonly enabled: boolean;
  readonly reason: string | null;
}

interface ChangeOptions {
  readonly cascade?: boolean | undefined;
  readonly withDependencies?: boolean | undefined;
}

interface ChangePlan {
  /** Mọi module sẽ đổi trạng thái, gồm cả module phải đổi theo. */
  readonly changes: readonly RequestedChange[];
  /** Module lõi có chức năng cần module sắp tắt. */
  readonly lockedDependents: readonly string[];
}

/**
 * Bật/tắt module và hạ tầng (Redis, hàng đợi, cache…): lưu vào bảng `system_module_states`,
 * áp dụng ngay và báo cho các tiến trình khác.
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
  private refreshTimer: NodeJS.Timeout | null = null;
  /** Bản trạng thái đã nạp gần nhất, để bỏ qua khi đọc lại mà không có gì đổi. */
  private lastLoaded: string | null = null;
  /** Số lần bật/tắt tại tiến trình này, để không ghi đè bằng dữ liệu đọc từ trước lúc bật/tắt. */
  private localChangeCount = 0;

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
    @Optional()
    @Inject(DatabaseConnectionService)
    private readonly database?: DatabaseConnectionService | null,
  ) {
    this.registry = moduleStateRegistry ?? defaultModuleStateRegistry;
    this.menuRegistry = menuRegistry ?? defaultMenuRegistry;
    this.featureFlagRegistry = featureFlagRegistry ?? defaultFeatureFlagRegistry;
  }

  /** Khi khởi động: ghi nhận hạ tầng nào được bật và đặt lịch nạp trạng thái module từ database */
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
    if (readModuleMap().modules.size === 0) {
      this.logger.error(
        'No module.manifest.json found: module switches, menus and permissions will be empty',
      );
    }

    this.unsubscribeInvalidation =
      this.cacheInvalidation?.subscribe(MODULE_STATES_INVALIDATION_TOPIC, () =>
        this.hydrateFromDbSafe(),
      ) ?? null;
    if (this.database) {
      this.database.onConnected('module switches', () => this.hydrateFromDbSafe());
      this.refreshTimer = setInterval(() => void this.hydrateFromDbSafe(), REFRESH_INTERVAL_MS);
      this.refreshTimer.unref();
    }
    await this.hydrateFromDbSafe();
  }

  /** Khi tắt ứng dụng: ngừng nghe tin và ngừng đọc lại trạng thái module */
  public onModuleDestroy(): void {
    this.unsubscribeInvalidation?.();
    this.unsubscribeInvalidation = null;
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = null;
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

  /** Đọc trạng thái bật/tắt từ database vào RAM; chưa đọc được thì giữ nguyên trạng thái đang có */
  public async hydrateFromDbSafe(): Promise<void> {
    if (!this.stateRepository?.isReady()) {
      this.syncDependentRegistries();
      return;
    }
    try {
      const changeCountBefore = this.localChangeCount;
      const states = (await this.stateRepository.findAllStates()).map((row) => ({
        targetType: row.targetType,
        targetKey: row.targetKey,
        isEnabled: row.isEnabled,
        disabledReason: row.disabledReason ?? null,
      }));
      const loaded = JSON.stringify(states);
      if (loaded === this.lastLoaded || changeCountBefore !== this.localChangeCount) return;

      this.registry.hydrateOverrides(states);
      this.lastLoaded = loaded;
      this.syncDependentRegistries();
    } catch (err) {
      this.logger.warn(`Could not read module switches, keeping current ones: ${messageOf(err)}`);
    }
  }

  /** Báo danh sách module đang bật cho phần menu và cờ tính năng để ẩn/hiện cho khớp */
  private syncDependentRegistries(): void {
    const enabled = this.registry.getEffectiveEnabledModules();
    this.menuRegistry.setInstalledModules(enabled);
    this.menuRegistry.invalidateCache({ action: 'TOGGLE' });
    this.featureFlagRegistry.setInstalledModules(enabled);
  }

  /** Liệt kê trạng thái toàn bộ module, nhóm module và hạ tầng trong hệ thống */
  public async listModuleStates(): Promise<ModuleStatesListResult> {
    const moduleMap = readModuleMap();
    const savedStates = await this.readSavedStates();

    const modules = [...moduleMap.modules.values()]
      .map((info) =>
        this.buildModuleView(info, moduleMap, savedStates.get(`module:${info.name}`) ?? null),
      )
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'core' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    const effectiveEnabled = modules.filter((module) => module.effectiveEnabled).length;

    return {
      summary: {
        total: modules.length,
        effectiveEnabled,
        disabled: modules.length - effectiveEnabled,
        locked: modules.filter((module) => module.isLocked).length,
      },
      capabilities: INFRA_CAPABILITY_KEYS.map((key) =>
        this.buildInfraView(key, savedStates.get(`infra:${key}`) ?? null),
      ),
      modules,
      groups: MODULE_GROUP_KEYS.map((key) => this.buildGroupView(key)),
    };
  }

  /** Bật hoặc tắt một module; module khác đang cần nó thì phải đồng ý tắt theo (`cascade`) */
  public async toggleModule(
    moduleName: string,
    input: ToggleModuleStateRequest,
    actor?: UserIdentity,
  ): Promise<ToggleModuleStateResult> {
    const name = moduleName.trim().toLowerCase();
    const request = { moduleName: name, enabled: input.enabled, reason: cleanReason(input) };
    const plan = await this.changeModules([request], input, name, actor);

    const moduleMap = readModuleMap();
    const savedStates = await this.readSavedStates();
    const module = this.buildModuleView(
      moduleMap.modules.get(name)!,
      moduleMap,
      savedStates.get(`module:${name}`) ?? null,
    );
    return {
      module,
      affectedModules: plan.changes.map((change) => change.moduleName),
      lockedDependents: plan.lockedDependents,
      requiresRestart: module.requiresRestart,
    };
  }

  /** Bật hoặc tắt nhiều module trong một lần: đổi được hết, hoặc báo lỗi và không đổi gì */
  public async bulkToggleModules(
    input: BulkToggleModuleStatesRequest,
    actor?: UserIdentity,
  ): Promise<ModuleStatesListResult> {
    const requests = input.items.map((item) => ({
      moduleName: item.moduleName.trim().toLowerCase(),
      enabled: item.enabled,
      reason: cleanReason(item),
    }));
    await this.changeModules(requests, input, 'bulk', actor);
    return this.listModuleStates();
  }

  /** Bật hoặc tắt cả một nhóm module; khi bật thì bỏ qua module chưa đủ hạ tầng để chạy */
  public async toggleModuleGroup(
    groupKey: ModuleGroupKey,
    input: ToggleModuleStateRequest,
    actor?: UserIdentity,
  ): Promise<ToggleModuleGroupResult> {
    const needChange = this.installedModulesOf(groupKey).filter(
      (name) => this.registry.isModuleEnabled(name) !== input.enabled,
    );
    const skippedModules = input.enabled
      ? needChange.filter((name) => this.missingInfraOf(name).length > 0)
      : [];
    const requests = needChange
      .filter((name) => !skippedModules.includes(name))
      .map((name) => ({ moduleName: name, enabled: input.enabled, reason: cleanReason(input) }));

    const plan = await this.changeModules(requests, input, `group:${groupKey}`, actor);
    return {
      group: this.buildGroupView(groupKey),
      affectedModules: plan.changes.map((change) => change.moduleName),
      lockedDependents: plan.lockedDependents,
      skippedModules,
    };
  }

  /** Bật hoặc tắt một thành phần hạ tầng (`redis`, `queue`, `metrics`, `tracing`, `cache`, `storage`, `runtime-agent`, `log-stream`). */
  public async toggleInfraCapability(
    key: string,
    input: ToggleInfraCapabilityRequest,
    actor?: UserIdentity,
  ): Promise<ToggleInfraCapabilityResult> {
    // Bước 1: kiểm tra hạ tầng có thật và đủ điều kiện để bật
    const name = key.trim().toLowerCase() as InfraCapabilityKey;
    if (!INFRA_CAPABILITY_KEYS.includes(name)) {
      throw new NotFoundAppException('settings.infraNotFound', { key });
    }
    if (input.enabled) this.assertInfraCanTurnOn(name);

    // Bước 2: lưu xuống database
    const reason = cleanReason(input);
    await this.saveStates([
      {
        targetType: 'infra',
        targetKey: name,
        isEnabled: input.enabled,
        isLocked: false,
        disabledReason: reason,
        updatedBy: actorIdOf(actor),
      },
    ]);

    // Bước 3: báo tiến trình khác TRƯỚC khi áp dụng, vì tắt Redis xong thì không gửi tin được nữa
    await this.broadcastChange(`infra:${name}`, input.enabled);
    this.registry.setInfraRuntimeEnabled(name, input.enabled, reason);
    await this.recordAuditSafe({
      actor,
      action: input.enabled ? 'INFRA_ENABLED' : 'INFRA_DISABLED',
      resourceType: 'infra_capability',
      targetKey: name,
      enabled: input.enabled,
      affectedModules: [name],
      reason,
    });

    const savedStates = await this.readSavedStates();
    return {
      capability: this.buildInfraView(name, savedStates.get(`infra:${name}`) ?? null),
      requiresRestart: INFRA_REQUIRES_RESTART[name],
    };
  }

  /** Đổi trạng thái các module: kiểm tra hết trước, lưu một lượt, rồi mới áp dụng và báo nơi khác */
  private async changeModules(
    requests: readonly RequestedChange[],
    options: ChangeOptions,
    label: string,
    actor?: UserIdentity,
  ): Promise<ChangePlan> {
    // Bước 1: tính mọi module sẽ đổi theo; vướng gì thì báo lỗi ngay, chưa lưu gì
    const plan = this.planChanges(requests, options);
    if (plan.changes.length === 0) return plan;

    // Bước 2: lưu tất cả xuống database trong một giao dịch
    await this.saveStates(
      plan.changes.map((change) => ({
        targetType: 'module',
        targetKey: change.moduleName,
        isEnabled: change.enabled,
        isLocked: this.registry.isLockedModule(change.moduleName),
        disabledReason: change.reason,
        updatedBy: actorIdOf(actor),
      })),
    );

    // Bước 3: áp dụng ngay tại tiến trình này
    for (const change of plan.changes) {
      this.registry.setModuleRuntimeEnabled(change.moduleName, change.enabled, change.reason);
    }
    this.syncDependentRegistries();

    // Bước 4: báo tiến trình khác và ghi nhật ký
    for (const enabled of [true, false]) {
      const changed = plan.changes.filter((change) => change.enabled === enabled);
      if (changed.length === 0) continue;
      await this.broadcastChange(label, enabled);
      await this.recordAuditSafe({
        actor,
        action: enabled ? 'MODULE_ENABLED' : 'MODULE_DISABLED',
        resourceType: 'system_module',
        targetKey: label,
        enabled,
        affectedModules: changed.map((change) => change.moduleName),
        reason: changed[0]?.reason ?? null,
      });
    }
    return plan;
  }

  /** Tính mọi module phải đổi theo yêu cầu, gồm module phải tắt theo hoặc phải bật trước */
  private planChanges(requests: readonly RequestedChange[], options: ChangeOptions): ChangePlan {
    const moduleMap = readModuleMap();
    const planned = new Map<string, RequestedChange>();
    const lockedDependents = new Set<string>();
    const isOn = (name: string): boolean =>
      planned.get(name)?.enabled ?? this.registry.isModuleEnabled(name);

    for (const request of requests) {
      this.assertModuleCanChange(request, moduleMap);
      planned.set(request.moduleName, request);
    }
    for (const request of requests) {
      if (request.enabled) {
        this.assertModuleCanTurnOn(request.moduleName);
        const needed = findDisabledDependencies(request.moduleName, moduleMap, isOn);
        this.assertDependenciesAllowed(request.moduleName, needed, options);
        for (const name of needed) {
          this.assertModuleCanTurnOn(name);
          planned.set(name, { ...request, moduleName: name });
        }
      } else {
        const dependents = findActiveDependents(request.moduleName, moduleMap, isOn, (name) =>
          this.registry.isLockedModule(name),
        );
        this.assertDependentsAllowed(request.moduleName, dependents, options);
        for (const name of dependents.toTurnOff) {
          planned.set(name, { ...request, moduleName: name });
        }
        for (const name of dependents.locked) lockedDependents.add(name);
      }
    }
    return { changes: [...planned.values()], lockedDependents: [...lockedDependents].sort() };
  }

  /** Báo lỗi nếu module không tồn tại, hoặc đang đòi tắt một module lõi bắt buộc */
  private assertModuleCanChange(request: RequestedChange, moduleMap: ModuleMap): void {
    const { moduleName, enabled } = request;
    if (!moduleMap.modules.has(moduleName)) {
      throw new NotFoundAppException('settings.moduleNotFound', { module: moduleName });
    }
    if (!enabled && this.registry.isLockedModule(moduleName)) {
      throw new ConflictAppException(
        'settings.moduleLocked',
        [{ module: moduleName }],
        { module: moduleName },
        'MODULE_LOCKED',
      );
    }
  }

  /** Báo lỗi nếu module chưa được cài hoặc hạ tầng nó cần đang tắt */
  private assertModuleCanTurnOn(moduleName: string): void {
    if (!this.registry.isModuleBootEnabled(moduleName)) {
      throw new ConflictAppException(
        'settings.moduleNotInstalled',
        [{ module: moduleName }],
        { module: moduleName },
        'MODULE_NOT_INSTALLED',
      );
    }
    const missingInfra = this.missingInfraOf(moduleName);
    if (missingInfra.length > 0) {
      throw new ConflictAppException(
        'settings.moduleBlockedByInfra',
        [{ module: moduleName, missingInfra }],
        { module: moduleName, infra: missingInfra.join(', ') },
        'MODULE_BLOCKED_BY_INFRA',
      );
    }
  }

  /** Báo lỗi nếu cần bật thêm module khác mà người dùng chưa đồng ý (`withDependencies`) */
  private assertDependenciesAllowed(
    moduleName: string,
    needed: readonly string[],
    options: ChangeOptions,
  ): void {
    if (needed.length === 0 || options.withDependencies) return;
    throw new ConflictAppException(
      'settings.moduleMissingDependencies',
      [{ module: moduleName, dependencies: needed }],
      { module: moduleName, dependencies: needed.join(', ') },
      'MODULE_MISSING_DEPENDENCIES',
    );
  }

  /** Báo lỗi nếu có module khác bị ảnh hưởng mà người dùng chưa đồng ý (`cascade`) */
  private assertDependentsAllowed(
    moduleName: string,
    dependents: { readonly toTurnOff: readonly string[]; readonly locked: readonly string[] },
    options: ChangeOptions,
  ): void {
    const all = [...dependents.toTurnOff, ...dependents.locked];
    if (all.length === 0 || options.cascade) return;
    throw new ConflictAppException(
      'settings.moduleHasActiveDependents',
      [
        {
          module: moduleName,
          dependents: dependents.toTurnOff,
          lockedDependents: dependents.locked,
        },
      ],
      { module: moduleName, dependents: all.join(', ') },
      'MODULE_HAS_ACTIVE_DEPENDENTS',
    );
  }

  /** Báo lỗi nếu hạ tầng cần bật lại phụ thuộc vào hạ tầng khác đang tắt, ví dụ hàng đợi cần Redis */
  private assertInfraCanTurnOn(key: InfraCapabilityKey): void {
    const missingInfra = INFRA_CAPABILITY_DEPENDENCIES[key].filter(
      (dependency) => !this.registry.isInfraEnabled(dependency),
    );
    if (missingInfra.length === 0) return;
    const onlyRedisMissing = missingInfra.length === 1 && missingInfra[0] === 'redis';
    throw new ConflictAppException(
      'settings.moduleBlockedByInfra',
      [{ module: key, missingInfra }],
      { module: key, infra: missingInfra.join(', ') },
      onlyRedisMissing ? 'INFRA_BLOCKED_BY_REDIS' : 'INFRA_BLOCKED_BY_DEPENDENCY',
    );
  }

  /** Tìm các hạ tầng mà module cần nhưng hiện đang tắt */
  private missingInfraOf(moduleName: string): InfraCapabilityKey[] {
    return findMissingInfra(moduleName, (key) => this.registry.isInfraEnabled(key));
  }

  /** Lấy các module trong nhóm mà dự án có cài */
  private installedModulesOf(groupKey: ModuleGroupKey): string[] {
    return MODULE_GROUPS[groupKey].filter((name) => this.registry.isModuleBootEnabled(name));
  }

  /** Gom thông tin một nhóm module cho màn quản trị */
  private buildGroupView(key: ModuleGroupKey): ModuleGroupView {
    const modules = this.installedModulesOf(key);
    const enabledCount = modules.filter((name) => this.registry.isModuleEnabled(name)).length;
    return { key, modules, enabledCount, isEnabled: enabledCount > 0 };
  }

  /** Gom thông tin một module cho màn quản trị: đang bật/tắt, có bị khóa, đã cài chưa, thiếu hạ tầng nào */
  private buildModuleView(
    info: ModuleInfo,
    moduleMap: ModuleMap,
    savedState: SystemModuleStateEntity | null,
  ): ModuleStateView {
    const isLocked = this.registry.isLockedModule(info.name);
    const bootEnabled = this.registry.isModuleBootEnabled(info.name);
    const runtimeState = this.registry.getModuleRuntimeState(info.name);

    return {
      ...info,
      bootEnabled,
      runtimeEnabled: isLocked || runtimeState.enabled,
      effectiveEnabled: this.registry.isModuleEnabled(info.name),
      isLocked,
      requiresRestart: false,
      notInstalled: !bootEnabled,
      disabledReason: isLocked ? null : (savedState?.disabledReason ?? runtimeState.reason),
      dependents: moduleMap.dependents.get(info.name) ?? [],
      missingInfra: this.missingInfraOf(info.name),
      updatedAt: savedState?.updatedAt?.toISOString() ?? null,
    };
  }

  /** Gom thông tin một hạ tầng cho màn quản trị: đang bật/tắt, cần khởi động lại, những phần nào đang cần nó */
  private buildInfraView(
    key: InfraCapabilityKey,
    savedState: SystemModuleStateEntity | null,
  ): InfraCapabilityView {
    const state = this.registry.getInfraState(key);
    const dependentInfra = INFRA_CAPABILITY_KEYS.filter((other) =>
      INFRA_CAPABILITY_DEPENDENCIES[other].includes(key),
    );
    const dependentModules = Object.keys(MODULE_INFRA_REQUIREMENTS).filter((name) =>
      MODULE_INFRA_REQUIREMENTS[name]?.includes(key),
    );

    return {
      key,
      bootEnabled: state.bootEnabled,
      runtimeEnabled: state.runtimeEnabled,
      effectiveEnabled: state.effectiveEnabled,
      requiresRestart: INFRA_REQUIRES_RESTART[key],
      disabledReason: savedState?.disabledReason ?? state.disabledReason,
      dependents: [...dependentInfra.map((infra) => `infra:${infra}`), ...dependentModules],
      updatedAt: savedState?.updatedAt?.toISOString() ?? null,
    };
  }

  /** Đọc các dòng trạng thái đã lưu, tra theo khóa `module:<tên>` hoặc `infra:<tên>`; đọc lỗi thì coi như chưa có */
  private async readSavedStates(): Promise<Map<string, SystemModuleStateEntity>> {
    const rows = (await this.stateRepository?.findAllStates().catch(() => [])) ?? [];
    return new Map(rows.map((row) => [`${row.targetType}:${row.targetKey}`, row]));
  }

  /** Lưu trạng thái xuống database; chưa nối được database thì báo lỗi, không giả vờ là đã lưu */
  private async saveStates(states: readonly ModuleStateToSave[]): Promise<void> {
    this.localChangeCount++;
    this.lastLoaded = null;
    if (!this.stateRepository) return;
    if (!this.stateRepository.isReady()) {
      throw new ServiceUnavailableAppException('settings.moduleStateNotSaved');
    }
    await this.stateRepository.saveStates(states);
  }

  /** Báo cho các tiến trình khác biết trạng thái vừa đổi; gửi lỗi thì chỉ ghi cảnh báo */
  private async broadcastChange(key: string, enabled: boolean): Promise<void> {
    try {
      await this.cacheInvalidation?.publish(MODULE_STATES_INVALIDATION_TOPIC, {
        key,
        action: enabled ? 'ENABLE' : 'DISABLE',
      });
    } catch (err) {
      this.logger.warn(`Failed to broadcast module state change (${key}): ${messageOf(err)}`);
    }
  }

  /** Ghi nhật ký kiểm toán việc bật/tắt; ghi lỗi thì bỏ qua để không chặn thao tác */
  private async recordAuditSafe(params: {
    actor?: UserIdentity | undefined;
    action: string;
    resourceType: 'infra_capability' | 'system_module';
    targetKey: string;
    enabled: boolean;
    affectedModules: readonly string[];
    reason: string | null;
  }): Promise<void> {
    try {
      await this.auditLogService?.record({
        actor: params.actor,
        module: 'settings',
        feature: 'module-states',
        action: params.action,
        resourceType: params.resourceType,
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

/** Lý do tắt do người dùng nhập; khi bật lại thì không giữ lý do cũ */
function cleanReason(input: { enabled: boolean; reason?: string | undefined }): string | null {
  return input.enabled ? null : input.reason?.trim() || null;
}

/** Mã người thực hiện dạng số để lưu database; không có thì trả null */
function actorIdOf(actor?: UserIdentity): number | null {
  return Number(actor?.id) || null;
}

/** Lấy nội dung lỗi để ghi log */
function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
