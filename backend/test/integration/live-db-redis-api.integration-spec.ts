import { createHmac } from 'node:crypto';
import * as http from 'node:http';
import type * as net from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { DataSource } from 'typeorm';
import { CacheInvalidationService } from '@packages/cache/index.js';
import { CoreConfigService } from '@packages/config/index.js';
import { DatabaseConnectionService } from '@packages/database/index.js';
import { BaseHttpClientProvider } from '@packages/http-client/index.js';
import {
  CUSTOM_FIELD_DATA_TYPE,
  ExportRegistryService,
  SettingRegistryService,
  defaultSettingRegistry,
  discoverManifestSettings,
} from '@packages/kernel/index.js';
import { JobProgressTrackerService } from '@packages/queue/index.js';
import { RedisService } from '@packages/redis/index.js';
import { HEALTH_SETTING_KEYS } from '@modules/health/index.js';
import { CustomFieldValueRepository } from '../../src/modules/custom-fields/repositories/custom-field-value.repository.js';
import {
  DR_CHECKLIST_STEP_STATUS,
  DR_OPERATIONAL_STATE,
  DR_SITE_ROLE,
  DR_SWITCH_DIRECTION,
  DR_SWITCH_MODE,
  DR_SWITCH_STATUS,
  DR_TOPOLOGY_MODE,
} from '../../src/modules/dr-ops/enum/dr-ops.enum.js';
import type { DrProfileEntity } from '../../src/modules/dr-ops/entities/dr-profile.entity.js';
import type { DrSwitchExecutionEntity } from '../../src/modules/dr-ops/entities/dr-switch-execution.entity.js';
import { DrSwitchoverService } from '../../src/modules/dr-ops/services/dr-switchover.service.js';
import { ExportHistoryRepository } from '../../src/modules/exports/repositories/export-history.repository.js';
import { ExportsService } from '../../src/modules/exports/services/exports.service.js';
import { SearchDocumentRepository } from '../../src/modules/search/repositories/search-document.repository.js';
import { createTestApp, type TestAppContext } from '../concerns/test-app.concern.js';
import {
  assertSafeTestDatabase,
  withRollbackTransaction,
} from '../concerns/test-database.concern.js';

