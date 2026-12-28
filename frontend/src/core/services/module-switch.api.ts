import { fetchApi } from './api';

const MODULES_PATH = '/settings/modules';

/** Khóa cache: `all` để tải lại mọi thứ sau khi bật/tắt. */
export const MODULE_SWITCH_KEYS = {
  all: ['module-switch'] as const,
  list: ['module-switch', 'list'] as const,
  active: ['module-switch', 'active'] as const,
};

export type ModuleGroupKey = 'monitoring' | 'workflow' | 'data-exchange' | 'integrations' | 'compliance';

export type InfraKey =
  | 'redis'
  | 'queue'
  | 'metrics'
  | 'tracing'
  | 'cache'
  | 'storage'
  | 'runtime-agent'
  | 'log-stream';

export interface ModuleSwitch {
  readonly name: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly effectiveEnabled: boolean;
  /** Module nền tảng (đăng nhập, người dùng, cấu hình…): không tắt được. */
  readonly isLocked: boolean;
  readonly notInstalled: boolean;
  readonly disabledReason: string | null;
  /** Các module đang cần module này. */
  readonly dependents: readonly string[];
  readonly missingInfra: readonly InfraKey[];
}

export interface InfraSwitch {
  readonly key: InfraKey;
  /** Có được bật ở cấu hình triển khai không; không thì không bật từ giao diện được. */
  readonly bootEnabled: boolean;
  readonly runtimeEnabled: boolean;
  readonly effectiveEnabled: boolean;
  readonly requiresRestart: boolean;
  readonly disabledReason: string | null;
  /** Tên module, hoặc `infra:<tên>` nếu là hạ tầng khác. */
  readonly dependents: readonly string[];
}

export interface ModuleGroup {
  readonly key: ModuleGroupKey;
  readonly modules: readonly string[];
  readonly enabledCount: number;
  readonly isEnabled: boolean;
}

export interface ModuleSwitchList {
  readonly capabilities: readonly InfraSwitch[];
  readonly modules: readonly ModuleSwitch[];
  readonly groups: readonly ModuleGroup[];
}

export interface ActiveModules {
  readonly enabledModules: readonly string[];
}

export interface ToggleRequest {
  readonly enabled: boolean;
  readonly reason?: string;
  /** Đồng ý tắt theo các module đang cần nó. */
  readonly cascade?: boolean;
  /** Đồng ý bật thêm các module mà nó cần. */
  readonly withDependencies?: boolean;
}

/** Kết quả bật/tắt; mỗi loại (module, nhóm, hạ tầng) chỉ có một phần các trường này. */
export interface ToggleResult {
  readonly affectedModules?: readonly string[];
  readonly lockedDependents?: readonly string[];
  readonly skippedModules?: readonly string[];
  readonly requiresRestart?: boolean;
}

/** Gửi một yêu cầu bật/tắt tới đường dẫn con của `/settings/modules`. */
function sendToggle(path: string, body: ToggleRequest): Promise<ToggleResult> {
  return fetchApi<ToggleResult>(`${MODULES_PATH}/${path}/toggle`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

/** API bật/tắt module, nhóm module và hạ tầng. */
export const moduleSwitchApi = {
  /** `request` là hàm gọi API của từng trang, vì trang giám sát dùng phiên đăng nhập riêng. */
  getActive: (request: (path: string) => Promise<ActiveModules> = fetchApi) =>
    request(`${MODULES_PATH}/active`),
  getList: () => fetchApi<ModuleSwitchList>(MODULES_PATH),
  toggleModule: (name: string, body: ToggleRequest) => sendToggle(encodeURIComponent(name), body),
  toggleGroup: (key: ModuleGroupKey, body: ToggleRequest) => sendToggle(`groups/${key}`, body),
  toggleInfra: (key: InfraKey, body: ToggleRequest) => sendToggle(`infra/${key}`, body),
};
