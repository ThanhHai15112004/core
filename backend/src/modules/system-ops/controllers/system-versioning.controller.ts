import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Public } from '@packages/http/index.js';
import { BadRequestAppException, type ProjectUpgradePriority } from '@packages/kernel/index.js';
import { SYSTEM_VERSIONING_ROUTES as R } from '../routes/system-ops.routes.js';
import { ProjectFleetService } from '../services/project-fleet.service.js';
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

function parseOrThrowValidation<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new BadRequestAppException('VALIDATION_FAILED', parsed.error.issues);
  }
  return parsed.data;
}

@Controller(R.PREFIX)
export class SystemVersioningController {
  constructor(
    private readonly catalogService: VersionCatalogService,
    private readonly upgradeService: UpgradeOrchestratorService,
    private readonly fleetService: ProjectFleetService,
  ) {}

  /** Bảng tương thích giữa phiên bản Core và các Module đang cài đặt */
  @Public()
  @Get(R.MATRIX)
  public getCompatibilityMatrix() {
    return this.catalogService.getCompatibilityMatrix();
  }

  /** Kiểm tra danh sách Core và Module có phiên bản mới khả dụng */
  @Public()
  @Get(R.UPDATES)
  public checkUpdates() {
    return this.upgradeService.checkUpdates();
  }

  /** Xem trước kế hoạch nâng cấp (tương thích, config, migration, breaking change, rollback guide) */
  @Public()
  @Post(R.PREVIEW)
  @HttpCode(HttpStatus.OK)
  public previewUpgrade(@Body() body?: unknown) {
    const payload = parseOrThrowValidation(previewSchema, body ?? {});
    return this.upgradeService.previewUpgrade(payload);
  }

  /** Thực thi nâng cấp Core hoặc Module (yêu cầu xác nhận `confirm: "UPGRADE"`) */
  @Public()
  @Post(R.UPGRADE)
  @HttpCode(HttpStatus.OK)
  public applyUpgrade(@Body() body?: unknown) {
    const payload = parseOrThrowValidation(applyUpgradeSchema, body ?? {});
    return this.upgradeService.applyUpgrade(payload);
  }

  /** Danh sách API / tính năng sắp bị loại bỏ (Deprecation) kèm thời gian chuyển đổi */
  @Public()
  @Get(R.DEPRECATIONS)
  public getDeprecations() {
    return this.catalogService.listDeprecations();
  }

  /** Sinh hướng dẫn rollback hoặc khôi phục cho một cặp phiên bản */
  @Public()
  @Get(R.ROLLBACK_GUIDE)
  public getRollbackGuide(@Query() q: Record<string, string>) {
    const params = parseOrThrowValidation(rollbackGuideQuerySchema, q);
    return this.upgradeService.generateRollbackGuide(params);
  }

  /** Lịch sử các đợt nâng cấp Core/Module */
  @Public()
  @Get(R.HISTORY)
  public getHistory(@Query('limit') limitRaw?: string) {
    const limit = Math.min(100, Math.max(1, Number(limitRaw) || 25));
    return this.upgradeService.listHistory(limit);
  }

  /** Danh sách các dự án đang sử dụng Core và mức độ ưu tiên nâng cấp */
  @Public()
  @Get(R.PROJECTS)
  public listProjects(@Query() q: Record<string, string>) {
    const params = parseOrThrowValidation(fleetQuerySchema, q);
    return this.fleetService.listProjects({
      ...(params.priority ? { priority: params.priority as ProjectUpgradePriority } : {}),
      ...(params.environment ? { environment: params.environment } : {}),
    });
  }

  /** Ghi nhận hoặc cập nhật báo cáo phiên bản từ một dự án */
  @Public()
  @Post(R.PROJECTS_REPORT)
  @HttpCode(HttpStatus.OK)
  public reportProject(@Body() body?: unknown) {
    const payload = parseOrThrowValidation(reportProjectSchema, body ?? {});
    return this.fleetService.reportProject(payload);
  }
}
