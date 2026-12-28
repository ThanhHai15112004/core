import { ApiError } from '@core/services/api';
import type {
  InfraKey,
  ModuleGroupKey,
  ModuleSwitch,
  ModuleSwitchList,
} from '@core/services/module-switch.api';

const INFRA_PREFIX = 'infra:';

/** Công tắc người dùng vừa bấm. */
export type SwitchTarget =
  | { readonly kind: 'module'; readonly key: string }
  | { readonly kind: 'group'; readonly key: ModuleGroupKey }
  | { readonly kind: 'infra'; readonly key: InfraKey };

/** Nội dung cần hỏi lại trước khi bật/tắt. */
export interface SwitchQuestion {
  readonly target: SwitchTarget;
  readonly enabled: boolean;
  /** Phần nằm trong chính công tắc này: module của nhóm, hoặc phần đang dùng hạ tầng. */
  readonly ownItems: readonly string[];
  /** Module khác phải đổi theo, cần người dùng đồng ý. */
  readonly otherModules: readonly string[];
  /** Module bắt buộc vẫn chạy nhưng sẽ thiếu vài chức năng. */
  readonly lockedDependents: readonly string[];
}

type RequiredChanges = Pick<SwitchQuestion, 'otherModules' | 'lockedDependents'>;

/** Tìm mọi module đang bật bị ảnh hưởng nếu tắt các module này, kể cả ảnh hưởng gián tiếp. */
export function findTurnOffImpact(
  moduleNames: readonly string[],
  modules: readonly ModuleSwitch[],
): RequiredChanges {
  const moduleByName = new Map(modules.map((module) => [module.name, module]));
  const otherModules = new Set<string>();
  const lockedDependents = new Set<string>();

  const waiting = [...moduleNames];
  while (waiting.length > 0) {
    const current = moduleByName.get(waiting.shift()!);
    for (const name of current?.dependents ?? []) {
      const dependent = moduleByName.get(name);
      if (!dependent?.effectiveEnabled || moduleNames.includes(name) || otherModules.has(name)) continue;
      if (dependent.isLocked) {
        lockedDependents.add(name);
        continue;
      }
      otherModules.add(name);
      waiting.push(name);
    }
  }
  return { otherModules: [...otherModules].sort(), lockedDependents: [...lockedDependents].sort() };
}

/** Soạn câu hỏi trước khi tắt: những gì sẽ ngừng chạy. */
export function buildTurnOffQuestion(target: SwitchTarget, list: ModuleSwitchList): SwitchQuestion {
  if (target.kind === 'infra') {
    const infra = list.capabilities.find((item) => item.key === target.key);
    return {
      target,
      enabled: false,
      ownItems: (infra?.dependents ?? []).filter((name) => isRunning(name, list)),
      otherModules: [],
      lockedDependents: [],
    };
  }
  if (target.kind === 'group') {
    const group = list.groups.find((item) => item.key === target.key);
    const ownItems = (group?.modules ?? []).filter((name) => isRunning(name, list));
    return { target, enabled: false, ownItems, ...findTurnOffImpact(ownItems, list.modules) };
  }
  return { target, enabled: false, ownItems: [], ...findTurnOffImpact([target.key], list.modules) };
}

/** Module (hoặc hạ tầng ghi dạng `infra:<tên>`) có đang chạy không. */
function isRunning(name: string, list: ModuleSwitchList): boolean {
  if (name.startsWith(INFRA_PREFIX)) {
    const key = name.slice(INFRA_PREFIX.length);
    return list.capabilities.some((infra) => infra.key === key && infra.effectiveEnabled);
  }
  return list.modules.some((module) => module.name === name && module.effectiveEnabled);
}

/** Đọc lỗi 409: backend cần người dùng đồng ý đổi thêm module khác. Lỗi loại khác thì trả `null`. */
export function readRequiredChanges(error: unknown): RequiredChanges | null {
  if (!(error instanceof ApiError)) return null;
  const detail = (error.details[0] ?? {}) as {
    dependents?: string[];
    lockedDependents?: string[];
    dependencies?: string[];
  };
  if (error.code === 'MODULE_HAS_ACTIVE_DEPENDENTS') {
    return { otherModules: detail.dependents ?? [], lockedDependents: detail.lockedDependents ?? [] };
  }
  if (error.code === 'MODULE_MISSING_DEPENDENCIES') {
    return { otherModules: detail.dependencies ?? [], lockedDependents: [] };
  }
  return null;
}

/** Tạo hàm đổi mã module hoặc `infra:<tên>` thành tên dễ đọc. */
export function createNameLookup(
  modules: readonly ModuleSwitch[],
  t: (key: string) => string,
): (code: string) => string {
  const displayNames = new Map(modules.map((module) => [module.name, module.displayName]));
  return (code) =>
    code.startsWith(INFRA_PREFIX)
      ? t(`admin.settings.switches.infra.${code.slice(INFRA_PREFIX.length)}`)
      : (displayNames.get(code) ?? code);
}
