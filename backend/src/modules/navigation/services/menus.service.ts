import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
  Optional,
} from '@nestjs/common';
import { BaseCacheProvider, CacheInvalidationService } from '@packages/cache/index.js';
import { DatabaseConnectionService } from '@packages/database/index.js';
import {
  type BuildAuthorizedMenuTreeOptions,
  ConflictAppException,
  MENU_POSITION,
  MENU_STATUS,
  MENU_STATUS_NAME_BY_CODE,
  MENU_TYPE,
  type MenuManifestItem,
  MenuRegistryService,
  type MenuStatusCode,
  type MenuTreeEvaluationResult,
  NotFoundAppException,
  type RegisteredMenuDefinition,
  defaultMenuRegistry,
  detectMenuCycle,
  parseMenuStatusCode,
  validateMenuInput,
} from '@packages/kernel/index.js';
import { AuditLogService, type UserIdentity } from '@packages/security/index.js';
import type {
  DeleteMenuResult,
  INavigationPublicService,
  InvalidateMenuCacheResult,
  MenuSummary,
  SyncMenusResult,
} from '../contracts/index.js';
import {
  MENU_TREE_CACHE_PREFIX,
  MENU_TREE_CACHE_TTL_SEC,
  type MenuAuditActionType,
} from '../enum/navigation.enum.js';
import {
  mapMenuDefinitionToSummary,
  persistMenuAndDescendantsToDatabase,
  persistSingleMenuToDatabase,
  recordMenuAuditLog,
  resolveParentMenuFromRegistry,
  serializeMenuState,
  syncManifestMenusToDatabaseAndRegistry,
  syncMenuEntityToRegistry,
} from '../helpers/menus.helper.js';
import { MenuRepository } from '../repositories/menu.repository.js';
import type {
  CreateMenuRequest,
  ListMenusQuery,
  ReorderMenusRequest,
  ToggleMenuRequest,
  UpdateMenuRequest,
} from '../requests/navigation.requests.js';

const MENU_INVALIDATION_TOPIC = 'navigation.menus';

@Injectable()
export class MenusService implements INavigationPublicService, OnModuleInit, OnModuleDestroy {
  private readonly registry: MenuRegistryService;
  private readonly trackedL2CacheKeys = new Set<string>();
  private dbHydrated = false;
  private isHandlingRemoteInvalidation = false;
  private unsubscribeInvalidation: (() => void) | null = null;

  constructor(
    @Optional()
    @Inject(MenuRepository)
    private readonly menuRepository?: MenuRepository | null,
    @Optional()
    @Inject(MenuRegistryService)
    menuRegistry?: MenuRegistryService | null,
    @Optional()
    @Inject(AuditLogService)
    private readonly auditLogService?: AuditLogService | null,
    @Optional()
    @Inject(BaseCacheProvider)
    private readonly cacheProvider?: BaseCacheProvider | null,
    @Optional()
    @Inject(CacheInvalidationService)
    private readonly cacheInvalidation?: CacheInvalidationService | null,
    @Optional()
    @Inject(DatabaseConnectionService)
    private readonly database?: DatabaseConnectionService | null,
  ) {
    this.registry = menuRegistry ?? defaultMenuRegistry;
    this.registry.onMenuChanged(() => {
      if (!this.isHandlingRemoteInvalidation) {
        void this.clearL2CacheSafe();
      }
    });
    this.subscribeToCrossInstanceInvalidation();
  }

  /** Khi khởi động, nghe tin báo menu thay đổi từ máy khác và đồng bộ menu khai báo trong code */
  public async onModuleInit(): Promise<void> {
    this.subscribeToCrossInstanceInvalidation();
    this.database?.onConnected('menus', async () => this.forgetLoadedMenus());
    try {
      await this.syncManifests();
    } catch {
      // Allow graceful startup before migration/seeding
    }
  }

  /** Khi tắt ứng dụng, ngừng nghe tin báo menu thay đổi từ máy khác */
  public onModuleDestroy(): void {
    if (this.unsubscribeInvalidation) {
      this.unsubscribeInvalidation();
      this.unsubscribeInvalidation = null;
    }
  }

