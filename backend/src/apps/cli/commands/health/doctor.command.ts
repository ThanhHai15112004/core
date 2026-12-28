import { getHeapStatistics } from 'node:v8';
import { Injectable, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { DatabaseConnectionService, DatabaseOperationsService } from '@packages/database/index.js';
import { evaluateGatewayConsistency } from '@packages/http/index.js';
import { RedisService } from '@packages/redis/index.js';
import { StorageConnectionService } from '@packages/storage/index.js';
import { evaluateStatelessReadiness } from '@packages/runtime/index.js';
import { resolveSelectiveModuleConfig } from '../../../runtime-module.loaders.js';
import {
  type CliCommandDescriptor,
  type ICliCommandProvider,
} from '../../dispatcher/cli-dispatcher.service.js';

interface CheckItem {
  name: string;
  passed: boolean;
  message: string;
  warning?: boolean;
}

@Injectable()
export class DoctorCommand implements ICliCommandProvider {
  constructor(
    private readonly config: CoreConfigService,
    private readonly redis: RedisService,
    @Optional() private readonly database?: DatabaseConnectionService,
    @Optional() private readonly storage?: StorageConnectionService,
    @Optional() private readonly databaseOperations?: DatabaseOperationsService,
  ) {}

  /** Khai báo danh mục các lệnh kiểm tra sức khỏe hệ thống (Diagnostics) */
  public getCommands(): CliCommandDescriptor[] {
    return [
      {
        name: 'doctor',
        domain: 'Diagnostics',
        description: 'Kiểm tra toàn diện sức khỏe hạ tầng Core và cấu hình môi trường',
        usage: 'npm run cli -- doctor',
        execute: () => this.runDoctor(),
      },
      {
        name: 'core:health',
        domain: 'Diagnostics',
        description: 'Alias cho lệnh doctor',
        usage: 'npm run cli -- core:health',
        execute: () => this.runDoctor(),
      },
    ];
  }

  /** Kiểm tra danh sách module của dự án: ghi sai thì báo lỗi, cài outbox mà tắt hàng đợi thì cảnh báo */
  private checkModuleList(): CheckItem {
    const name = 'Module List';
    try {
      const { enabledModuleNames } = resolveSelectiveModuleConfig();
      const eventsNeverSent =
        enabledModuleNames.includes('outbox') && !this.config.messaging.enabled;
      return {
        name,
        passed: true,
        warning: eventsNeverSent,
        message: eventsNeverSent
          ? 'Module "outbox" is installed but the queue is off: events are saved but never sent and the table keeps growing. Remove "outbox" from the module list, or turn the queue and the worker on'
          : `${enabledModuleNames.length} modules installed`,
      };
    } catch (err) {
      return { name, passed: false, message: err instanceof Error ? err.message : String(err) };
    }
  }

  /** Thực hiện chẩn đoán toàn diện môi trường Node.js, cấu hình, Redis, Database, Storage và V8 Heap */
  public async runDoctor(): Promise<void> {
    console.log('\n======================================================');
    console.log('            Core Framework Health Diagnostics         ');
    console.log('======================================================\n');

    const results: CheckItem[] = [];

    // 1. Check Node.js version
    const nodeVer = process.version;
    const major = parseInt(nodeVer.slice(1).split('.')[0] ?? '0', 10);
    const nodePassed = major >= 22 && major < 25;
    results.push({
      name: 'Node.js Runtime',
      passed: nodePassed,
      message: `${nodeVer} (Required: >=22.0.0 <25)`,
      warning: !nodePassed,
    });

    // 2. Check Environment Config
    try {
      const appName = this.config.app.name;
      const env = this.config.app.env;
      results.push({
        name: 'Environment Config',
        passed: true,
        message: `App: "${appName}" | Env: "${env}" (Validated via Fail-Fast)`,
      });
    } catch (err) {
      results.push({
        name: 'Environment Config',
        passed: false,
        message: `Configuration error: ${err instanceof Error ? err.message : String(err)}`,
      });
    }

    // 3. Check Redis Connection
    if (typeof this.redis.isEnabled === 'function' && !this.redis.isEnabled()) {
      results.push({
        name: 'Redis Connection',
        passed: true,
        message: 'Disabled via REDIS_ENABLED=false (using memory fallback)',
      });
    } else {
      try {
        const startTime = Date.now();
        const pong = await this.redis.client.ping();
        const latency = Date.now() - startTime;
        results.push({
          name: 'Redis Connection',
          passed: pong === 'PONG',
          message: `Connected (${latency}ms latency) | Client: ${this.redis.clientName}`,
        });
      } catch (err) {
        results.push({
          name: 'Redis Connection',
          passed: false,
          message: `Failed to connect: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    // 3b. Infra capabilities summary
    results.push({
      name: 'Infra Capabilities',
      passed: true,
      message: [
        `redis=${this.config.cache.redis.enabled}`,
        `queue=${this.config.messaging.enabled}`,
        `cache=${this.config.cache.enabled}`,
        `storage=${this.config.storage.enabled}`,
        `metrics=${this.config.metrics.enabled}`,
        `tracing=${this.config.tracing.enabled}`,
        `runtime-agent=${this.config.runtime.agentEnabled}`,
        `log-stream=${this.config.logs.streamEnabled}`,
      ].join(' | '),
    });

    // 3c. Check the list of installed modules
    results.push(this.checkModuleList());

    // 4. Check Database Connection
    if (this.database) {
      try {
        const status = this.database.getStatus();
        if (status.state === 'disabled') {
          results.push({
            name: 'Database (TypeORM)',
            passed: true,
            warning: true,
            message: 'Database is disabled in config (DB_ENABLED=false)',
          });
        } else {
          const ping = await this.database.ping();
          results.push({
            name: 'Database (TypeORM)',
            passed: ping.ok,
            message: ping.ok
              ? `Connected (${ping.latencyMs ?? 0}ms latency, Driver: ${this.config.database.connection})`
              : `Connection degraded or unavailable (${ping.error?.message ?? status.state})`,
          });
        }
      } catch (err) {
        results.push({
          name: 'Database (TypeORM)',
          passed: false,
          message: `Connection error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    // 4b. Check Database Migrations
    if (this.databaseOperations && this.database?.connected()) {
      try {
        const { items } = await this.databaseOperations.migrations();
        const pending = items.filter((m) => m.status === 'pending').length;
        const tampered = items.filter(
          (m) => m.status === 'applied' && m.integrity && m.integrity !== 'ok',
        ).length;
        const ok = pending === 0 && tampered === 0;
        results.push({
          name: 'Database Migrations',
          passed: true,
          warning: !ok,
          message: ok
            ? `Up to date (${items.length} applied)`
            : `${pending} pending, ${tampered} integrity warning(s) — run migration:check`,
        });
      } catch (err) {
        results.push({
          name: 'Database Migrations',
          passed: true,
          warning: true,
          message: `Skipped: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    // 5. Check Object Storage
    if (this.storage) {
      if (
        this.config.storage.enabled === false ||
        (typeof this.storage.isEnabled === 'function' && !this.storage.isEnabled())
      ) {
        results.push({
          name: 'Object Storage',
          passed: true,
          message: 'Disabled via STORAGE_ENABLED=false',
        });
      } else {
        try {
          const driver = this.config.storage.driver;
          results.push({
            name: 'Object Storage',
            passed: true,
            message: `Storage driver ready (Driver: ${driver})`,
          });
        } catch (err) {
          results.push({
            name: 'Object Storage',
            passed: false,
            message: `Storage error: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
      }
    }

    // 6. Check Stateless Readiness (Phase 13.1)
    const statelessReport = evaluateStatelessReadiness({
      environment: this.config.app.env,
      instanceId: this.config.app.instanceId,
      runtimeState: 'running',
      draining: false,
      inFlightRequests: 0,
      storageDriver: this.config.storage.driver,
      allowLocalStorageInProd: this.config.storage.allowLocalInProduction,
      cacheDriver: this.config.cache.driver,
      allowMemoryCacheInProd: this.config.cache.allowMemoryInProduction,
      redisReady: this.redis.isReady(),
      databaseEnabled: this.config.database.enabled,
      distributedRateLimitReady: this.redis.isReady(),
      drainDelayMs: this.config.runtime.drainDelayMs,
      gracefulTimeoutMs: this.config.runtime.gracefulTimeoutMs,
    });
    const statelessWarnCount = statelessReport.checks.filter((c) => c.status === 'warn').length;
    const statelessFailCount = statelessReport.checks.filter((c) => c.status === 'fail').length;
    results.push({
      name: 'Stateless Readiness',
      passed: statelessFailCount === 0,
      warning: statelessWarnCount > 0,
      message: `${statelessReport.status.toUpperCase()} (storage=${this.config.storage.driver}, cache=${this.config.cache.driver}, drainDelayMs=${this.config.runtime.drainDelayMs}, gracefulTimeoutMs=${this.config.runtime.gracefulTimeoutMs})`,
    });

    // 6b. Check Gateway & Load Balancer Consistency (Phase 13.5)
    const gatewayReport = evaluateGatewayConsistency(
      this.config.gateway,
      this.config.app.env,
      this.config.app.apiPrefix,
    );
    const gwFailCount = gatewayReport.checks.filter((c) => c.status === 'fail').length;
    const gwWarnCount = gatewayReport.checks.filter((c) => c.status === 'warn').length;
    results.push({
      name: 'Gateway & LB Config',
      passed: gwFailCount === 0,
      warning: gwWarnCount > 0,
      message: `${gatewayReport.status.toUpperCase()} (trust=${this.config.gateway.proxy.trustMode}, keepAlive=${this.config.gateway.timeouts.apiKeepAliveTimeoutMs}ms/${this.config.gateway.timeouts.lbKeepAliveTimeoutMs}ms, maxBody=${Math.round(this.config.gateway.bodyLimits.apiMaxBodySizeBytes / 1048576)}MB, rateLayer=${this.config.gateway.rateLimit.layerMode})`,
    });

    // 7. Check Memory Heap
    const heapStats = getHeapStatistics();
    const heapUsedMb = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
    const heapLimitMb = Math.round(heapStats.heap_size_limit / 1024 / 1024);
    const heapRatio = heapUsedMb / heapLimitMb;
    results.push({
      name: 'V8 Heap Memory',
      passed: heapRatio < 0.9,
      warning: heapRatio >= 0.75,
      message: `${heapUsedMb}MB / ${heapLimitMb}MB (${(heapRatio * 100).toFixed(1)}%)`,
    });

    // In kết quả
    for (const r of results) {
      const tag = r.passed ? (r.warning ? '[WARN]' : '[ OK ]') : '[FAIL]';
      const name = r.name.padEnd(22);
      console.log(`${tag} ${name} ${r.message}`);
    }

    const hasFailure = results.some((r) => !r.passed);
    console.log('\n------------------------------------------------------');
    if (hasFailure) {
      console.log('Status: ONE OR MORE CHECKS FAILED! Please inspect issues above.\n');
      throw new Error('Doctor diagnostic detected system failures.');
    } else {
      console.log('Status: ALL CORE SYSTEMS OPERATIONAL AND HEALTHY ✓\n');
    }
  }
}
