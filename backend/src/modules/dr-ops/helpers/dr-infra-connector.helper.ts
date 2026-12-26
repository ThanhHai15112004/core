import {
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { DrConfig } from '@packages/config/index.js';
import type { SnapshotRecord } from './dr-checklist.helper.js';

const VALID_SQL_IDENT = /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/;

export interface DrStandbyLagProbeResult {
  readonly reachable: boolean;
  readonly lagSeconds: number | null;
  readonly checkpoint: string | null;
  readonly inRecovery?: boolean | undefined;
  readonly note: string;
}

/** Kiểm tra đã cấu hình kho file S3 riêng cho site dự phòng chưa */
export function hasSecondaryDrS3Bucket(storageCfg: DrConfig['storage']): boolean {
  return storageCfg.driver === 's3' && storageCfg.s3Bucket.trim().length > 0;
}

/** Kiểm tra đã khai báo đủ máy chủ, tên DB và tài khoản của DB dự phòng chưa */
export function hasDrDbCredentials(drDbCfg: DrConfig['db']): boolean {
  return Boolean(drDbCfg.host.trim() && drDbCfg.database.trim() && drDbCfg.username.trim());
}

/** Tạo kết nối tới kho file S3 của site dự phòng theo cấu hình */
export function createDrS3Client(storageCfg: DrConfig['storage']): S3Client {
  const endpoint = storageCfg.s3Endpoint.trim();
  const region = storageCfg.s3Region.trim() || 'us-east-1';
  const accessKeyId = storageCfg.s3AccessKeySecret.trim();
  const secretAccessKey = storageCfg.s3SecretKey.trim();

  return new S3Client({
    region,
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
    ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
  });
}

/** Kiểm tra một file đã có trên S3 dự phòng chưa và lấy dung lượng; lỗi khác 404 thì ném ra */
export async function headDrS3Object(
  client: S3Client,
  bucket: string,
  key: string,
): Promise<{ readonly exists: boolean; readonly contentLength: number | null }> {
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return {
      exists: true,
      contentLength: typeof res.ContentLength === 'number' ? res.ContentLength : null,
    };
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number }; name?: string })?.$metadata
      ?.httpStatusCode;
    const name = (error as { name?: string })?.name;
    if (status === 404 || name === 'NotFound' || name === 'NoSuchKey') {
      return { exists: false, contentLength: null };
    }
    throw error;
  }
}

/** Tải một file lên kho S3 của site dự phòng */
export async function putDrS3Object(
  client: S3Client,
  bucket: string,
  key: string,
  body: Buffer,
): Promise<void> {
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
    }),
  );
}

/** Liệt kê file và dung lượng trên S3 dự phòng để đối soát, khoảng 2000 file; chưa cấu hình thì trả về rỗng */
export async function listDrS3Objects(
  storageCfg: DrConfig['storage'],
  maxKeys = 2000,
): Promise<SnapshotRecord[]> {
  const bucket = storageCfg.s3Bucket.trim();
  if (!bucket) return [];
  const client = createDrS3Client(storageCfg);
  const prefix = storageCfg.prefix ? `${storageCfg.prefix.replace(/^\/+|\/+$/g, '')}/` : '';
  const items: SnapshotRecord[] = [];
  let continuationToken: string | undefined;

  try {
    do {
      const res = await client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          ...(prefix ? { Prefix: prefix } : {}),
          MaxKeys: Math.min(1000, Math.max(1, maxKeys - items.length)),
          ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
        }),
      );
      for (const obj of res.Contents ?? []) {
        if (!obj.Key) continue;
        const normalizedKey =
          prefix && obj.Key.startsWith(prefix) ? obj.Key.slice(prefix.length) : obj.Key;
        items.push({
          key: normalizedKey,
          checksumOrSize: typeof obj.Size === 'number' ? obj.Size : 0,
        });
      }
      continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (continuationToken && items.length < maxKeys);
    return items;
  } finally {
    client.destroy();
  }
}