  /** Nghe tin báo menu thay đổi từ máy khác để xóa cache và nạp lại menu từ database ở lần dùng sau */
  private subscribeToCrossInstanceInvalidation(): void {
    if (this.unsubscribeInvalidation || !this.cacheInvalidation) return;
    this.unsubscribeInvalidation = this.cacheInvalidation.subscribe(
      MENU_INVALIDATION_TOPIC,
      async () => {
        this.forgetLoadedMenus();
      },
    );
  }

  /** Bỏ bản menu đang giữ trong RAM để lần dùng sau đọc lại từ database */
  private forgetLoadedMenus(): void {
    try {
      this.isHandlingRemoteInvalidation = true;
      this.registry.invalidateCache({ action: 'INVALIDATE' });
      this.trackedL2CacheKeys.clear();
      this.dbHydrated = false;
    } finally {
      this.isHandlingRemoteInvalidation = false;
    }
  }

  /** Cập nhật danh sách module đang cài để ẩn, hiện menu tương ứng, đồng thời xóa cache menu */
  public setInstalledModules(modules: readonly string[]): void {
    this.registry.setInstalledModules(modules);
    void this.clearL2CacheSafe();
  }

  /** Đồng bộ menu khai báo trong code (hoặc danh sách truyền vào) vào database và RAM */
  public async syncManifests(customMenus?: readonly MenuManifestItem[]): Promise<SyncMenusResult> {
    return syncManifestMenusToDatabaseAndRegistry({
      customMenus,
      registry: this.registry,
      menuRepository: this.menuRepository,
      clearL2CacheSafe: () => this.clearL2CacheSafe(),
      markHydrated: () => {
        this.dbHydrated = true;
      },
    });
  }

  /** Lấy danh sách menu, có thể lọc theo module, trạng thái, loại, menu cha, cấp, vị trí, từ khóa */
  public async listMenus(query?: ListMenusQuery): Promise<MenuSummary[]> {
    await this.ensureHydrated();
    const items = this.registry.listMenus({
      module: query?.module,
      status: query?.status,
      type: query?.type,
      parent: query?.parent === 0 ? null : query?.parent,
      level: query?.level,
      position: query?.position,
      search: query?.q,
    });
    return items.map((m) => mapMenuDefinitionToSummary(m));
  }

  /** Lấy một menu theo mã; không tìm thấy thì báo lỗi */
  public async getMenuByCode(code: string): Promise<MenuSummary> {
    await this.ensureHydrated();
    const normCode = code.trim().toUpperCase();
    const def = this.registry.getMenuByCode(normCode);
    if (!def) {
      throw new NotFoundAppException(`Menu '${normCode}' not found`);
    }
    return mapMenuDefinitionToSummary(def);
  }

  /** Dựng cây menu mà người dùng được thấy theo vai trò và quyền, ưu tiên lấy từ cache RAM rồi đến Redis */
  public async getAuthorizedMenuTree(
    options?: BuildAuthorizedMenuTreeOptions,
  ): Promise<MenuTreeEvaluationResult> {
    await this.ensureHydrated();

    const mergedPermissions = new Set<string>(
      (options?.permissions ?? []).map((p) => p.trim().toLowerCase()).filter(Boolean),
    );
    const roles = (options?.roles ?? []).map((r) => r.trim()).filter(Boolean);

    if (roles.length > 0) {
      const rolePerms = await this.registry.resolvePermissionsForRoles(roles);
      for (const rp of rolePerms) {
        mergedPermissions.add(rp);
      }
      if (this.registry !== defaultMenuRegistry) {
        const globalRolePerms = await defaultMenuRegistry.resolvePermissionsForRoles(roles);
        for (const rp of globalRolePerms) {
          mergedPermissions.add(rp);
        }
      }
    }

    const effectiveOptions: BuildAuthorizedMenuTreeOptions = {
      ...options,
      permissions: Array.from(mergedPermissions),
      roles,
    };

    // 1. Ưu tiên L1 Cache cục bộ (không tốn network round-trip)
    const l1Hit = this.registry.getCachedMenuTree(effectiveOptions);
    if (l1Hit) {
      return l1Hit;
    }

    // 2. Nếu L1 miss, đọc từ Redis L2 Cache (dùng chung giữa nhiều API instances)
    const { l2Suffix } = this.registry.buildMenuTreeCacheKey(effectiveOptions);
    const l2Key = `${MENU_TREE_CACHE_PREFIX}${l2Suffix}`;
    if (this.cacheProvider) {
      try {
        const l2Hit = await this.cacheProvider.get<MenuTreeEvaluationResult>(l2Key);
        if (l2Hit && Array.isArray(l2Hit.items)) {
          this.registry.seedMenuTreeCache(effectiveOptions, l2Hit.items);
          return {
            ...l2Hit,
            fromCache: true,
          };
        }
      } catch {
        // Ignore L2 cache read error and rebuild safely
      }
    }

    // 3. L1 & L2 miss -> dựng cây menu mới và lưu xuống L2 Cache
    const result = this.registry.buildAuthorizedMenuTree(effectiveOptions);

    if (this.cacheProvider && !result.fromCache) {
      try {
        this.trackedL2CacheKeys.add(l2Key);
        await this.cacheProvider.set(l2Key, result, MENU_TREE_CACHE_TTL_SEC);
      } catch {
        // Ignore L2 cache write error
      }
    }

    return result;
  }

