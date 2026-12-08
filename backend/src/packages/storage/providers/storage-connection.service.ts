import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import {
  Inject,
  Injectable,
  Optional,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { CoreConfigService, type StorageDriverName } from '@packages/config/index.js';
import {
  PROVIDER_TYPE,
  ProviderRegistryService,
  defaultModuleStateRegistry,
  defaultProviderRegistry,
} from '@packages/kernel/index.js';
import { RedisService } from '@packages/redis/index.js';
import { RUNTIME_IDENTITY, type RuntimeIdentity } from '@packages/runtime/index.js';
import type {
  StorageConnectionState,
  StorageConnectionStatus,
} from '../contracts/storage-events.types.js';
import { LocalStorageDriver } from '../drivers/local-storage.driver.js';
import { sanitizeStorageMessage, storageErrorCode } from '../utils/storage-errors.js';
import { BaseStorageProvider } from './storage.provider.js';

const CHECK_MS = 30_000;
/** Số lần kiểm tra lỗi liên tiếp trước khi coi là "không khả dụng". */
const UNAVAILABLE_AFTER = 3;
const BOOT_CHECK_MS = 3000;

/**
 * Trạng thái kết nối tới storage backend: kiểm tra định kỳ (local: quyền đọc/ghi root; S3: HeadBucket),
 * ghi sự kiện mất/khôi phục kết nối (chỉ runtime API ghi để không lặp).
 */
@Injectable()
export class StorageConnectionService implements OnApplicationBootstrap, OnModuleDestroy {
  private state: StorageConnectionState = 'connecting';
  private since = Date.now();
  private lastSuccessAt: number | null = null;
  private lastPingMs: number | null = null;
  private lastError: string | null = null;
  private failures = 0;
  private lostAt: number | null = null;
  private timer: NodeJS.Timeout | null = null;
  private readonly providerRegistry: ProviderRegistryService;
  private unregisterProbes: (() => void)[] = [];

  constructor(
    private readonly storage: BaseStorageProvider,
    private readonly config: CoreConfigService,
    @Optional() private readonly redis?: RedisService,
    @Optional() @Inject(RUNTIME_IDENTITY) private readonly identity?: RuntimeIdentity,
    @Optional() providerRegistry?: ProviderRegistryService,
  ) {
    this.providerRegistry = providerRegistry ?? defaultProviderRegistry;
    if (this.config.storage.enabled === false) {
      this.state = 'disabled';
    }
  }

  /** Kiểm tra hệ thống Storage có đang được bật hiệu lực hay không. */
  public isEnabled(): boolean {
    return (
      this.config.storage.enabled !== false && defaultModuleStateRegistry.isInfraEnabled('storage')
    );
  }

  /** Chờ lần kiểm tra đầu (tối đa BOOT_CHECK_MS) để trạng thái xác định ngay khi app sẵn sàng. */
  public async onApplicationBootstrap(): Promise<void> {
    this.registerStorageHealthProbes();
    if (!this.isEnabled()) {
      this.set('disabled');
      return;
    }
    await Promise.race([this.check(), new Promise((r) => setTimeout(r, BOOT_CHECK_MS).unref())]);
    if (this.config.isTest) return;
    this.timer = setInterval(() => void this.check(), CHECK_MS);
    this.timer.unref();
  }

  /** Dọn dẹp tài nguyên và ngắt kết nối khi module bị hủy */
  public onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const unreg of this.unregisterProbes) {
      unreg();
    }
    this.unregisterProbes = [];
  }

  private registerStorageHealthProbes(): void {
    const probe = async () => {
      const status = await this.check();
      return {
        status:
          status.state === 'connected' || status.state === 'disabled'
            ? ('HEALTHY' as const)
            : status.state === 'reconnecting'
              ? ('DEGRADED' as const)
              : ('DOWN' as const),
        latencyMs: Math.max(0, Math.round(status.lastPingMs ?? 0)),
        errorCode: status.lastError ? 'STORAGE_CONNECTION_ERROR' : null,
        errorMessage: status.lastError,
        details: { driver: this.config.storage.driver, state: status.state },
      };
    };
    this.unregisterProbes.push(
      this.providerRegistry.registerHealthProbe(
        PROVIDER_TYPE.STORAGE,
        this.config.storage.driver,
        probe,
      ),
      this.providerRegistry.registerHealthProbe(PROVIDER_TYPE.STORAGE, '*', probe),
    );
  }

  /** Lưu trữ một giá trị theo khóa định danh */
  private set(state: StorageConnectionState): void {
    if (this.state === state) return;
    this.state = state;
    this.since = Date.now();
  }

  /** Tên driver lưu trữ hiện tại (`local` | `s3`). */
  public getDriverName(): StorageDriverName {
    return this.config.storage.driver;
  }

  /** Kiểm tra ngay (public cho Test Storage/overview/health). Hỗ trợ `writeProbe` để xác minh ghi-đọc-xóa thực tế. */
  public async check(options?: { writeProbe?: boolean }): Promise<StorageConnectionStatus> {
    if (!this.isEnabled()) {
      this.set('disabled');
      return this.getStatus();
    }
    const started = performance.now();
    try {
      await this.storage.driver.ping();
      if (options?.writeProbe) {
        await this.runWriteProbe();
      }
      this.markSuccess(Number((performance.now() - started).toFixed(2)));
    } catch (err) {
      this.markFailure(err);
    }
    return this.getStatus();
  }

  /** Ghi, đọc lại đối chiếu và xóa bỏ tệp thăm dò tạm để kiểm chứng Storage có thể ghi dữ liệu thực tế. */
  private async runWriteProbe(): Promise<void> {
    const probeKey = `.tmp-healthcheck-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}.txt`;
    const payload = Buffer.from('core-health-probe', 'utf8');
    await this.storage.driver.put(probeKey, payload, { contentType: 'text/plain' });
    try {
      const readBack = await this.storage.driver.get(probeKey);
      if (readBack.toString('utf8') !== 'core-health-probe') {
        throw new Error('Storage write probe verification failed');
      }
    } finally {
      await this.storage.driver.delete(probeKey).catch(() => undefined);
    }
  }

  /** Ghi nhận tin nhắn đã được xử lý thành công */
  public markSuccess(pingMs: number | null = null): void {
    const now = Date.now();
    if (pingMs !== null) this.lastPingMs = pingMs;
    this.lastSuccessAt = now;
    this.failures = 0;
    this.lastError = null;
    this.set('connected');
    this.lostAt = null;
  }

  /** Ghi nhận tin nhắn xử lý thất bại */
  private markFailure(err: unknown): void {
    const root =
      this.storage.driver instanceof LocalStorageDriver ? this.storage.driver.root : undefined;
    const code = storageErrorCode(err);
    this.lastError = `${code ? `${code}: ` : ''}${sanitizeStorageMessage(err, root)}`;
    this.failures++;
    const wasUp = this.state === 'connected';
    this.set(
      this.failures >= UNAVAILABLE_AFTER || !this.lastSuccessAt ? 'unavailable' : 'reconnecting',
    );
    if (wasUp) {
      this.lostAt = Date.now();
    }
  }

  /** Lấy báo cáo tình trạng hoạt động và các chỉ số của package */
  public getStatus(): StorageConnectionStatus {
    if (!this.isEnabled()) {
      return {
        state: 'disabled',
        since: new Date(this.since).toISOString(),
        lastSuccessAt: this.lastSuccessAt ? new Date(this.lastSuccessAt).toISOString() : null,
        lastPingMs: null,
        lastError: null,
      };
    }
    return {
      state: this.state,
      since: new Date(this.since).toISOString(),
      lastSuccessAt: this.lastSuccessAt ? new Date(this.lastSuccessAt).toISOString() : null,
      lastPingMs: this.lastPingMs,
      lastError: this.lastError,
    };
  }
}
