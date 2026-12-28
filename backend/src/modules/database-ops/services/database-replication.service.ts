import { Injectable, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  DatabaseConnectionService,
  DatabaseRoutingService,
  getActiveDatabaseRouter,
} from '@packages/database/index.js';
import type { DbReplicationOverviewDto } from '../responses/database-ops.response.js';
import { DatabaseStoreService } from './database-store.service.js';

/** Phần Primary / Read Replica của trang Database */
@Injectable()
export class DatabaseReplicationService {
  constructor(
    private readonly connection: DatabaseConnectionService,
    private readonly store: DatabaseStoreService,
    private readonly config: CoreConfigService,
    @Optional() private readonly routing?: DatabaseRoutingService,
  ) {}

  /** Tổng quan cấu hình, độ trễ đồng bộ và thống kê định tuyến Primary / Read Replica. */
  public async getReplicationOverview(): Promise<DbReplicationOverviewDto> {
    const db = this.config.database;
    const configured = db.readReplicas.length > 0 || this.connection.hasReadReplica();
    const router = this.routing ?? getActiveDatabaseRouter();
    const snap = router.getSnapshot();
    const stored = this.store.isAvailable()
      ? await this.store.getReplicationStatus().catch(() => null)
      : null;

    const lagMs = stored?.lagMs ?? snap.lagMs;
    const pingMs = stored?.pingMs ?? null;
    const ioRunning = stored?.ioRunning ?? null;
    const sqlRunning = stored?.sqlRunning ?? null;
    const replicaAvailable = stored ? stored.available : snap.replicaAvailable;
    const lastError = snap.lastError ?? stored?.lastError ?? null;
    const lastCheckedAt = stored?.checkedAt ?? snap.lastCheckedAt;

    const status: DbReplicationOverviewDto['status'] = !configured
      ? 'disabled'
      : snap.circuitState === 'open'
        ? 'fallback_active'
        : !replicaAvailable
          ? 'unavailable'
          : lagMs !== null && lagMs >= db.replicationLagWarnMs
            ? 'lagging'
            : 'healthy';

    return {
      configured,
      status,
      primary: { host: db.host, port: db.port, database: db.database },
      replicas: db.readReplicas.map((r) => ({
        host: r.host,
        port: r.port,
        database: r.database,
      })),
      lagMs,
      pingMs,
      ioRunning,
      sqlRunning,
      replicaAvailable,
      circuitState: snap.circuitState,
      circuitOpenUntil: snap.circuitOpenUntil,
      lastError,
      lastCheckedAt,
      thresholds: {
        readAfterWriteWindowMs: db.readAfterWriteWindowMs,
        replicaFallbackCooldownMs: db.replicaFallbackCooldownMs,
        lagWarnMs: db.replicationLagWarnMs,
        lagCritMs: db.replicationLagCritMs,
        fallbackOnCriticalLag: db.fallbackOnCriticalLag,
      },
      routing: {
        totalReads: snap.totalReads,
        replicaReads: snap.replicaReads,
        primaryReads: snap.primaryReads,
        reportReplicaReads: snap.reportReplicaReads,
        readAfterWritePrimaryReads: snap.readAfterWritePrimaryReads,
        fallbackCount: snap.fallbackCount,
        lastFallbackAt: snap.lastFallbackAt,
      },
    };
  }
}