  /** Tạo menu mới, xóa cache menu và ghi nhật ký kiểm toán; trùng mã thì báo lỗi */
  public async createMenu(dto: CreateMenuRequest, actor?: UserIdentity): Promise<MenuSummary> {
    await this.ensureHydrated();
    const validated = validateMenuInput({
      code: dto.code,
      name: dto.name,
      status: dto.status ?? MENU_STATUS.ACTIVE,
      link: dto.link,
      linkApi: dto.linkApi,
      type: dto.type ?? (dto.link ? MENU_TYPE.ITEM : MENU_TYPE.GROUP),
      key: dto.key,
      numOrder: dto.numOrder ?? 0,
      icon: dto.icon,
      position: dto.position ?? MENU_POSITION.SIDEBAR,
    });

    if (this.registry.getMenuByCode(validated.code)) {
      throw new ConflictAppException(`Menu '${validated.code}' already exists`);
    }

    const resolvedParent = resolveParentMenuFromRegistry(this.registry, dto.parent, dto.parentCode);
    const level = resolvedParent ? resolvedParent.level + 1 : 1;
    const moduleName = (dto.module ?? 'navigation').trim().toLowerCase();
    const nowIso = new Date().toISOString();
    let menuId = 0;

    if (this.menuRepository) {
      const saved = await this.menuRepository.saveEntity({
        code: validated.code,
        name: validated.name,
        status: validated.status,
        link: validated.link,
        linkApi: validated.linkApi,
        type: validated.type,
        parent: resolvedParent ? resolvedParent.id : null,
        level,
        key: validated.key,
        numOrder: validated.numOrder,
        icon: validated.icon,
        position: validated.position,
      });
      menuId = saved.id;
    }

    const registered = this.registry.registerMenu({
      id: menuId,
      code: validated.code,
      module: moduleName,
      name: validated.name,
      status: validated.status,
      link: validated.link,
      linkApi: validated.linkApi,
      type: validated.type,
      parent: resolvedParent ? resolvedParent.id : null,
      parentCode: resolvedParent ? resolvedParent.code : null,
      level,
      key: validated.key,
      numOrder: validated.numOrder,
      icon: validated.icon,
      position: validated.position,
      updatedAt: nowIso,
    });

    await this.clearL2CacheSafe();
    await this.recordAudit({
      action: 'CREATE',
      code: registered.code,
      oldState: null,
      newState: serializeMenuState(registered),
      actor,
      reason: dto.reason ?? `Created menu ${registered.code}`,
    });

    return mapMenuDefinitionToSummary(registered);
  }