/** Thử kết nối kho S3 dự phòng và đo độ trễ; lỗi thì trả về lý do, không ném lỗi */
export async function probeDrS3Bucket(
  storageCfg: DrConfig['storage'],
): Promise<{ readonly reachable: boolean; readonly latencyMs: number; readonly note: string }> {
  const started = Date.now();
  const bucket = storageCfg.s3Bucket.trim();
  if (!bucket) {
    return { reachable: false, latencyMs: 0, note: 'DR_STORAGE_S3_BUCKET is not configured' };
  }
  const client = createDrS3Client(storageCfg);
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    return {
      reachable: true,
      latencyMs: Date.now() - started,
      note: `DR S3 bucket "${bucket}" reachable`,
    };
  } catch (error) {
    return {
      reachable: false,
      latencyMs: Date.now() - started,
      note: `DR S3 bucket "${bucket}" unreachable: ${error instanceof Error ? error.message : String(error)}`,
    };
  } finally {
    client.destroy();
  }
}

/**
 * Đo độ trễ replication thật của Standby DB tại site DR (PostgreSQL `pg_last_xact_replay_timestamp`
 * hoặc MySQL/MariaDB `SHOW REPLICA STATUS` / `SHOW SLAVE STATUS`).
 */
export async function measureStandbyDbReplicationLag(
  dbType: string,
  drDbCfg: DrConfig['db'],
  defaultPort: number,
  timeoutMs = 4000,
): Promise<DrStandbyLagProbeResult> {
  const host = drDbCfg.host.trim();
  const port = drDbCfg.port || defaultPort;
  const normalizedType = dbType.trim().toLowerCase();

  if (normalizedType === 'postgres' || normalizedType === 'postgresql') {
    const pgModule = await import('pg');
    const client = new pgModule.Client({
      host,
      port,
      database: drDbCfg.database,
      user: drDbCfg.username,
      password: drDbCfg.password,
      connectionTimeoutMillis: timeoutMs,
      query_timeout: timeoutMs,
    });
    try {
      await client.connect();
      const res = await client.query<{
        in_recovery: boolean;
        lag_seconds: string | number | null;
        lsn: string | null;
      }>(
        `SELECT pg_is_in_recovery() AS in_recovery,
                CASE
                  WHEN pg_last_wal_receive_lsn() = pg_last_wal_replay_lsn() THEN 0
                  ELSE EXTRACT(EPOCH FROM (now() - pg_last_xact_replay_timestamp()))
                END AS lag_seconds,
                COALESCE(pg_last_wal_replay_lsn()::text, pg_current_wal_lsn()::text) AS lsn`,
      );
      const row = res.rows[0];
      const rawLag =
        row?.lag_seconds !== null && row?.lag_seconds !== undefined
          ? Number(row.lag_seconds)
          : null;
      const lagSeconds =
        rawLag !== null && Number.isFinite(rawLag) ? Math.max(0, Math.round(rawLag)) : null;
      const lsn = row?.lsn ? String(row.lsn) : null;
      return {
        reachable: true,
        lagSeconds,
        checkpoint: lsn ? `pg-lsn:${lsn}` : `pg-standby:${host}:${port}`,
        inRecovery: Boolean(row?.in_recovery),
        note: row?.in_recovery
          ? `PostgreSQL standby lag measured via WAL replay (${lagSeconds ?? 'unknown'}s)`
          : `PostgreSQL DR endpoint reachable (primary/standalone mode, lsn=${lsn ?? 'n/a'})`,
      };
    } catch (error) {
      return {
        reachable: false,
        lagSeconds: null,
        checkpoint: null,
        note: `PostgreSQL standby probe failed (${host}:${port}): ${error instanceof Error ? error.message : String(error)}`,
      };
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  if (normalizedType === 'mysql' || normalizedType === 'mariadb') {
    const mysqlModule = await import('mysql2/promise');
    let conn: Awaited<ReturnType<typeof mysqlModule.createConnection>> | null = null;
    try {
      conn = await mysqlModule.createConnection({
        host,
        port,
        database: drDbCfg.database,
        user: drDbCfg.username,
        password: drDbCfg.password,
        connectTimeout: timeoutMs,
      });
      let rows: Array<Record<string, unknown>> = [];
      try {
        const [r] = await conn.query('SHOW REPLICA STATUS');
        rows = Array.isArray(r) ? (r as Array<Record<string, unknown>>) : [];
      } catch {
        const [r] = await conn.query('SHOW SLAVE STATUS');
        rows = Array.isArray(r) ? (r as Array<Record<string, unknown>>) : [];
      }
      const statusRow = rows[0];
      const rawBehind =
        statusRow?.Seconds_Behind_Source ?? statusRow?.Seconds_Behind_Master ?? null;
      const parsedBehind = rawBehind !== null && rawBehind !== undefined ? Number(rawBehind) : null;
      const lagSeconds =
        parsedBehind !== null && Number.isFinite(parsedBehind)
          ? Math.max(0, Math.round(parsedBehind))
          : null;
      const gtid =
        typeof statusRow?.Executed_Gtid_Set === 'string' && statusRow.Executed_Gtid_Set
          ? statusRow.Executed_Gtid_Set.slice(0, 80)
          : typeof statusRow?.Relay_Master_Log_File === 'string'
            ? `${statusRow.Relay_Master_Log_File}:${statusRow.Exec_Master_Log_Pos ?? 0}`
            : null;
      return {
        reachable: true,
        lagSeconds,
        checkpoint: gtid ? `mysql-repl:${gtid}` : `mysql-standby:${host}:${port}`,
        inRecovery: Boolean(statusRow),
        note: statusRow
          ? `MySQL standby replication lag measured (${lagSeconds ?? 'unknown'}s)`
          : `MySQL DR endpoint reachable (no active replica status row)`,
      };
    } catch (error) {
      return {
        reachable: false,
        lagSeconds: null,
        checkpoint: null,
        note: `MySQL standby probe failed (${host}:${port}): ${error instanceof Error ? error.message : String(error)}`,
      };
    } finally {
      if (conn) {
        await conn.end().catch(() => undefined);
      }
    }
  }

  return {
    reachable: false,
    lagSeconds: null,
    checkpoint: null,
    note: `Unsupported DB driver "${dbType}" for direct standby lag query`,
  };
}

/**
 * Chụp snapshot số bản ghi từng bảng trọng yếu trên Standby DB tại site DR để đối soát thật với Primary DB.
 */
export async function snapshotStandbyDbTables(
  dbType: string,
  drDbCfg: DrConfig['db'],
  defaultPort: number,
  tables: readonly string[],
  timeoutMs = 4000,
): Promise<SnapshotRecord[] | null> {
  const validTables = tables.filter((t) => VALID_SQL_IDENT.test(t));
  if (validTables.length === 0) return [];
  const host = drDbCfg.host.trim();
  const port = drDbCfg.port || defaultPort;
  const normalizedType = dbType.trim().toLowerCase();

  if (normalizedType === 'postgres' || normalizedType === 'postgresql') {
    const pgModule = await import('pg');
    const client = new pgModule.Client({
      host,
      port,
      database: drDbCfg.database,
      user: drDbCfg.username,
      password: drDbCfg.password,
      connectionTimeoutMillis: timeoutMs,
      query_timeout: timeoutMs,
    });
    try {
      await client.connect();
      const snapshots: SnapshotRecord[] = [];
      for (const table of validTables) {
        try {
          const res = await client.query<{ cnt: string | number }>(
            `SELECT COUNT(*) AS cnt FROM "${table}"`,
          );
          snapshots.push({ key: table, checksumOrSize: Number(res.rows[0]?.cnt ?? 0) });
        } catch {
          // Bảng chưa tồn tại trên standby
        }
      }
      return snapshots;
    } catch {
      return null;
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  if (normalizedType === 'mysql' || normalizedType === 'mariadb') {
    const mysqlModule = await import('mysql2/promise');
    let conn: Awaited<ReturnType<typeof mysqlModule.createConnection>> | null = null;
    try {
      conn = await mysqlModule.createConnection({
        host,
        port,
        database: drDbCfg.database,
        user: drDbCfg.username,
        password: drDbCfg.password,
        connectTimeout: timeoutMs,
      });
      const snapshots: SnapshotRecord[] = [];
      for (const table of validTables) {
        try {
          const [rows] = await conn.query(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
          const first = Array.isArray(rows)
            ? (rows[0] as { cnt?: string | number } | undefined)
            : undefined;
          snapshots.push({ key: table, checksumOrSize: Number(first?.cnt ?? 0) });
        } catch {
          // Bảng chưa tồn tại trên standby
        }
      }
      return snapshots;
    } catch {
      return null;
    } finally {
      if (conn) {
        await conn.end().catch(() => undefined);
      }
    }
  }

  return null;
}
