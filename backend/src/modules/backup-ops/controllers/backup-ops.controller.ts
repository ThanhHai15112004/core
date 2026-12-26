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
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { RequireRoles, extractRequestContext, parseOrThrow } from '@packages/http/index.js';
import { BACKUP_TRIGGER_SOURCE } from '../enum/backup-ops.enum.js';
import {
  CreateBackupPolicySchema,
  EnableStorageVersioningSchema,
  ExecuteOrRecordRestoreSchema,
  ListBackupRecordsQuerySchema,
  ListRestoreHistoriesQuerySchema,
  PositiveIdParamSchema,
  RunBackupSchema,
  UpdateBackupPolicySchema,
  VerifyBackupSchema,
} from '../requests/backup-ops.requests.js';
import { BACKUP_OPS_ROUTES as R } from '../routes/backup-ops.routes.js';
import { BackupOrchestratorService } from '../services/backup-orchestrator.service.js';
import { BackupRestoreDrillService } from '../services/backup-restore-drill.service.js';

/** Lấy ID và tên người đang thao tác từ request; không rõ ai thì ghi tên mặc định của hệ thống */
function resolveActor(req: FastifyRequest): { userId: number | null; name: string } {
  const reqWithUser = req as FastifyRequest & {
    user?: { id?: number; email?: string; username?: string };
  };
  const ctx = extractRequestContext(req);
  const userId =
    typeof reqWithUser.user?.id === 'number' && reqWithUser.user.id > 0
      ? reqWithUser.user.id
      : null;
  const name =
    reqWithUser.user?.email || reqWithUser.user?.username || ctx.actor || 'system-console-operator';
  return { userId, name };
}

/** API Backup & Restore Operations (Mục 13.6) cho System Console (`/ops/backups/*`). */
@RequireRoles('super_admin', 'SUPER_ADMIN')
@Controller(R.PREFIX)
export class BackupOpsController {
  constructor(
    private readonly orchestrator: BackupOrchestratorService,
    private readonly restoreDrill: BackupRestoreDrillService,
  ) {}

  /** Trả về tình hình sao lưu chung: sức khỏe, số bản lưu, bản mới nhất và các chính sách */
  @Get(R.OVERVIEW)
  public overview() {
    return this.orchestrator.getOverview();
  }

  /** Liệt kê tất cả chính sách sao lưu */
  @Get(R.POLICIES)
  public listPolicies() {
    return this.orchestrator.listPolicies();
  }

  /** Tạo chính sách sao lưu mới; trùng mã thì báo lỗi */
  @Post(R.POLICIES)
  public createPolicy(@Body() body: unknown) {
    const input = parseOrThrow(CreateBackupPolicySchema, body ?? {}, 'body');
    return this.orchestrator.createPolicy(input);
  }

  /** Cập nhật một chính sách sao lưu; chỉ đổi những trường được gửi lên */
  @Patch(R.POLICY_BY_ID)
  public updatePolicy(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(UpdateBackupPolicySchema, body ?? {}, 'body');
    return this.orchestrator.updatePolicy(id, input);
  }

  /** Liệt kê các bản sao lưu, có lọc và phân trang */
  @Get(R.RECORDS)
  public listRecords(@Query() raw: Record<string, unknown>) {
    const filter = parseOrThrow(ListBackupRecordsQuerySchema, raw, 'query');
    return this.orchestrator.listRecords(filter);
  }

  /** Xem chi tiết một bản sao lưu; không có thì báo lỗi */
  @Get(R.RECORD_BY_ID)
  public getRecord(@Param('id') rawId: string) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    return this.orchestrator.getRecordById(id);
  }

  /** Chạy sao lưu ngay theo yêu cầu của người quản trị và ghi lại ai đã bấm */
  @Post(R.RUN)
  @HttpCode(HttpStatus.OK)
  public runBackup(@Body() body: unknown, @Req() req: FastifyRequest) {
    const input = parseOrThrow(RunBackupSchema, body ?? {}, 'body');
    const actor = resolveActor(req);
    return this.orchestrator.runBackup({
      ...input,
      triggerSource: BACKUP_TRIGGER_SOURCE.MANUAL,
      actorUserId: actor.userId,
      actorName: actor.name,
    });
  }

  /** Xóa các bản sao lưu hết hạn hoặc vượt số lượng giữ lại, luôn chừa bản thành công mới nhất */
  @Post(R.PRUNE)
  @HttpCode(HttpStatus.OK)
  public pruneExpired() {
    return this.orchestrator.pruneExpiredBackups();
  }

  /** Kiểm tra bản sao lưu dùng được không: database thì khôi phục thử hoặc soát nội dung, kho file thì so mã kiểm tra */
  @Post(R.RECORD_VERIFY)
  @HttpCode(HttpStatus.OK)
  public verifyRecord(
    @Param('id') rawId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(VerifyBackupSchema, body ?? {}, 'body');
    const actor = resolveActor(req);
    return this.orchestrator.verifyBackupRecord(id, {
      actorUserId: actor.userId,
      actorName: actor.name,
      reason: input.reason,
    });
  }

  /** Xem kho lưu trữ file có hỗ trợ và đang bật giữ nhiều phiên bản hay không */
  @Get(R.STORAGE_VERSIONING)
  public storageVersioning() {
    return this.orchestrator.getStorageVersioningStatus();
  }

  /** Bật giữ nhiều phiên bản file cho kho lưu trữ và ghi lại người bật */
  @Post(R.STORAGE_VERSIONING_ENABLE)
  @HttpCode(HttpStatus.OK)
  public enableStorageVersioning(@Body() body: unknown, @Req() req: FastifyRequest) {
    parseOrThrow(EnableStorageVersioningSchema, body ?? {}, 'body');
    const actor = resolveActor(req);
    return this.orchestrator.enableStorageVersioning(actor);
  }

  /** Liệt kê lịch sử khôi phục dữ liệu, có lọc và phân trang */
  @Get(R.RESTORES)
  public listRestores(@Query() raw: Record<string, unknown>) {
    const filter = parseOrThrow(ListRestoreHistoriesQuerySchema, raw, 'query');
    return this.restoreDrill.listRestoreHistories(filter);
  }

  /** Khôi phục dữ liệu thật từ bản sao lưu, hoặc chỉ ghi lại lần khôi phục đã làm bằng tay */
  @Post(R.RESTORES)
  @HttpCode(HttpStatus.CREATED)
  public executeOrRecordRestore(@Body() body: unknown, @Req() req: FastifyRequest) {
    const input = parseOrThrow(ExecuteOrRecordRestoreSchema, body ?? {}, 'body');
    const actor = resolveActor(req);
    return this.orchestrator.executeOrRecordRestore({
      ...input,
      actorUserId: actor.userId,
      actorName: input.actorName ?? actor.name,
    });
  }

  /** Trả về tài liệu hướng dẫn các bước sao lưu và khôi phục */
  @Get(R.RUNBOOK)
  public runbook() {
    return this.orchestrator.getRunbook();
  }
}
