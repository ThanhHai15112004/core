import { Controller, Get, HttpCode, HttpStatus, Patch, Put } from '@nestjs/common';
import {
  ApiDoc,
  RequirePermissions,
  ValidatedBody,
  ValidatedParams,
} from '@packages/http/index.js';
import { HTTP_STATUS_CODE, type ModuleGroupKey } from '@packages/kernel/index.js';
import { CurrentUser, type UserIdentity } from '@packages/security/index.js';
import type {
  ActiveModulesSnapshot,
  ModuleStatesListResult,
  ToggleInfraCapabilityResult,
  ToggleModuleGroupResult,
  ToggleModuleStateResult,
} from '../contracts/index.js';
import {
  type BulkToggleModuleStatesRequest,
  type ToggleInfraCapabilityRequest,
  type ToggleModuleStateRequest,
  bulkToggleModuleStatesSchema,
  infraKeyParamSchema,
  moduleGroupParamSchema,
  moduleNameParamSchema,
  toggleInfraCapabilitySchema,
  toggleModuleStateSchema,
} from '../requests/module-states.requests.js';
import {
  activeModulesSnapshotResponseSchema,
  moduleStatesListResponseSchema,
  toggleInfraCapabilityResponseSchema,
  toggleModuleGroupResponseSchema,
  toggleModuleStateResponseSchema,
} from '../responses/module-states.response.js';
import { MODULE_STATES_ROUTES } from '../routes/settings.routes.js';
import { ModuleStatesService } from '../services/module-states.service.js';

@Controller(MODULE_STATES_ROUTES.ROOT)
export class ModuleStatesController {
  constructor(private readonly moduleStatesService: ModuleStatesService) {}

  /** Lấy danh sách toàn bộ module & thành phần hạ tầng kèm trạng thái bật/tắt */
  @Get()
  @RequirePermissions('settings.read')
  @ApiDoc({
    summary:
      'Danh sách module và khả năng hạ tầng (redis, queue, metrics, tracing, cache) kèm trạng thái bật/tắt',
    response: moduleStatesListResponseSchema,
  })
  public async listModuleStates(): Promise<ModuleStatesListResult> {
    return this.moduleStatesService.listModuleStates();
  }

  /** Ảnh chụp rút gọn các module & hạ tầng đang bật hiệu lực cho Frontend / Client bootstrap */
  @Get(MODULE_STATES_ROUTES.ACTIVE)
  @ApiDoc({
    summary: 'Danh sách module và hạ tầng đang hoạt động hiệu lực',
    response: activeModulesSnapshotResponseSchema,
  })
  public async getActiveModules(): Promise<ActiveModulesSnapshot> {
    return this.moduleStatesService.getActiveModulesSnapshot();
  }

  /** Bật hoặc tắt một module nghiệp vụ/core theo tên */
  @Patch(MODULE_STATES_ROUTES.TOGGLE)
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('settings.manage')
  @ApiDoc({
    summary: 'Bật/tắt một module hệ thống hoặc module dự án (lưu DB và áp dụng tức thời)',
    status: HTTP_STATUS_CODE.OK,
    response: toggleModuleStateResponseSchema,
  })
  public async toggleModule(
    @ValidatedParams(moduleNameParamSchema) params: { moduleName: string },
    @ValidatedBody(toggleModuleStateSchema) body: ToggleModuleStateRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ToggleModuleStateResult> {
    return this.moduleStatesService.toggleModule(params.moduleName, body, actor);
  }

  /** Cập nhật hàng loạt trạng thái bật/tắt nhiều module */
  @Put(MODULE_STATES_ROUTES.BULK)
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('settings.manage')
  @ApiDoc({
    summary: 'Bật/tắt hàng loạt nhiều module trong cấu hình hệ thống',
    status: HTTP_STATUS_CODE.OK,
    response: moduleStatesListResponseSchema,
  })
  public async bulkToggleModules(
    @ValidatedBody(bulkToggleModuleStatesSchema) body: BulkToggleModuleStatesRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ModuleStatesListResult> {
    return this.moduleStatesService.bulkToggleModules(body, actor);
  }

  /** Bật hoặc tắt cả một nhóm module bằng một thao tác, ví dụ nhóm giám sát */
  @Patch(MODULE_STATES_ROUTES.GROUP_TOGGLE)
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('settings.manage')
  @ApiDoc({
    summary:
      'Bật/tắt cả nhóm module (monitoring, workflow, data-exchange, integrations, compliance)',
    status: HTTP_STATUS_CODE.OK,
    response: toggleModuleGroupResponseSchema,
  })
  public async toggleModuleGroup(
    @ValidatedParams(moduleGroupParamSchema) params: { groupKey: ModuleGroupKey },
    @ValidatedBody(toggleModuleStateSchema) body: ToggleModuleStateRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ToggleModuleGroupResult> {
    return this.moduleStatesService.toggleModuleGroup(params.groupKey, body, actor);
  }

  /** Bật hoặc tắt một thành phần hạ tầng (redis, queue, metrics, tracing, cache) */
  @Patch(MODULE_STATES_ROUTES.INFRA_TOGGLE)
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('settings.manage')
  @ApiDoc({
    summary: 'Bật/tắt thành phần hạ tầng (redis, queue, metrics, tracing, cache) và lưu DB',
    status: HTTP_STATUS_CODE.OK,
    response: toggleInfraCapabilityResponseSchema,
  })
  public async toggleInfraCapability(
    @ValidatedParams(infraKeyParamSchema) params: { key: string },
    @ValidatedBody(toggleInfraCapabilitySchema) body: ToggleInfraCapabilityRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ToggleInfraCapabilityResult> {
    return this.moduleStatesService.toggleInfraCapability(params.key, body, actor);
  }
}
