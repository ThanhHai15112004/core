import { Injectable } from '@nestjs/common';
import { discoverInstalledModules, scanModuleManifests } from '../contracts/manifest.contract.js';
import {
  INFRA_CAPABILITY_DEPENDENCIES,
  INFRA_CAPABILITY_KEYS,
  INFRA_REQUIRES_RESTART,
  LOCKED_CORE_MODULES,
  LOCKED_WHEN_INSTALLED_MODULES,
  type InfraCapabilityKey,
  type InfraCapabilityStateView,
  type ModuleStateChangeEvent,
  type ModuleStateOverride,
  type ModuleStateSnapshot,
} from '../contracts/module-state.contract.js';

export type ModuleStateChangeListener = (event: ModuleStateChangeEvent) => void;

const LOCKED_CORE_SET = new Set<string>(LOCKED_CORE_MODULES);
const LOCKED_WHEN_INSTALLED_SET = new Set<string>(LOCKED_WHEN_INSTALLED_MODULES);

/**
 * Registry dùng chung ở tầng Kernel lưu trạng thái bật/tắt của từng Module và từng Hạ tầng
 * (`redis`, `queue`, `metrics`, `tracing`, `cache`, `storage`, `runtime-agent`, `log-stream`)
 * kết hợp giữa cấu hình boot và cấu hình DB runtime.
 */
@Injectable()
export class ModuleStateRegistryService {
  private readonly bootEnabledModules = new Set<string>();
  private readonly knownModules = new Set<string>();
  private readonly runtimeModuleOverrides = new Map<
    string,
    { enabled: boolean; reason: string | null }
  >();
  private readonly infraBootFlags: Record<InfraCapabilityKey, boolean> = {
    redis: true,
    queue: true,
    metrics: true,
    tracing: true,
    cache: true,
    storage: true,
    'runtime-agent': true,
    'log-stream': true,
  };
  private readonly infraRuntimeOverrides = new Map<
    InfraCapabilityKey,
    { enabled: boolean; reason: string | null }
  >();
  private readonly listeners = new Set<ModuleStateChangeListener>();

  constructor() {
    this.initializeDefaults();
  }

  private initializeDefaults(): void {
    this.bootEnabledModules.clear();
    this.knownModules.clear();
    for (const entry of scanModuleManifests()) {
      this.knownModules.add(entry.moduleName.trim().toLowerCase());
    }
    for (const mod of discoverInstalledModules()) {
      const norm = mod.trim().toLowerCase();
      if (norm && norm !== 'core') {
        this.bootEnabledModules.add(norm);
        this.knownModules.add(norm);
      }
    }
    for (const locked of LOCKED_CORE_MODULES) {
      this.bootEnabledModules.add(locked);
      this.knownModules.add(locked);
    }
  }

  /** Reset toàn bộ trạng thái về mặc định ban đầu (chỉ dùng trong unit test). */
  public resetForTest(): void {
    this.runtimeModuleOverrides.clear();
    this.infraRuntimeOverrides.clear();
    for (const key of INFRA_CAPABILITY_KEYS) {
      this.infraBootFlags[key] = true;
    }
    this.initializeDefaults();
  }

  /** Kiểm tra module có bị khóa không cho tắt: nhóm lõi, hoặc nhóm "đã cài thì phải bật". */
  public isLockedModule(moduleName: string): boolean {
    const norm = moduleName.trim().toLowerCase();
    if (LOCKED_CORE_SET.has(norm)) return true;
    return LOCKED_WHEN_INSTALLED_SET.has(norm) && this.bootEnabledModules.has(norm);
  }

  /** Tên này có phải một module thật mà hệ thống biết không (tên lạ thì không coi là module đã tắt) */
  public isKnownModule(moduleName: string): boolean {
    const norm = moduleName.trim().toLowerCase();
    return this.knownModules.has(norm) || this.isLockedModule(norm);
  }