  /** Sửa một menu, có thể đổi menu cha, và ghi nhật ký kiểm toán; chuyển vào menu con của nó thì báo lỗi */
  public async updateMenu(
    code: string,
    dto: UpdateMenuRequest,
    actor?: UserIdentity,
  ): Promise<MenuSummary> {
    await this.ensureHydrated();
    const normCode = code.trim().toUpperCase();
    const existing = this.registry.getMenuByCode(normCode);
    if (!existing) {
      throw new NotFoundAppException(`Menu '${normCode}' not found`);
    }

    const oldState = serializeMenuState(existing);

    let nextParentId = existing.parent;
    let nextParentCode = existing.parentCode;
    if (dto.parent !== undefined || dto.parentCode !== undefined) {
      const resolvedParent = resolveParentMenuFromRegistry(
        this.registry,
        dto.parent,
        dto.parentCode,
      );
      nextParentId = resolvedParent ? resolvedParent.id : null;
      nextParentCode = resolvedParent ? resolvedParent.code : null;
      detectMenuCycle(
        existing.id,
        nextParentId,
        (currId) => this.registry.getMenuById(currId)?.parent ?? null,
      );
    }

    const validated = validateMenuInput({
      code: existing.code,
      name: dto.name !== undefined ? dto.name : existing.name,
      status: dto.status !== undefined ? dto.status : existing.status,
      link: dto.link !== undefined ? dto.link : existing.link,
      linkApi: dto.linkApi !== undefined ? dto.linkApi : existing.linkApi,
      type: dto.type !== undefined ? dto.type : existing.type,
      key: dto.key !== undefined ? dto.key : existing.key,
      numOrder: dto.numOrder !== undefined ? dto.numOrder : existing.numOrder,
      icon: dto.icon !== undefined ? dto.icon : existing.icon,
      position: dto.position !== undefined ? dto.position : existing.position,
    });

    const parentDef = nextParentId !== null ? this.registry.getMenuById(nextParentId) : null;
    const nextLevel = parentDef ? parentDef.level + 1 : 1;
    const nowIso = new Date().toISOString();

    const menusBefore = this.copyMenus();
    const updated = this.registry.registerMenu({
      ...existing,
      name: validated.name,
      status: validated.status,
      link: validated.link,
      linkApi: validated.linkApi,
      type: validated.type,
      parent: nextParentId,
      parentCode: nextParentCode,
      level: nextLevel,
      key: validated.key,
      numOrder: validated.numOrder,
      icon: validated.icon,
      position: validated.position,
      updatedAt: nowIso,
    });

    await this.saveOrRestore(menusBefore, () =>
      persistMenuAndDescendantsToDatabase(updated.id, this.registry, this.menuRepository),
    );
    await this.clearL2CacheSafe();
    await this.recordAudit({
      action: 'UPDATE',
      code: updated.code,
      oldState,
      newState: serializeMenuState(updated),
      actor,
      reason: dto.reason ?? `Updated menu ${updated.code}`,
    });

    return mapMenuDefinitionToSummary(updated);
  }

  /** Bật hoặc tắt một menu, có thể áp dụng cho mọi menu con cháu, và ghi nhật ký kiểm toán */
  public async toggleMenu(
    code: string,
    dto?: ToggleMenuRequest,
    actor?: UserIdentity,
  ): Promise<MenuSummary> {
    await this.ensureHydrated();
    const normCode = code.trim().toUpperCase();
    const existing = this.registry.getMenuByCode(normCode);
    if (!existing) {
      throw new NotFoundAppException(`Menu '${normCode}' not found`);
    }

    const oldState = serializeMenuState(existing);
    const nextStatus: MenuStatusCode =
      dto?.status !== undefined
        ? parseMenuStatusCode(dto.status)
        : existing.status === MENU_STATUS.ACTIVE
          ? MENU_STATUS.INACTIVE
          : MENU_STATUS.ACTIVE;

    const nowIso = new Date().toISOString();
    const menusBefore = this.copyMenus();
    const updated = this.registry.registerMenu({
      ...existing,
      status: nextStatus,
      updatedAt: nowIso,
    });

    if (dto?.cascadeChildren) {
      const descendantIds = this.registry.getDescendantIds(existing.id);
      for (const childId of descendantIds) {
        const child = this.registry.getMenuById(childId);
        if (child) {
          this.registry.registerMenu(
            {
              ...child,
              status: nextStatus,
              updatedAt: nowIso,
            },
            { silent: true },
          );
        }
      }
      this.registry.invalidateCache({ action: 'TOGGLE', code: updated.code });
    }

    await this.saveOrRestore(menusBefore, () =>
      persistMenuAndDescendantsToDatabase(updated.id, this.registry, this.menuRepository),
    );
    await this.clearL2CacheSafe();
    await this.recordAudit({
      action: 'TOGGLE',
      code: updated.code,
      oldState,
      newState: {
        ...serializeMenuState(updated),
        cascadeChildren: Boolean(dto?.cascadeChildren),
      },
      actor,
      reason:
        dto?.reason ??
        `Toggled menu ${updated.code} status to ${MENU_STATUS_NAME_BY_CODE[nextStatus]}`,
    });

    return mapMenuDefinitionToSummary(this.registry.getMenuByCode(normCode)!);
  }