async function waitForDatabaseReady(
  connection: DatabaseConnectionService,
  timeoutMs = 15_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (connection.isConnected()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const status = connection.getStatus();
  throw new Error(
    `DatabaseConnectionService did not connect within ${timeoutMs}ms (state=${status.state}, error=${status.lastError?.message ?? 'none'}).`,
  );
}

describe('Live Integration & API Tests (Real DB + Real Redis — Phase 15.1 & P0-P3 Flows)', () => {
  let context: TestAppContext;
  let config: CoreConfigService;
  let dbConnection: DatabaseConnectionService;
  let dataSource: DataSource;
  let redis: RedisService;

  beforeAll(async () => {
    process.env['NODE_ENV'] = 'test';
    process.env['DB_ENABLED'] = 'true';

    context = await createTestApp({ useRealRedis: true });
    config = context.moduleFixture.get(CoreConfigService);
    dbConnection = context.moduleFixture.get(DatabaseConnectionService);
    dataSource = context.moduleFixture.get(DataSource);
    redis = context.moduleFixture.get(RedisService);

    assertSafeTestDatabase(config.database.database, config.app.env);
    await waitForDatabaseReady(dbConnection);
  }, 45_000);

  afterAll(async () => {
    if (context) {
      await context.close();
    }
  });

  it('connects to real DB (PostgreSQL/MySQL), verifies migrated core tables and rolls back transaction cleanly', async () => {
    expect(dbConnection.isConnected()).toBe(true);
    expect(dataSource.isInitialized).toBe(true);

    const pingRows = (await dataSource.query('SELECT 1 AS ok')) as Array<{ ok: number }>;
    expect(Number(pingRows[0]?.ok)).toBe(1);

    const connDriver = String(config.database.connection).toLowerCase();
    const isMysql = connDriver === 'mysql' || connDriver === 'mariadb';
    const expectedTables = [
      'custom_field_values',
      'export_histories',
      'permissions',
      'roles',
      'search_documents',
      'users',
    ];

    const tableRows = isMysql
      ? ((await dataSource.query(
          `SELECT TABLE_NAME AS table_name FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('roles', 'permissions', 'users', 'search_documents', 'custom_field_values', 'export_histories') ORDER BY TABLE_NAME`,
        )) as Array<{ table_name: string }>)
      : ((await dataSource.query(
          `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('roles', 'permissions', 'users', 'search_documents', 'custom_field_values', 'export_histories') ORDER BY table_name`,
        )) as Array<{ table_name: string }>);
    expect(tableRows.map((r) => r.table_name)).toEqual(expectedTables);

    const probeCode = `ci_live_probe_${Date.now()}`;
    const rollbackRun = await withRollbackTransaction(dataSource, async (em) => {
      if (isMysql) {
        await em.query(
          `INSERT INTO roles (code, name, description, is_system) VALUES (?, ?, ?, 0)`,
          [probeCode, 'CI Live Probe Role', 'Temporary role inside rollback transaction'],
        );
        const insideRows = (await em.query(`SELECT code FROM roles WHERE code = ?`, [
          probeCode,
        ])) as Array<{ code: string }>;
        expect(insideRows).toHaveLength(1);
        return insideRows[0]?.code;
      }
      await em.query(
        `INSERT INTO roles (id, code, name, description, is_system) VALUES ((SELECT COALESCE(MAX(id), 0) + 1000 FROM roles), $1, $2, $3, false)`,
        [probeCode, 'CI Live Probe Role', 'Temporary role inside rollback transaction'],
      );
      const insideRows = (await em.query(`SELECT code FROM roles WHERE code = $1`, [
        probeCode,
      ])) as Array<{ code: string }>;
      expect(insideRows).toHaveLength(1);
      return insideRows[0]?.code;
    });

    expect(rollbackRun.result).toBe(probeCode);
    expect(rollbackRun.rolledBack).toBe(true);

    const afterRows = isMysql
      ? ((await dataSource.query(`SELECT code FROM roles WHERE code = ?`, [probeCode])) as Array<{
          code: string;
        }>)
      : ((await dataSource.query(`SELECT code FROM roles WHERE code = $1`, [probeCode])) as Array<{
          code: string;
        }>);
    expect(afterRows).toHaveLength(0);
  });

  it('connects to real Redis for TTL lifecycle and cross-instance pub/sub cache invalidation', async () => {
    const pong = await redis.client.ping();
    expect(pong).toBe('PONG');

    const key = redis.key(`ci-live-integration:${Date.now()}`);
    await redis.client.set(key, 'ok-from-ci', 'EX', 60);
    const val = await redis.client.get(key);
    const ttl = await redis.client.ttl(key);
    await redis.client.del(key);

    expect(val).toBe('ok-from-ci');
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60);

    // Cross-instance real Redis Pub/Sub invalidation (used by MenusService L2 & ProviderRegistry sync)
    const nodeAConfig = {
      ...config,
      app: { ...config.app, instanceId: `node-a-${Date.now()}` },
    } as CoreConfigService;
    const nodeBConfig = {
      ...config,
      app: { ...config.app, instanceId: `node-b-${Date.now()}` },
    } as CoreConfigService;
    const nodeA = new CacheInvalidationService(redis, nodeAConfig, { allowInTest: true });
    const nodeB = new CacheInvalidationService(redis, nodeBConfig, { allowInTest: true });
    const channel = `live:invalidation:${Date.now()}`;
    const received: Array<{ action?: string | undefined; key?: string | undefined }> = [];

    try {
      await nodeB.subscribe(channel, (msg) => {
        received.push({ action: msg.action, key: msg.key });
      });
      await new Promise((r) => setTimeout(r, 120));
      await nodeA.publish(channel, { action: 'menus_updated', key: 'menu:tree' });

      const deadline = Date.now() + 3000;
      while (received.length === 0 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
      }
      expect(received).toHaveLength(1);
      expect(received[0]?.action).toBe('menus_updated');
      expect(received[0]?.key).toBe('menu:tree');
    } finally {
      await nodeA.onApplicationShutdown();
      await nodeB.onApplicationShutdown();
    }
  });

  it('serves live API health readiness, auth envelope, and enforces P0 auth guard on PUT /credentials/security-settings', async () => {
    const liveRes = await context.injectJson<{ live: boolean }>({
      method: 'GET',
      url: '/health/live',
    });
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.success).toBe(true);
    expect(liveRes.body.data.live).toBe(true);

    const readyRes = await context.injectJson<{ ready: boolean }>({
      method: 'GET',
      url: '/health/ready',
    });
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.success).toBe(true);
    expect(readyRes.body.data.ready).toBe(true);

    const registry =
      context.moduleFixture.get(SettingRegistryService, { strict: false }) ??
      defaultSettingRegistry;
    const existingDef = registry.getDefinition(HEALTH_SETTING_KEYS.PUBLIC_HIDE_DETAILS);
    if (!existingDef) {
      const manifestDef = discoverManifestSettings().settings.find(
        (s) => s.key === HEALTH_SETTING_KEYS.PUBLIC_HIDE_DETAILS,
      );
      if (manifestDef) {
        registry.registerManifestSetting(manifestDef);
      }
    }
    const baseDef = registry.getDefinition(HEALTH_SETTING_KEYS.PUBLIC_HIDE_DETAILS);
    if (baseDef) {
      registry.upsertDefinition({ ...baseDef, globalSerializedValue: 'false' });
    }

    try {
      const healthRes = await context.injectJson<{
        status: string;
        ready: boolean;
        checks: Record<string, { status: string }>;
      }>({
        method: 'GET',
        url: '/health',
      });
      expect(healthRes.status).toBe(200);
      expect(healthRes.body.data.ready).toBe(true);
      expect(healthRes.body.data.checks['database']?.status).toBe('up');
      expect(healthRes.body.data.checks['redis']?.status).toBe('up');
    } finally {
      if (baseDef) {
        registry.upsertDefinition(baseDef);
      }
    }

    // P0 Security Regression: PUT /credentials/security-settings MUST require authentication (never @Public)
    const unauthSecUpdate = await context.injectJson({
      method: 'PUT',
      url: '/credentials/security-settings',
      payload: { passwordMinLength: 4 },
    });
    expect(unauthSecUpdate.status).toBe(401);
    expect(unauthSecUpdate.body.success).toBe(false);

    const badLogin = await context.injectJson({
      method: 'POST',
      url: '/auth/login',
      payload: {
        identifier: 'nonexistent.ci.user@example.com',
        password: 'InvalidPassword!123',
      },
    });
    expect([400, 401]).toContain(badLogin.status);
    expect(badLogin.body.success).toBe(false);
  });

  it('P1 Live SQL Search: persists search_documents and queries accented/unaccented keywords via real SQL', async () => {
    const searchRepo = context.moduleFixture.get(SearchDocumentRepository);
    const suffix = String(Date.now());
    const entityCode = `live.test_${suffix}`;
    const docKey = `${entityCode}:1001`;
    const now = new Date();

    try {
      await searchRepo.saveEntity({
        documentKey: docKey,
        entityId: '1001',
        entityCode,
        module: 'users',
        entityType: 'user',
        title: 'Nguyễn Minh Khoa',
        subtitle: `khoa.${suffix}@enterprise.vn`,
        keywordsJson: JSON.stringify(['minh', 'khoa', suffix]),
        searchableText: `nguyen minh khoa khoa.${suffix}@enterprise.vn`,
        ownerId: 1,
        organizationUnitId: 10,
        status: '1',
        metadataJson: JSON.stringify({ liveTest: true }),
        sourceUpdatedAt: now,
        indexedAt: now,
      });

      const hits = await searchRepo.searchDocuments({
        keyword: `minh khoa ${suffix}`,
        entityCode,
      });
      expect(hits).not.toBeNull();
      expect(hits!.length).toBeGreaterThanOrEqual(1);
      expect(hits!.some((h) => h.documentKey === docKey)).toBe(true);
    } finally {
      await searchRepo.deleteByEntityAndIds(entityCode, ['1001']).catch(() => undefined);
    }
  });

  it('P1 Live SQL Custom Fields: filters recordIds via composite SQL indexes on custom_field_values', async () => {
    const cfRepo = context.moduleFixture.get(CustomFieldValueRepository);
    const entityCode = `live_cf_${Date.now()}`;

    try {
      await cfRepo.saveEntity({
        entityCode,
        recordId: 'rec-1',
        fieldId: '1001',
        fieldKey: 'department',
        dataType: CUSTOM_FIELD_DATA_TYPE.TEXT,
        valueText: 'engineering platform',
        valueNumber: null,
        valueDate: null,
        valueBoolean: null,
        optionCode: null,
        valueJson: JSON.stringify('engineering platform'),
      });
      await cfRepo.saveEntity({
        entityCode,
        recordId: 'rec-1',
        fieldId: '1002',
        fieldKey: 'level',
        dataType: CUSTOM_FIELD_DATA_TYPE.NUMBER,
        valueText: null,
        valueNumber: '5',
        valueDate: null,
        valueBoolean: null,
        optionCode: null,
        valueJson: JSON.stringify(5),
      });
      await cfRepo.saveEntity({
        entityCode,
        recordId: 'rec-2',
        fieldId: '1001',
        fieldKey: 'department',
        dataType: CUSTOM_FIELD_DATA_TYPE.TEXT,
        valueText: 'sales operations',
        valueNumber: null,
        valueDate: null,
        valueBoolean: null,
        optionCode: null,
        valueJson: JSON.stringify('sales operations'),
      });

      const matched = await cfRepo.filterRecordIdsByIndexedConditions(entityCode, [
        {
          fieldKey: 'department',
          dataType: CUSTOM_FIELD_DATA_TYPE.TEXT,
          operator: 'contains',
          value: 'platform',
        },
        {
          fieldKey: 'level',
          dataType: CUSTOM_FIELD_DATA_TYPE.NUMBER,
          operator: 'gte',
          value: 4,
        },
      ]);
      expect(matched).toEqual(['rec-1']);
    } finally {
      await cfRepo.repository.delete({ entityCode }).catch(() => undefined);
    }
  });

  it('P1 Live Cross-Process Redis JobProgressTracker & DB Export Artifact fallback serve downloads across cold RAM', async () => {
    // 1. Real Redis JobProgressTracker write -> read
    const tracker = new JobProgressTrackerService(redis, config);
    const jobId = `live-job-${Date.now()}`;
    const queueName = 'system.heavy';
    await tracker.updateProgress(
      {
        id: jobId,
        queueName,
        progress: 0,
        updateProgress: async () => undefined,
        log: async () => 0,
      },
      { percent: 65, processed: 65, total: 100, step: 'exporting_rows' },
    );
    const readProgress = await tracker.getProgressSnapshot(queueName, jobId);
    expect(readProgress).not.toBeNull();
    expect(readProgress?.percent).toBe(65);
    expect(readProgress?.step).toBe('exporting_rows');

    // 2. Real DB Export artifact fallback when API node RAM registry is empty (cold node / multi-process)
    const expRepo = context.moduleFixture.get(ExportHistoryRepository);
    const token = `exp_live_${Date.now()}`;
    const csvPayload = 'id,name\r\n1,LiveExportTest\r\n';
    const savedRow = await expRepo.saveEntity({
      jobId,
      profileCode: 'users.directory',
      module: 'users',
      fileName: 'live-users.csv',
      format: 'csv',
      status: 'COMPLETED',
      totalExported: 1,
      processedRows: 1,
      downloadToken: token,
      downloadUrl: `/api/v1/exports/downloads/${token}`,
      filePayloadBase64: Buffer.from(csvPayload, 'utf8').toString('base64'),
      expiresAt: new Date(Date.now() + 300_000),
      isExpired: false,
      actorId: 1,
      startedAt: new Date(),
      completedAt: new Date(),
    });

    try {
      // Fresh cold ExportRegistryService (empty RAM) MUST read payload from real DB!
      const coldExportsSvc = new ExportsService(expRepo, new ExportRegistryService());
      const downloaded = await coldExportsSvc.downloadTemporaryExport(token);
      expect(downloaded.fileName).toBe('live-users.csv');
      expect(downloaded.csvContent).toBe(csvPayload);
    } finally {
      await expRepo.repository.delete({ id: savedRow.id }).catch(() => undefined);
    }
  });

  it('P3 Live DR Switchover executes target health probe, signed HMAC webhook, and Cloudflare DNS cutover', async () => {
    const webhookSecret = 'live-dr-webhook-secret-p3';
    const captured: Array<{
      method: string;
      url: string;
      headers: http.IncomingHttpHeaders;
      body: string;
    }> = [];

    const mockServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        captured.push({
          method: req.method ?? 'GET',
          url: req.url ?? '/',
          headers: req.headers,
          body,
        });
        if (req.url === '/health/ready') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ready: true }));
          return;
        }
        if (req.url === '/dr/switch-hook') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ accepted: true }));
          return;
        }
        if (req.url === '/zones/zone-live-1/dns_records/rec-live-1' && req.method === 'PATCH') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ success: true, result: { id: 'rec-live-1' } }));
          return;
        }
        res.writeHead(404);
        res.end();
      });
    });

    await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', () => resolve()));
    const port = (mockServer.address() as net.AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const drCfg = {
        ...config,
        dr: {
          ...config.dr,
          enabled: true,
          liveSwitchEnabled: true,
          requireTargetHealthBeforeSwitch: true,
          switchWebhookUrl: `${baseUrl}/dr/switch-hook`,
          switchWebhookSecret: webhookSecret,
          switchWebhookTimeoutMs: 5000,
          dns: {
            provider: 'cloudflare' as const,
            apiBaseUrl: baseUrl,
            apiTokenSecret: 'cf-live-token',
            zoneId: 'zone-live-1',
            recordId: 'rec-live-1',
            recordName: 'api.example.invalid',
            recordType: 'CNAME' as const,
            ttl: 60,
            proxied: false,
            primaryTarget: 'primary.example.invalid',
            drTarget: 'dr.example.invalid',
          },
        },
      } as CoreConfigService;

      const profile = {
        id: 1,
        code: 'DEFAULT',
        isEnabled: true,
        topologyMode: DR_TOPOLOGY_MODE.WARM_STANDBY,
        rpoTargetSeconds: 900,
        rtoTargetSeconds: 1800,
        primaryEndpoint: baseUrl,
        drEndpoint: baseUrl,
        activeSite: DR_SITE_ROLE.PRIMARY,
        operationalState: DR_OPERATIONAL_STATE.NORMAL,
      } as DrProfileEntity;

      let storedSwitch: DrSwitchExecutionEntity | null = null;
      const switchSvc = new DrSwitchoverService(
        drCfg,
        { getOrCreateDefaultProfile: async () => profile } as never,
        { isDatabaseReady: () => true, saveEntity: async (p: DrProfileEntity) => p } as never,
        {
          findActiveInProgress: async () => null,
          findByIdSafe: async () => storedSwitch,
          saveEntity: async (partial: Partial<DrSwitchExecutionEntity>) => {
            const now = new Date();
            storedSwitch = {
              id: 501,
              version: 1,
              createdAt: now,
              updatedAt: now,
              deletedAt: null,
              ...(storedSwitch ?? {}),
              ...partial,
            } as DrSwitchExecutionEntity;
            return storedSwitch;
          },
        } as never,
        { publishEvent: async () => true } as never,
        undefined,
        new BaseHttpClientProvider(),
      );

      const initiated = await switchSvc.initiateSwitch({
        direction: DR_SWITCH_DIRECTION.FAILOVER,
        mode: DR_SWITCH_MODE.LIVE,
        reason: 'Live P3 DR switchover integration test',
        confirm: 'FAILOVER',
        actorName: 'live-ops',
      });
      for (const step of initiated.checklist) {
        if (step.required) {
          await switchSvc.updateChecklistStep(initiated.id, step.stepKey, {
            status: DR_CHECKLIST_STEP_STATUS.COMPLETED,
            actorName: 'live-ops',
          });
        }
      }

      const completed = await switchSvc.completeSwitch(initiated.id, {
        confirm: 'FAILOVER',
        actorName: 'live-ops',
      });
      expect(completed.status).toBe(DR_SWITCH_STATUS.COMPLETED);
      expect(profile.activeSite).toBe(DR_SITE_ROLE.DR);

      // Verify target health probe, signed HMAC webhook, and Cloudflare DNS PATCH all executed!
      expect(captured.some((c) => c.url === '/health/ready')).toBe(true);
      const hookCall = captured.find((c) => c.url === '/dr/switch-hook');
      expect(hookCall).toBeDefined();
      const expectedSig = `sha256=${createHmac('sha256', webhookSecret).update(hookCall!.body).digest('hex')}`;
      expect(hookCall!.headers['x-dr-signature']).toBe(expectedSig);
      expect(hookCall!.headers['x-dr-signature-v2']).toMatch(/^t=\d+,v1=[a-f0-9]{64}$/);

      const dnsCall = captured.find((c) => c.url === '/zones/zone-live-1/dns_records/rec-live-1');
      expect(dnsCall).toBeDefined();
      expect(dnsCall!.headers.authorization).toBe('Bearer cf-live-token');
      expect(JSON.parse(dnsCall!.body)).toMatchObject({
        type: 'CNAME',
        name: 'api.example.invalid',
        content: 'dr.example.invalid',
        ttl: 60,
      });

      const savedMeta = JSON.parse(storedSwitch!.metadataJson ?? '{}') as {
        liveCutoverEvidence?: {
          targetHealthProbe?: { reachable: boolean };
          webhookDelivery?: { dispatched: boolean; status: number };
          dnsCutover?: { executed: boolean; provider: string; targetValue: string };
        };
      };
      expect(savedMeta.liveCutoverEvidence?.targetHealthProbe?.reachable).toBe(true);
      expect(savedMeta.liveCutoverEvidence?.webhookDelivery?.dispatched).toBe(true);
      expect(savedMeta.liveCutoverEvidence?.dnsCutover).toMatchObject({
        executed: true,
        provider: 'cloudflare',
        targetValue: 'dr.example.invalid',
      });
    } finally {
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
    }
  });
});