  /** Cập nhật danh sách module đã được nạp lúc khởi động (SelectiveApiModule / SelectiveWorkerModule). */
  public setBootEnabledModules(modules: readonly string[]): void {
    this.bootEnabledModules.clear();
    for (const locked of LOCKED_CORE_MODULES) {
      this.bootEnabledModules.add(locked);
    }
    for (const mod of modules) {
      const norm = mod.trim().toLowerCase();
      if (norm && norm !== 'core') {
        this.bootEnabledModules.add(norm);
        this.knownModules.add(norm);
      }
    }
    this.emit({
      targetType: 'module',
      targetKey: '*',
      isEnabled: true,
      action: 'BOOT_SYNC',
    });
  }

  /** Cập nhật cờ hạ tầng đọc từ biến môi trường lúc khởi động. */
  public setInfraBootFlags(flags: Partial<Record<InfraCapabilityKey, boolean>>): void {
    for (const key of INFRA_CAPABILITY_KEYS) {
      const val = flags[key];
      if (typeof val === 'boolean') {
        this.infraBootFlags[key] = val;
      }
    }
    for (const key of INFRA_CAPABILITY_KEYS) {
      const deps = INFRA_CAPABILITY_DEPENDENCIES[key];
      if (deps.some((dep) => !this.infraBootFlags[dep])) {
        this.infraBootFlags[key] = false;
      }
    }
    this.emit({
      targetType: 'infra',
      targetKey: '*',
      isEnabled: true,
      action: 'BOOT_SYNC',
    });
  }

  /** Nạp hàng loạt ghi đè trạng thái từ bảng DB `system_module_states`. */
  public hydrateOverrides(items: readonly ModuleStateOverride[]): void {
    this.runtimeModuleOverrides.clear();
    this.infraRuntimeOverrides.clear();
    for (const item of items) {
      const normKey = item.targetKey.trim().toLowerCase();
      if (!normKey) continue;
      if (item.targetType === 'infra') {
        if ((INFRA_CAPABILITY_KEYS as readonly string[]).includes(normKey)) {
          this.infraRuntimeOverrides.set(normKey as InfraCapabilityKey, {
            enabled: Boolean(item.isEnabled),
            reason: item.disabledReason ?? null,
          });
        }
      } else if (!this.isLockedModule(normKey)) {
        this.runtimeModuleOverrides.set(normKey, {
          enabled: Boolean(item.isEnabled),
          reason: item.disabledReason ?? null,
        });
      }
    }
    this.emit({
      targetType: 'module',
      targetKey: '*',
      isEnabled: true,
      action: 'HYDRATE',
    });
  }

  /** Cập nhật trạng thái runtime của 1 module và phát sự kiện đồng bộ. */
  public setModuleRuntimeEnabled(
    moduleName: string,
    enabled: boolean,
    reason: string | null = null,
  ): void {
    const norm = moduleName.trim().toLowerCase();
    if (!norm || this.isLockedModule(norm)) return;
    this.runtimeModuleOverrides.set(norm, { enabled, reason: enabled ? null : reason });
    this.knownModules.add(norm);
    this.emit({
      targetType: 'module',
      targetKey: norm,
      isEnabled: enabled,
      action: 'TOGGLE',
    });
  }

  /** Cập nhật trạng thái runtime của 1 thành phần hạ tầng và phát sự kiện đồng bộ. */
  public setInfraRuntimeEnabled(
    key: InfraCapabilityKey,
    enabled: boolean,
    reason: string | null = null,
  ): void {
    this.infraRuntimeOverrides.set(key, { enabled, reason: enabled ? null : reason });
    this.emit({
      targetType: 'infra',
      targetKey: key,
      isEnabled: enabled,
      action: 'TOGGLE',
    });
  }

  /** Kiểm tra module có được nạp lúc khởi động không. */
  public isModuleBootEnabled(moduleName: string): boolean {
    const norm = moduleName.trim().toLowerCase();
    if (!norm || norm === 'core' || this.isLockedModule(norm)) return true;
    return this.bootEnabledModules.has(norm);
  }

  /** Trạng thái DB runtime của 1 module (mặc định true nếu chưa ghi đè). */
  public getModuleRuntimeState(moduleName: string): { enabled: boolean; reason: string | null } {
    const norm = moduleName.trim().toLowerCase();
    if (this.isLockedModule(norm)) return { enabled: true, reason: null };
    return this.runtimeModuleOverrides.get(norm) ?? { enabled: true, reason: null };
  }

