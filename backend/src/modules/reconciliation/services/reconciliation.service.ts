import { Injectable } from '@nestjs/common';
import type { DataRepairPreviewOutcome, PaginatedResult } from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type {
  IReconciliationPublicService,
  ReconciliationCatalogView,
  ScheduledReconciliationTickResult,
} from '../contracts/index.js';
import type {
  AssignDiscrepancyRequest,
  DiscrepancyReportQuery,
  ListDataRepairsQuery,
  ListDiscrepanciesQuery,
  ListReconciliationJobsQuery,
  ListReconciliationRunsQuery,
  UpdateDiscrepancyStatusRequest,
} from '../requests/reconciliation.requests.js';
import type {
  CreateCompensationInput,
  CreateReconciliationJobInput,
  DataRepairRequestView,
  DecideDataRepairInput,
  PreviewDataRepairInput,
  ProposeDataRepairInput,
  QueuedReconciliationRunJobPayload,
  ReconciliationDiscrepancyReportView,
  ReconciliationDiscrepancyView,
  ReconciliationJobView,
  ReconciliationRunView,
  TriggerReconciliationRunInput,
  UpdateReconciliationJobInput,
} from '../types/reconciliation.types.js';
import { DataRepairService } from './data-repair.service.js';
import { ReconciliationDiscrepanciesService } from './reconciliation-discrepancies.service.js';
import { ReconciliationJobsService } from './reconciliation-jobs.service.js';
import { ReconciliationRunnerService } from './reconciliation-runner.service.js';

@Injectable()
export class ReconciliationService implements IReconciliationPublicService {
  constructor(
    private readonly jobsService: ReconciliationJobsService,
    private readonly runnerService: ReconciliationRunnerService,
    private readonly discrepanciesService: ReconciliationDiscrepanciesService,
    private readonly dataRepairService: DataRepairService,
  ) {}

  /** Lấy danh mục nguồn đối soát và cách sửa lệch để hiển thị cho người dùng chọn */
  public getCatalog(): ReconciliationCatalogView {
    return this.jobsService.getCatalog();
  }

  /** Lấy danh sách phân trang các job đối soát theo bộ lọc */
  public listJobs(
    query: ListReconciliationJobsQuery,
  ): Promise<PaginatedResult<ReconciliationJobView>> {
    return this.jobsService.listJobs(query);
  }

  /** Lấy chi tiết một job đối soát theo id */
  public getJobById(id: number): Promise<ReconciliationJobView> {
    return this.jobsService.getJobById(id);
  }

  /** Tạo job đối soát mới từ dữ liệu người dùng nhập */
  public createJob(
    input: CreateReconciliationJobInput,
    actor?: UserIdentity,
  ): Promise<ReconciliationJobView> {
    return this.jobsService.createJob(input, actor);
  }

  /** Sửa cấu hình một job đối soát: tên, lịch chạy, quy tắc so khớp, bật/tắt */
  public updateJob(
    id: number,
    input: UpdateReconciliationJobInput,
    actor?: UserIdentity,
  ): Promise<ReconciliationJobView> {
    return this.jobsService.updateJob(id, input, actor);
  }

  /** Chạy đối soát ngay theo yêu cầu của người dùng, chạy luôn hoặc đưa vào hàng đợi chạy sau */
  public triggerManualRun(
    jobId: number,
    input: TriggerReconciliationRunInput,
    actor?: UserIdentity,
  ): Promise<ReconciliationRunView> {
    return this.runnerService.triggerManualRun(jobId, input, actor);
  }

  /** Chạy phiên đối soát đã nằm trong hàng đợi, do worker gọi */
  public processQueuedRun(
    payload: QueuedReconciliationRunJobPayload,
  ): Promise<ReconciliationRunView> {
    return this.runnerService.processQueuedRun(payload);
  }

  /** Chạy các job đối soát đã đến giờ theo lịch và trả về số phiên đã chạy */
  public triggerDueScheduledJobs(now?: Date): Promise<ScheduledReconciliationTickResult> {
    return this.runnerService.triggerDueScheduledJobs(now);
  }

  /** Lấy danh sách phân trang các phiên chạy đối soát theo bộ lọc */
  public listRuns(
    query: ListReconciliationRunsQuery,
  ): Promise<PaginatedResult<ReconciliationRunView>> {
    return this.runnerService.listRuns(query);
  }

  /** Lấy chi tiết kết quả một phiên chạy đối soát theo id */
  public getRunById(id: number): Promise<ReconciliationRunView> {
    return this.runnerService.getRunById(id);
  }

