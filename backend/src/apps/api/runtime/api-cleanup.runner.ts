import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { defaultModuleStateRegistry } from '@packages/kernel/index.js';
import {
  EXPORTS_PUBLIC_SERVICE,
  type IExportsPublicService,
} from '@modules/exports/contracts/index.js';
import { FILES_PUBLIC_SERVICE, type IFilesPublicService } from '@modules/files/contracts/index.js';
import {
  NOTIFICATION_DELIVERY_PUBLIC_SERVICE,
  type INotificationDeliveryPublicService,
} from '@modules/notification-delivery/contracts/index.js';

/** Bằng nhịp bảo trì mặc định của worker. */
const CLEANUP_EVERY_MS = 5 * 60_000;

/**
 * Dọn dẹp định kỳ ngay trong API, dành cho dự án không dùng hàng đợi nên không có worker làm thay.
 * Các lịch định kỳ khác (sao lưu, nhắc lịch, báo cáo...) vẫn cần worker và scheduler.
 */
@Injectable()
export class ApiCleanupRunner implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ApiCleanupRunner.name);
  private timer: NodeJS.Timeout | null = null;
  private isCleaning = false;

  constructor(
    private readonly config: CoreConfigService,
    @Optional() @Inject(FILES_PUBLIC_SERVICE) private readonly files?: IFilesPublicService,
    @Optional() @Inject(EXPORTS_PUBLIC_SERVICE) private readonly exports?: IExportsPublicService,
    @Optional()
    @Inject(NOTIFICATION_DELIVERY_PUBLIC_SERVICE)
    private readonly notifications?: INotificationDeliveryPublicService,
  ) {}

  /** Hẹn giờ dọn dẹp khi API khởi động xong; có hàng đợi thì để worker làm */
  public onApplicationBootstrap(): void {
    if (this.config.messaging.enabled || !this.config.database.enabled) return;
    this.timer = setInterval(() => void this.cleanUp(), CLEANUP_EVERY_MS);
    this.timer.unref();
    this.logger.log('Không có hàng đợi: API tự dọn dẹp mỗi 5 phút');
  }

  /** Hủy hẹn giờ khi tắt ứng dụng */
  public onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Làm lần lượt từng việc dọn dẹp; lượt trước chưa xong thì bỏ qua lượt này */
  public async cleanUp(): Promise<void> {
    if (this.isCleaning) return;
    this.isCleaning = true;

    await this.runIfModuleOn('files', 'xóa hẳn file đã hết hạn trong thùng rác', () =>
      this.files?.purgeExpiredTrash(undefined, { skipQueuePublish: true }),
    );
    // Chỉ dọn khi admin đặt số ngày giữ file không dùng lớn hơn 0
    await this.runIfModuleOn('files', 'bỏ file không nơi nào dùng vào thùng rác', () =>
      this.files?.cleanupUnusedFiles(),
    );
    await this.runIfModuleOn('exports', 'xóa file xuất đã hết hạn', () =>
      this.exports?.purgeExpiredExports(),
    );
    await this.runIfModuleOn('notification-delivery', 'gửi lại thông báo lỗi đã đến hạn', () =>
      this.notifications?.retryDueDeliveries(),
    );

    this.isCleaning = false;
  }

  /** Chạy một việc nếu module của nó đang bật; việc này lỗi thì ghi log rồi làm việc tiếp theo */
  private async runIfModuleOn(
    moduleName: string,
    jobName: string,
    run: () => Promise<unknown> | undefined,
  ): Promise<void> {
    if (!defaultModuleStateRegistry.isModuleEnabled(moduleName)) return;
    try {
      await run();
    } catch (error) {
      this.logger.warn(
        `Chưa làm được việc "${jobName}": ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
