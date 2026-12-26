import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { RequireRoles } from '@packages/http/index.js';
import { BadRequestAppException, type ProjectUpgradePriority } from '@packages/kernel/index.js';
import { SYSTEM_VERSIONING_ROUTES as R } from '../routes/system-ops.routes.js';
import { PilotFeedbackService } from '../services/pilot-feedback.service.js';
import { ProjectFleetService } from '../services/project-fleet.service.js';
import { ReleaseReadinessService } from '../services/release-readiness.service.js';
import { UpgradeOrchestratorService } from '../services/upgrade-orchestrator.service.js';
import { VersionCatalogService } from '../services/version-catalog.service.js';

const previewSchema = z.object({
  targetType: z.enum(['CORE', 'MODULE']).default('MODULE'),
  targetName: z.string().trim().min(1).max(80),
  toVersion: z.string().trim().min(1).max(40).optional(),
});

const applyUpgradeSchema = previewSchema.extend({
  confirm: z.literal('UPGRADE'),
  allowBreaking: z.boolean().optional(),
  executedBy: z.string().trim().min(1).max(120).optional(),
});

const rollbackGuideQuerySchema = z.object({
  targetType: z.enum(['CORE', 'MODULE']).default('MODULE'),
  targetName: z.string().trim().min(1).max(80),
  fromVersion: z.string().trim().min(1).max(40),
  toVersion: z.string().trim().min(1).max(40),
});

const fleetQuerySchema = z.object({
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  environment: z.string().trim().max(32).optional(),
});

const reportProjectSchema = z.object({
  projectCode: z.string().trim().min(1).max(80),
  projectName: z.string().trim().min(1).max(160),
  environment: z.string().trim().max(32).optional(),
  repositoryUrl: z.string().trim().max(300).nullable().optional(),
  ownerTeam: z.string().trim().max(120).nullable().optional(),
  coreVersion: z.string().trim().min(1).max(40),
  moduleVersions: z.record(z.string(), z.string()).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const pilotFeedbackQuerySchema = z.object({
  projectCode: z.string().trim().max(80).optional(),
  moduleName: z.string().trim().max(80).optional(),
  severity: z.enum(['blocker', 'major', 'minor', 'enhancement']).optional(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'WONT_FIX']).optional(),
});

const submitPilotFeedbackSchema = z.object({
  projectCode: z.string().trim().min(1).max(80),
  moduleName: z.string().trim().max(80).nullable().optional(),
  severity: z.enum(['blocker', 'major', 'minor', 'enhancement']).default('minor'),
  category: z
    .enum(['bug', 'rbac', 'integration', 'performance', 'ux', 'ops', 'docs'])
    .default('ux'),
  reporter: z.string().trim().min(1).max(120),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(4000).nullable().optional(),
});

const updatePilotFeedbackSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'WONT_FIX']),
  resolutionNote: z.string().trim().max(2000).nullable().optional(),
  resolvedBy: z.string().trim().max(120).nullable().optional(),
});

/** Kiểm tra dữ liệu gửi lên có đúng khuôn mẫu không; sai thì báo lỗi 400 kèm chi tiết từng trường */
function parseOrThrowValidation<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new BadRequestAppException('VALIDATION_FAILED', parsed.error.issues);
  }
  return parsed.data;
}

@RequireRoles('super_admin', 'SUPER_ADMIN')
@Controller(R.PREFIX)
export class SystemVersioningController {
  constructor(
    private readonly catalogService: VersionCatalogService,
    private readonly upgradeService: UpgradeOrchestratorService,
    private readonly fleetService: ProjectFleetService,
    private readonly pilotFeedbackService: PilotFeedbackService,
    private readonly releaseReadinessService: ReleaseReadinessService,
  ) {}

  /** Bảng tương thích giữa phiên bản Core và các Module đang cài đặt */
  @Get(R.MATRIX)
  public getCompatibilityMatrix() {
    return this.catalogService.getCompatibilityMatrix();
  }

  /** Kiểm tra danh sách Core và Module có phiên bản mới khả dụng */
  @Get(R.UPDATES)
  public checkUpdates() {
    return this.upgradeService.checkUpdates();
  }