  /** Sắp xếp lại thứ tự và menu cha của nhiều menu cùng lúc, có ghi nhật ký kiểm toán */
  public async reorderMenus(
    dto: ReorderMenusRequest,
    actor?: UserIdentity,
  ): Promise<MenuSummary[]> {
    await this.ensureHydrated();
    const updatedCodes: string[] = [];
    const nowIso = new Date().toISOString();
    const menusBefore = this.copyMenus();

    for (const item of dto.items) {
      const normCode = item.code.trim().toUpperCase();
      const existing = this.registry.getMenuByCode(normCode);
      if (!existing) {
        throw new NotFoundAppException(`Menu '${normCode}' not found`);
      }

      let nextParentId = existing.parent;
      let nextParentCode = existing.parentCode;
      if (item.parent !== undefined || item.parentCode !== undefined) {
        const resolvedParent = resolveParentMenuFromRegistry(
          this.registry,
          item.parent,
          item.parentCode,
        );
        nextParentId = resolvedParent ? resolvedParent.id : null;
        nextParentCode = resolvedParent ? resolvedParent.code : null;
        detectMenuCycle(
          existing.id,
          nextParentId,
          (currId) => this.registry.getMenuById(currId)?.parent ?? null,
        );
      }

      this.registry.registerMenu(
        {
          ...existing,
          numOrder: Math.trunc(item.numOrder),
          parent: nextParentId,
          parentCode: nextParentCode,
          updatedAt: nowIso,
        },
        { silent: true },
      );
      updatedCodes.push(normCode);
    }

    this.registry.recomputeHierarchyLevels();
    this.registry.invalidateCache({ action: 'REORDER' });

    await this.saveOrRestore(menusBefore, async () => {
      for (const code of updatedCodes) {
        const def = this.registry.getMenuByCode(code);
        if (def) {
          await persistSingleMenuToDatabase(def, this.menuRepository);
        }
      }
    });

    await this.clearL2CacheSafe();
    await this.recordAudit({
      action: 'REORDER',
      code: updatedCodes.join(','),
      oldState: null,
      newState: { items: dto.items },
      actor,
      reason: dto.reason ?? `Reordered ${updatedCodes.length} menu item(s)`,
    });

    return updatedCodes
      .map((c) => this.registry.getMenuByCode(c))
      .filter((m): m is RegisteredMenuDefinition => Boolean(m))
      .map((m) => mapMenuDefinitionToSummary(m));
  }

  /** Chụp lại các menu trong RAM trước khi sửa, để còn trả về nếu lưu hỏng */
  private copyMenus(): RegisteredMenuDefinition[] {
    return this.registry.listMenus().map((menu) => ({ ...menu }));
  }

  /** Lưu thay đổi menu xuống database; lưu hỏng thì trả menu trong RAM về như trước rồi báo lỗi */
  private async saveOrRestore(
    menusBefore: readonly RegisteredMenuDefinition[],
    save: () => Promise<void>,
  ): Promise<void> {
    try {
      await save();
    } catch (error) {
      for (const menu of menusBefore) {
        this.registry.registerMenu(menu, { silent: true });
      }
      this.registry.invalidateCache({ action: 'UPDATE' });
      throw error;
    }
  }

