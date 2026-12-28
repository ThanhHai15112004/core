import { createServer, type Server, type ServerResponse } from 'node:http';
import {
  Inject,
  Injectable,
  Logger,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { METRICS_OPTIONS, type MetricsModuleOptions } from '../contracts/metrics.types.js';
import { MetricsRegistryService } from './metrics-registry.service.js';

/**
 * HTTP server nhỏ cho runtime không có API (worker, scheduler): `GET /health` luôn có để Docker/Kubernetes
 * biết process còn sống, `GET /metrics` chỉ có số liệu khi metrics đang bật.
 */
@Injectable()
export class MetricsServer
  implements OnApplicationBootstrap, BeforeApplicationShutdown, OnApplicationShutdown
{
  private readonly logger = new Logger(MetricsServer.name);
  private server: Server | null = null;
  private stopping = false;

  constructor(
    private readonly metrics: MetricsRegistryService,
    private readonly config: CoreConfigService,
    @Inject(METRICS_OPTIONS) private readonly options: MetricsModuleOptions,
  ) {}

  public get port(): number {
    return this.config.metrics.port || this.options.port || 0;
  }

  /** Mở cổng khi ứng dụng khởi động xong, kể cả khi metrics đang tắt */
  public onApplicationBootstrap(): void {
    const port = this.port;
    if (!port) return;
    this.server = createServer((req, res) => {
      const path = req.method === 'GET' ? req.url?.split('?')[0] : undefined;
      if (path === '/health') this.sendHealth(res);
      else if (path === '/metrics') this.sendMetrics(res);
      else res.writeHead(404).end();
    });
    this.server.on('error', (err) => this.logger.warn(`Metrics server error: ${err.message}`));
    this.server.listen(port, '0.0.0.0', () =>
      this.logger.log(`Health exposed on :${port}/health, metrics on :${port}/metrics`),
    );
  }

  /** Báo runtime đang tắt dần: từ lúc này `/health` trả 503 */
  public markStopping(): void {
    this.stopping = true;
  }

  /** Khi bắt đầu tắt ứng dụng thì cũng báo đang tắt dần */
  public beforeApplicationShutdown(): void {
    this.markStopping();
  }

  /** Trả lời `/health`: 200 khi đang chạy, 503 khi đang tắt dần */
  private sendHealth(res: ServerResponse): void {
    res
      .writeHead(this.stopping ? 503 : 200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ status: this.stopping ? 'draining' : 'ok' }));
  }

  /** Trả số liệu cho Prometheus; metrics đang tắt thì trả 503 */
  private sendMetrics(res: ServerResponse): void {
    if (!this.metrics.isEnabled()) {
      res.writeHead(503).end('METRICS_DISABLED');
      return;
    }
    this.metrics
      .metrics()
      .then((body) => res.writeHead(200, { 'Content-Type': this.metrics.contentType }).end(body))
      .catch((err: unknown) => res.writeHead(500).end(String(err)));
  }

  /** Thực hiện dọn dẹp và ngắt các kết nối khi ứng dụng tắt */
  public async onApplicationShutdown(): Promise<void> {
    const server = this.server;
    if (!server) return;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