  /** Xem trước kế hoạch nâng cấp (tương thích, config, migration, breaking change, rollback guide) */
  @Post(R.PREVIEW)
  @HttpCode(HttpStatus.OK)
  public previewUpgrade(@Body() body?: unknown) {
    const payload = parseOrThrowValidation(previewSchema, body ?? {});
    return this.upgradeService.previewUpgrade(payload);
  }

  /** Thực thi nâng cấp Core hoặc Module (yêu cầu xác nhận `confirm: "UPGRADE"`) */
  @Post(R.UPGRADE)
  @HttpCode(HttpStatus.OK)
  public async applyUpgrade(@Body() body?: unknown) {
    const payload = parseOrThrowValidation(applyUpgradeSchema, body ?? {});
    try {
      return await this.upgradeService.applyUpgrade(payload);
    } finally {
      this.catalogService.clearCache();
      this.releaseReadinessService.clearCache();
    }
  }

  /** Danh sách API / tính năng sắp bị loại bỏ (Deprecation) kèm thời gian chuyển đổi */
  @Get(R.DEPRECATIONS)
  public getDeprecations() {
    return this.catalogService.listDeprecations();
  }

  /** Sinh hướng dẫn rollback hoặc khôi phục cho một cặp phiên bản */
  @Get(R.ROLLBACK_GUIDE)
  public getRollbackGuide(@Query() q: Record<string, string>) {
    const params = parseOrThrowValidation(rollbackGuideQuerySchema, q);
    return this.upgradeService.generateRollbackGuide(params);
  }

  /** Lịch sử các đợt nâng cấp Core/Module */
  @Get(R.HISTORY)
  public getHistory(@Query('limit') limitRaw?: string) {
    const limit = Math.min(100, Math.max(1, Number(limitRaw) || 25));
    return this.upgradeService.listHistory(limit);
  }

  /** Danh sách các dự án đang sử dụng Core và mức độ ưu tiên nâng cấp */
  @Get(R.PROJECTS)
  public listProjects(@Query() q: Record<string, string>) {
    const params = parseOrThrowValidation(fleetQuerySchema, q);
    return this.fleetService.listProjects({
      ...(params.priority ? { priority: params.priority as ProjectUpgradePriority } : {}),
      ...(params.environment ? { environment: params.environment } : {}),
    });
  }

  /** Ghi nhận hoặc cập nhật báo cáo phiên bản từ một dự án */
  @Post(R.PROJECTS_REPORT)
  @HttpCode(HttpStatus.OK)
  public async reportProject(@Body() body?: unknown) {
    const payload = parseOrThrowValidation(reportProjectSchema, body ?? {});
    try {
      return await this.fleetService.reportProject(payload);
    } finally {
      this.releaseReadinessService.clearCache();
    }
  }

  /** Đánh giá cổng sẵn sàng phát hành Core V1 Stable và phạm vi module Stable/Optional/Excluded */
  @Get(R.RELEASE_READINESS)
  public getReleaseReadiness() {
    return this.releaseReadinessService.evaluateCoreV1Readiness();
  }

  /** Liệt kê danh sách phản hồi từ dự án Pilot */
  @Get(R.PILOT_FEEDBACK)
  public listPilotFeedback(@Query() q: Record<string, string>) {
    const params = parseOrThrowValidation(pilotFeedbackQuerySchema, q);
    return this.pilotFeedbackService.listFeedbacks(params);
  }

  /** Ghi nhận phản hồi mới từ người dùng dự án Pilot */
  @Post(R.PILOT_FEEDBACK)
  @HttpCode(HttpStatus.CREATED)
  public async submitPilotFeedback(@Body() body?: unknown) {
    const payload = parseOrThrowValidation(submitPilotFeedbackSchema, body ?? {});
    try {
      return await this.pilotFeedbackService.submitFeedback(payload);
    } finally {
      this.releaseReadinessService.clearCache();
    }
  }

  /** Cập nhật trạng thái xử lý một phản hồi Pilot */
  @Patch(R.PILOT_FEEDBACK_BY_ID)
  public async updatePilotFeedback(@Param('id') id: string, @Body() body?: unknown) {
    const payload = parseOrThrowValidation(updatePilotFeedbackSchema, body ?? {});
    try {
      return await this.pilotFeedbackService.updateStatus(id, payload);
    } finally {
      this.releaseReadinessService.clearCache();
    }
  }
}