  /** Xóa mềm một menu và ghi nhật ký kiểm toán; menu còn menu con thì báo lỗi */
  public async deleteMenu(code: string, actor?: UserIdentity): Promise<DeleteMenuResult> {
    await this.ensureHydrated();
    const normCode = code.trim().toUpperCase();
    const existing = this.registry.getMenuByCode(normCode);
    if (!existing) {
      throw new NotFoundAppException(`Menu '${normCode}' not found`);
    }

    const directChildren = this.registry.getDirectChildren(existing.id);
    if (directChildren.length > 0) {
      throw new ConflictAppException(
        `Cannot delete menu '${existing.code}' while it still has ${directChildren.length} child menu(s): ${directChildren.map((c) => c.code).join(', ')}`,
      );
    }

    const oldState = serializeMenuState(existing);

    if (this.menuRepository) {
      const dbEntity = await this.menuRepository.findByCode(normCode);
      if (dbEntity) {
        await this.menuRepository.repository.softDelete(dbEntity.id);
      }
    }

    this.registry.removeMenu(normCode);
    await this.clearL2CacheSafe();
    await this.recordAudit({
      action: 'DELETE',
      code: existing.code,
      oldState,
      newState: { deleted: true },
      actor,
      reason: `Deleted menu ${existing.code}`,
    });

    return {
      deleted: true,
      code: existing.code,
      id: existing.id,
    };
  }

  /** Xóa cache cây menu ở RAM, Redis và báo các máy khác cùng xóa */
  public async invalidateCache(): Promise<InvalidateMenuCacheResult> {
    const cacheVersion = this.registry.invalidateCache({ action: 'INVALIDATE' });
    await this.clearL2CacheSafe();
    return {
      invalidated: true,
      cacheVersion,
    };
  }

  /** Đảm bảo menu đã được nạp từ database trước khi dùng; chưa có menu nào thì đồng bộ từ code */
  private async ensureHydrated(): Promise<void> {
    if (this.dbHydrated) return;

    if (this.menuRepository && this.registry.listMenus().length > 0) {
      try {
        const dbMenus = await this.menuRepository.findFiltered();
        if (dbMenus.length > 0) {
          const activeCodes = new Set<string>();
          for (const dbMenu of dbMenus) {
            const normCode = dbMenu.code.trim().toUpperCase();
            activeCodes.add(normCode);
            const existingModule = this.registry.getMenuByCode(normCode)?.module ?? 'navigation';
            syncMenuEntityToRegistry(dbMenu, this.registry, existingModule);
          }
          for (const current of this.registry.listMenus()) {
            if (!activeCodes.has(current.code.trim().toUpperCase())) {
              this.registry.removeMenu(current.code);
            }
          }
          this.registry.recomputeHierarchyLevels();
          this.registry.invalidateCache({ action: 'SYNC', silent: true });
          this.dbHydrated = true;
          return;
        }
      } catch {
        // Fallback to manifest sync if DB is unavailable
      }
    }

    if (this.registry.listMenus().length === 0) {
      await this.syncManifests();
      this.dbHydrated = true;
    } else {
      this.dbHydrated = true;
    }
  }

  /** Xóa cache cây menu trong Redis và báo các máy khác cùng xóa; lỗi thì bỏ qua */
  private async clearL2CacheSafe(): Promise<void> {
    if (this.cacheProvider) {
      const keys = Array.from(this.trackedL2CacheKeys);
      this.trackedL2CacheKeys.clear();
      if (typeof this.cacheProvider.deleteByPrefix === 'function') {
        try {
          await this.cacheProvider.deleteByPrefix(MENU_TREE_CACHE_PREFIX);
        } catch {
          // Fallback to tracked key deletion below
        }
      }
      for (const key of keys) {
        try {
          await this.cacheProvider.delete(key);
        } catch {
          // Ignore L2 cache error
        }
      }
    }

    if (this.cacheInvalidation && !this.isHandlingRemoteInvalidation) {
      await this.cacheInvalidation
        .publish(MENU_INVALIDATION_TOPIC, { action: 'invalidate' })
        .catch(() => false);
    }
  }

  /** Ghi nhật ký kiểm toán cho một thay đổi menu; ghi lỗi không làm hỏng thao tác chính */
  private async recordAudit(params: {
    action: MenuAuditActionType;
    code: string;
    oldState: Record<string, unknown> | null;
    newState: Record<string, unknown>;
    actor?: UserIdentity | undefined;
    reason?: string | null | undefined;
  }): Promise<void> {
    await recordMenuAuditLog({
      ...params,
      auditLogService: this.auditLogService,
    });
  }
}
