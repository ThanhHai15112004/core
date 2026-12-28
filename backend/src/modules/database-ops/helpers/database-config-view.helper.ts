import type { DatabaseConfig } from '@packages/config/index.js';
import type { DbConfigDto } from '../responses/database-ops.response.js';

/** Danh sách cấu hình DB đang dùng để hiện trên trang; mật khẩu chỉ cho biết có hay không */
export function buildDatabaseConfigView(driver: string, db: DatabaseConfig): DbConfigDto {
  return {
    items: [
      { key: 'driver', value: driver },
      { key: 'host', value: db.host },
      { key: 'port', value: db.port },
      {
        key: 'readReplicas',
        value: db.readReplicas.length
          ? db.readReplicas.map((r) => `${r.host}:${r.port}`).join(', ')
          : null,
      },
      { key: 'readAfterWriteWindowMs', value: db.readAfterWriteWindowMs },
      { key: 'replicaFallbackCooldownMs', value: db.replicaFallbackCooldownMs },
      { key: 'replicationLagWarnMs', value: db.replicationLagWarnMs },
      { key: 'replicationLagCritMs', value: db.replicationLagCritMs },
      { key: 'fallbackOnCriticalLag', value: db.fallbackOnCriticalLag },
      { key: 'database', value: db.database },
      { key: 'username', value: db.username },
      { key: 'password', value: db.password !== '', sensitive: true },
      { key: 'poolMax', value: db.maxConnections },
      {
        key: 'poolMaxIdle',
        value: db.poolMaxIdle > 0 ? Math.min(db.poolMaxIdle, db.maxConnections) : db.maxConnections,
      },
      { key: 'poolIdleTimeoutMs', value: db.poolIdleTimeoutMs },
      { key: 'poolQueueLimit', value: db.poolQueueLimit || null },
      { key: 'synchronize', value: db.synchronize },
      { key: 'logging', value: db.logging },
      { key: 'autoLoadEntities', value: true },
      { key: 'ssl', value: db.ssl },
      { key: 'connectTimeoutMs', value: db.connectTimeoutMs },
      { key: 'queryTimeoutMs', value: db.queryTimeoutMs || null },
      { key: 'healthIntervalMs', value: db.healthIntervalMs },
      { key: 'slowQueryMs', value: db.slowQueryMs },
      { key: 'longTransactionSec', value: db.longTransactionSec },
      { key: 'transactionTimeoutMs', value: db.transactionTimeoutMs || null },
      { key: 'migrationStrict', value: db.migrationStrict },
      { key: 'migrationLockTimeoutMs', value: db.migrationLockTimeoutMs },
      { key: 'migrationStatementTimeoutMs', value: db.migrationStatementTimeoutMs },
      { key: 'migrationRequireBackupRisk', value: db.migrationRequireBackupRisk },
      { key: 'migrationRequireApprovalInProd', value: db.migrationRequireApprovalInProd },
      { key: 'storageLimitGb', value: db.storageLimitGb || null },
      { key: 'migrationsTable', value: db.migrationsTableName },
      { key: 'actionsEnabled', value: db.actionsEnabled },
      { key: 'migrationsEnabled', value: db.migrationsEnabled },
    ],
  };
}