  /** Lấy danh sách phân trang các chênh lệch đối soát theo bộ lọc */
  public listDiscrepancies(
    query: ListDiscrepanciesQuery,
  ): Promise<PaginatedResult<ReconciliationDiscrepancyView>> {
    return this.discrepanciesService.listDiscrepancies(query);
  }

  /** Lấy chi tiết một chênh lệch đối soát theo id */
  public getDiscrepancyById(id: number): Promise<ReconciliationDiscrepancyView> {
    return this.discrepanciesService.getDiscrepancyById(id);
  }

  /** Lập báo cáo tổng hợp chênh lệch theo loại, mức nghiêm trọng, trạng thái và người phụ trách */
  public getDiscrepancyReport(
    query: DiscrepancyReportQuery,
  ): Promise<ReconciliationDiscrepancyReportView> {
    return this.discrepanciesService.getDiscrepancyReport(query);
  }

  /** Xuất danh sách chênh lệch đối soát ra file CSV, tối đa 5000 dòng, có lưu nhật ký kiểm toán */
  public exportDiscrepanciesCsv(
    query: Partial<ListDiscrepanciesQuery>,
    actor?: UserIdentity,
  ): Promise<{ readonly fileName: string; readonly buffer: Buffer; readonly totalRows: number }> {
    return this.discrepanciesService.exportDiscrepanciesCsv(query, actor);
  }

  /** Giao một chênh lệch cho người phụ trách và gửi thông báo cho họ; đã xử lý xong thì báo lỗi */
  public assignDiscrepancy(
    id: number,
    input: AssignDiscrepancyRequest,
    actor?: UserIdentity,
  ): Promise<ReconciliationDiscrepancyView> {
    return this.discrepanciesService.assignDiscrepancy(id, input, actor);
  }

  /** Đổi tay trạng thái một chênh lệch (đã xử lý, bỏ qua, mở lại) kèm ghi chú */
  public updateDiscrepancyStatus(
    id: number,
    input: UpdateDiscrepancyStatusRequest,
    actor?: UserIdentity,
  ): Promise<ReconciliationDiscrepancyView> {
    return this.discrepanciesService.updateDiscrepancyStatus(id, input, actor);
  }

  /** Xem trước tác động của việc sửa dữ liệu lệch, không ghi thay đổi nào */
  public previewRepair(
    input: PreviewDataRepairInput,
    actor?: UserIdentity,
  ): Promise<DataRepairPreviewOutcome> {
    return this.dataRepairService.previewRepair(input, actor);
  }

  /** Tạo yêu cầu sửa dữ liệu lệch kèm bản xem trước; sửa đổi nhạy cảm thì chuyển sang chờ duyệt */
  public proposeRepair(
    input: ProposeDataRepairInput,
    actor?: UserIdentity,
  ): Promise<DataRepairRequestView> {
    return this.dataRepairService.proposeRepair(input, actor);
  }

  /** Lấy danh sách phân trang các yêu cầu sửa dữ liệu theo bộ lọc */
  public listRepairs(query: ListDataRepairsQuery): Promise<PaginatedResult<DataRepairRequestView>> {
    return this.dataRepairService.listRepairs(query);
  }

  /** Lấy chi tiết một yêu cầu sửa dữ liệu kèm lịch sử thực thi */
  public getRepairById(id: number): Promise<DataRepairRequestView> {
    return this.dataRepairService.getRepairById(id);
  }

  /** Duyệt yêu cầu sửa dữ liệu nhạy cảm; người gửi không được tự duyệt */
  public approveRepair(
    id: number,
    input: DecideDataRepairInput,
    actor?: UserIdentity,
  ): Promise<DataRepairRequestView> {
    return this.dataRepairService.approveRepair(id, input, actor);
  }

  /** Từ chối yêu cầu sửa dữ liệu nhạy cảm; người gửi không được tự xử lý */
  public rejectRepair(
    id: number,
    input: DecideDataRepairInput,
    actor?: UserIdentity,
  ): Promise<DataRepairRequestView> {
    return this.dataRepairService.rejectRepair(id, input, actor);
  }

  /** Thực hiện yêu cầu sửa dữ liệu và lưu dữ liệu trước/sau; yêu cầu nhạy cảm phải được duyệt trước */
  public applyRepair(id: number, actor?: UserIdentity): Promise<DataRepairRequestView> {
    return this.dataRepairService.applyRepair(id, actor);
  }

  /** Tạo yêu cầu bù cho lệnh sửa đã chạy hoặc không thể hoàn tác; giữ nguyên lịch sử gốc và luôn phải duyệt */
  public proposeCompensation(
    parentRepairId: number,
    input: CreateCompensationInput,
    actor?: UserIdentity,
  ): Promise<DataRepairRequestView> {
    return this.dataRepairService.proposeCompensation(parentRepairId, input, actor);
  }
}