  /** Kiểm tra module hiện có đang được bật hiệu lực (boot && runtime) hay không. */
  public isModuleEnabled(moduleName: string): boolean {
    const norm = moduleName.trim().toLowerCase();
    if (!norm || norm === 'core' || this.isLockedModule(norm)) return true;
    if (!this.bootEnabledModules.has(norm)) return false;
    const runtime = this.runtimeModuleOverrides.get(norm);
    return runtime ? runtime.enabled : true;
  }

  /** Kiểm tra hạ tầng có được bật lúc boot (ENV) hay không. */
  public isInfraBootEnabled(key: InfraCapabilityKey): boolean {
    if (!this.infraBootFlags[key]) return false;
    const deps = INFRA_CAPABILITY_DEPENDENCIES[key];
    return deps.every((dep) => this.isInfraBootEnabled(dep));
  }

  /** Lấy trạng thái chi tiết của 1 thành phần hạ tầng. */
  public getInfraState(key: InfraCapabilityKey): InfraCapabilityStateView {
    const bootEnabled = this.isInfraBootEnabled(key);
    const runtime = this.infraRuntimeOverrides.get(key);
    const runtimeEnabled = runtime ? runtime.enabled : true;
    const deps = INFRA_CAPABILITY_DEPENDENCIES[key];
    const depsEffective = deps.every((dep) => this.isInfraEnabled(dep));
    const effectiveEnabled = bootEnabled && runtimeEnabled && depsEffective;
    return {
      key,
      bootEnabled,
      runtimeEnabled,
      effectiveEnabled,
      requiresRestart: INFRA_REQUIRES_RESTART[key],
      disabledReason: runtime?.reason ?? null,
    };
  }

  /** Kiểm tra thành phần hạ tầng có đang hoạt động (hiệu lực) hay không. */
  public isInfraEnabled(key: InfraCapabilityKey): boolean {
    if (!this.isInfraBootEnabled(key)) return false;
    const runtime = this.infraRuntimeOverrides.get(key);
    if (runtime && !runtime.enabled) return false;
    const deps = INFRA_CAPABILITY_DEPENDENCIES[key];
    return deps.every((dep) => this.isInfraEnabled(dep));
  }

  /** Danh sách tất cả module hiện đang có hiệu lực (`bootEnabled && runtimeEnabled`). */
  public getEffectiveEnabledModules(): string[] {
    const active = new Set<string>();
    for (const locked of LOCKED_CORE_MODULES) {
      active.add(locked);
    }
    for (const mod of this.bootEnabledModules) {
      if (this.isModuleEnabled(mod)) {
        active.add(mod);
      }
    }
    return Array.from(active).sort();
  }

  /** Bản đồ boolean các khả năng hạ tầng đang bật hiệu lực. */
  public getCapabilities(): Record<InfraCapabilityKey, boolean> {
    return {
      redis: this.isInfraEnabled('redis'),
      queue: this.isInfraEnabled('queue'),
      metrics: this.isInfraEnabled('metrics'),
      tracing: this.isInfraEnabled('tracing'),
      cache: this.isInfraEnabled('cache'),
      storage: this.isInfraEnabled('storage'),
      'runtime-agent': this.isInfraEnabled('runtime-agent'),
      'log-stream': this.isInfraEnabled('log-stream'),
    };
  }

  /** Ảnh chụp rút gọn cho Frontend / System Console. */
  public getSnapshot(): ModuleStateSnapshot {
    return {
      enabledModules: this.getEffectiveEnabledModules(),
      capabilities: this.getCapabilities(),
    };
  }

  /** Đăng ký lắng nghe mỗi khi trạng thái module hoặc hạ tầng thay đổi. */
  public onChange(listener: ModuleStateChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: ModuleStateChangeEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Bỏ qua lỗi listener đơn lẻ để không làm gián đoạn cập nhật registry
      }
    }
  }
}

export const defaultModuleStateRegistry = new ModuleStateRegistryService();
