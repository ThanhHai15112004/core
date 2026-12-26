import { createHmac } from 'node:crypto';
import * as http from 'node:http';
import type * as net from 'node:net';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { DataSource, In, Like } from 'typeorm';
import { CacheInvalidationService } from '@packages/cache/index.js';
import { CoreConfigService } from '@packages/config/index.js';
import { DatabaseConnectionService, TransactionManager } from '@packages/database/index.js';
import { BaseHttpClientProvider } from '@packages/http-client/index.js';
import {
  CUSTOM_FIELD_DATA_TYPE,
  ExportRegistryService,
  SequenceRegistryService,
  SettingRegistryService,
  defaultSettingRegistry,
  discoverManifestSettings,
} from '@packages/kernel/index.js';
import { JobProgressTrackerService } from '@packages/queue/index.js';
import { RedisService } from '@packages/redis/index.js';
import { AuditLogService, TokenService } from '@packages/security/index.js';
import { HEALTH_SETTING_KEYS } from '@modules/health/index.js';
import { DATA_SCOPE } from '@modules/roles/index.js';
import { USER_STATUS } from '@modules/users/index.js';
import { SampleOrdersModule } from '../../src/apps/cli/templates/crud-module/index.js';
import { CreateSampleOrdersTable1700000000000 } from '../../src/apps/cli/templates/crud-module/migrations/1700000000000-CreateSampleOrdersTable.js';
import { AuthService } from '../../src/modules/auth/services/auth.service.js';
import { RecordCommentEntity } from '../../src/modules/comments/entities/record-comment.entity.js';
import { CommentsService } from '../../src/modules/comments/services/comments.service.js';
import { UserCredentialRepository } from '../../src/modules/credentials/repositories/user-credential.repository.js';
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
import { FilesService } from '../../src/modules/files/services/files.service.js';
import { RoleEntity } from '../../src/modules/roles/entities/role.entity.js';
import { UserRoleEntity } from '../../src/modules/roles/entities/user-role.entity.js';
import { RolePermissionRepository } from '../../src/modules/roles/repositories/role-permission.repository.js';
import { RolesService } from '../../src/modules/roles/services/roles.service.js';
import { SearchDocumentRepository } from '../../src/modules/search/repositories/search-document.repository.js';
import { SequenceCounterRepository } from '../../src/modules/sequences/repositories/sequence-counter.repository.js';
import { SequenceRuleHistoryRepository } from '../../src/modules/sequences/repositories/sequence-rule-history.repository.js';
import { SequenceRuleRepository } from '../../src/modules/sequences/repositories/sequence-rule.repository.js';
import { SequencesService } from '../../src/modules/sequences/services/sequences.service.js';
import { UserEntity } from '../../src/modules/users/entities/user.entity.js';
import { UserProfileRepository } from '../../src/modules/users/repositories/user-profile.repository.js';
import { UserStatusHistoryRepository } from '../../src/modules/users/repositories/user-status-history.repository.js';
import { UsersService } from '../../src/modules/users/services/users.service.js';
import { WorkflowDefinitionEntity } from '../../src/modules/workflows/entities/workflow-definition.entity.js';
import { WorkflowTransitionRepository } from '../../src/modules/workflows/repositories/workflow-transition.repository.js';
import { WorkflowsService } from '../../src/modules/workflows/services/workflows.service.js';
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

    context = await createTestApp({ useRealRedis: true, extraImports: [SampleOrdersModule] });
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

  it('P1 Live SQL Sequences: many processes share one rule and one counter without duplicate codes', async () => {
    const ruleRepository = context.moduleFixture.get(SequenceRuleRepository);
    const counterRepository = context.moduleFixture.get(SequenceCounterRepository);
    const historyRepository = context.moduleFixture.get(SequenceRuleHistoryRepository);
    const transactionManager = context.moduleFixture.get(TransactionManager);
    const startProcess = () => {
      const registry = new SequenceRegistryService();
      const service = new SequencesService(
        ruleRepository,
        counterRepository,
        historyRepository,
        transactionManager,
        registry,
      );
      return { registry, service };
    };
    const processes = Array.from({ length: 5 }, startProcess);
    const [processA, processB] = [processes[0]!, processes[1]!];
    const key = `live.order_${Date.now()}`;
    const keyDeclaredInCode = `live.in_code_${Date.now()}`;
    const in2026 = { at: '2026-10-20T08:00:00.000Z' };

    try {
      await processA.service.createSequenceRule({ key, name: 'Live order', prefix: 'LIVE' });
      await ruleRepository.insertIfMissing({ sequenceKey: key, module: 'live', name: 'Ignored' });
      expect((await processA.service.getSequenceByKey(key)).name).toBe('Live order');

      // Counter written by an older version under a temporary rule id: 3 numbers already issued
      await counterRepository.allocateRange({
        sequenceId: 2_000_000_000,
        sequenceKey: key,
        periodKey: '2026',
        organizationUnitId: null,
        unitScopeKey: 'GLOBAL',
        startValue: 1,
        step: 1,
        count: 3,
      });

      const generated = await Promise.all(
        Array.from({ length: 50 }, (_, i) => processes[i % 5]!.registry.nextCode(key, in2026)),
      );
      expect(generated.map((g) => g.sequenceNumber).sort((a, b) => a - b)).toEqual(
        Array.from({ length: 50 }, (_, i) => i + 4),
      );

      // Taking a code inside a long transaction must not lock the counter until that transaction ends
      await transactionManager.runInTransaction(async () => {
        await processA.registry.nextCode(key, in2026);
        await dataSource.query('SELECT id FROM sequence_counters FOR UPDATE NOWAIT');
      });

      // Process B uses the new configuration as soon as process A saves it
      await processA.service.updateSequenceRule(key, { prefix: 'NEW' });
      expect((await processB.registry.nextCode(key, in2026)).code).toBe('NEW-2026-000055');
      const listed = await processB.service.listSequences({ module: 'live', q: 'new' });
      expect(listed.map((rule) => rule.key)).toEqual([key]);

      // Every process uses a rule declared in code for the first time at the same moment
      const { id: _savedId, ...rule } = processA.registry.getRule(key)!;
      const firstCodes = await Promise.all(
        processes.map(({ registry }) => {
          registry.registerRule({ ...rule, key: keyDeclaredInCode });
          return registry.nextCode(keyDeclaredInCode, in2026);
        }),
      );
      expect(firstCodes.map((c) => c.sequenceNumber).sort()).toEqual([1, 2, 3, 4, 5]);
    } finally {
      const createdRows = { sequenceKey: In([key, keyDeclaredInCode]) };
      await ruleRepository.repository.delete(createdRows);
      await counterRepository.repository.delete(createdRows);
      await historyRepository.repository.delete(createdRows);
    }
  });

  it('P1 Live SQL Comments: a comment and its attachments are saved together or not at all', async () => {
    const commentsService = context.moduleFixture.get(CommentsService);
    const filesService = context.moduleFixture.get(FilesService);
    // 128 characters is the longest record id a comment accepts
    const record = { entityType: 'live_contract', entityId: `CT-${Date.now()}`.padEnd(128, '0') };
    const file = await filesService.uploadSingle({
      fileName: 'live-comment.txt',
      textContent: `Live attachment ${Date.now()}`,
    });
    const countUsages = async () => (await filesService.listUsages(file.id)).length;

    try {
      const comment = await commentsService.createComment({
        ...record,
        content: 'First',
        isInternal: false,
        attachmentFileIds: [file.id],
      });
      expect(await countUsages()).toBe(1);

      // Remove the attachment, then attach the same file again
      await commentsService.updateComment(comment.id, { content: 'First', attachmentFileIds: [] });
      expect(await countUsages()).toBe(0);
      await commentsService.updateComment(comment.id, {
        content: 'Second',
        attachmentFileIds: [file.id],
      });
      expect(await countUsages()).toBe(1);

      const failure = new Error('cannot save file usages');
      const syncUsages = jest
        .spyOn(filesService, 'syncEntityFileUsages')
        .mockRejectedValue(failure);
      try {
        await expect(
          commentsService.createComment({
            ...record,
            content: 'Must not be saved',
            isInternal: false,
            attachmentFileIds: [file.id],
          }),
        ).rejects.toBe(failure);
        await expect(
          commentsService.updateComment(comment.id, {
            content: 'Must not be saved',
            attachmentFileIds: [file.id],
          }),
        ).rejects.toBe(failure);
      } finally {
        syncUsages.mockRestore();
      }
      const saved = await commentsService.listComments(record);
      expect(saved.map((c) => c.content)).toEqual(['Second']);
      expect(saved[0]?.editHistories).toHaveLength(2);

      await commentsService.deleteComment(comment.id);
      expect(await commentsService.listComments(record)).toHaveLength(0);
      const withDeleted = await commentsService.listComments({ ...record, includeDeleted: true });
      expect(withDeleted.map((c) => [c.isDeleted, c.editHistories.length])).toEqual([[true, 0]]);
    } finally {
      await dataSource.getRepository(RecordCommentEntity).delete({ entityId: record.entityId });
    }
  });

  it('P1 Live SQL Transactions: when a later step fails, users, roles and workflows keep nothing', async () => {
    const get = context.moduleFixture.get.bind(context.moduleFixture);
    const tag = `tx${Date.now()}`;
    const password = 'Live-Test-Passw0rd!';
    const newUser = (name: string) => ({
      username: name,
      email: `${name}@example.test`,
      password,
      firstName: 'An',
      lastName: 'Live',
      fullName: 'Live An',
      status: USER_STATUS.ACTIVE,
      roleIds: [],
      organizationUnits: [],
    });
    const failure = new Error('a later step fails');

    // Runs a flow whose given step fails, and expects the flow to report that failure
    const expectToFail = async (step: { mockRestore(): void }, flow: () => Promise<unknown>) => {
      try {
        await expect(flow()).rejects.toBe(failure);
      } finally {
        step.mockRestore();
      }
    };

    const users = dataSource.getRepository(UserEntity);
    const roles = dataSource.getRepository(RoleEntity);
    const workflows = dataSource.getRepository(WorkflowDefinitionEntity);
    try {
      await expectToFail(
        jest.spyOn(get(UserStatusHistoryRepository), 'recordTransition').mockRejectedValue(failure),
        () => get(UsersService).create(newUser(`${tag}_created`)),
      );
      await expectToFail(
        jest.spyOn(get(UserCredentialRepository), 'upsertPasswordHash').mockRejectedValue(failure),
        () => get(AuthService).register(newUser(`${tag}_registered`)),
      );
      await expectToFail(
        jest
          .spyOn(get(RolePermissionRepository), 'replacePermissionsForRole')
          .mockRejectedValue(failure),
        () =>
          get(RolesService).create({ code: tag, name: 'Live role', permissions: ['users.create'] }),
      );
      await expectToFail(
        jest
          .spyOn(get(WorkflowTransitionRepository), 'replaceTransitionsForDefinition')
          .mockRejectedValue(failure),
        () =>
          get(WorkflowsService).createDefinition({
            code: tag,
            name: 'Live workflow',
            targetEntityType: 'general',
            defaultSlaHours: 24,
            warningBeforeMinutes: 120,
          }),
      );
      expect({
        users: await users.countBy({ username: Like(`${tag}%`) }),
        roles: await roles.countBy({ code: tag }),
        workflows: await workflows.countBy({ code: tag.toUpperCase() }),
      }).toEqual({ users: 0, roles: 0, workflows: 0 });

      // An update that fails halfway keeps the old values
      const user = await get(UsersService).create(newUser(`${tag}_updated`));
      await expectToFail(
        jest.spyOn(get(UserProfileRepository), 'upsertByUserId').mockRejectedValue(failure),
        () => get(UsersService).update(user.id, { email: `${tag}_new@example.test` }),
      );
      expect((await get(UsersService).getById(user.id)).email).toBe(user.email);

      // Replacing roles deletes the old ones first: if saving the new ones fails, the old ones stay
      const role = await get(RolesService).create({ code: tag, name: 'Live role' });
      await get(RolesService).replaceUserRoles(user.id, [role.id]);
      const numberTooBigForDatabase = 1e30;
      await expect(
        get(RolesService).replaceUserRoles(user.id, [role.id], numberTooBigForDatabase),
      ).rejects.toThrow();
      const keptRoles = await get(RolesService).findUserRoleLinksByUserIds([user.id]);
      expect(keptRoles.map((link) => link.roleId)).toEqual([role.id]);
      await get(RolesService).replaceUserRoles(user.id, []);
    } finally {
      await users.delete({ username: Like(`${tag}%`) });
      await roles.delete({ code: tag });
      await workflows.delete({ code: tag.toUpperCase() });
    }
  });

  it('P1 Live SQL Roles: many users can receive and change roles at the same time', async () => {
    const rolesService = context.moduleFixture.get(RolesService);
    const userRoles = dataSource.getRepository(UserRoleEntity);
    const code = `par${Date.now()}`;
    const roleIds: number[] = [];
    for (const step of [1, 2, 3]) {
      const role = await rolesService.create({ code: `${code}_${step}`, name: `Live ${step}` });
      roleIds.push(role.id);
    }
    const [lowId, middleId, highId] = roleIds as [number, number, number];
    // Ids above every existing user, so all requests insert into the same free range of the index
    const userIds = Array.from({ length: 20 }, (_, index) => 1_900_000_000 + index);
    const expectAllSaved = async (roleOf: (userId: number) => number) => {
      await Promise.all(userIds.map((id) => rolesService.replaceUserRoles(id, [roleOf(id)])));
      const links = await userRoles.find({
        where: { userId: In(userIds) },
        order: { userId: 'ASC' },
      });
      expect(links.map((link) => link.roleId)).toEqual(userIds.map(roleOf));
    };

    try {
      await expectAllSaved(() => middleId);
      // Neighbours move in opposite directions, so on MySQL they lock each other's range
      await expectAllSaved((userId) => (userId % 2 === 0 ? highId : lowId));
    } finally {
      await userRoles.delete({ userId: In(userIds) });
      await dataSource.getRepository(RoleEntity).delete(roleIds);
    }
  });

  it('P1 Live SQL Users: a refused or half-failed create or update saves nothing, custom fields included', async () => {
    const usersService = context.moduleFixture.get(UsersService);
    const customFieldValues = context.moduleFixture.get(CustomFieldValueRepository);
    const users = dataSource.getRepository(UserEntity);
    const tag = `uf${Date.now()}`;
    const newUser = (name: string) => ({
      username: name,
      email: `${name}@example.test`,
      password: 'Live-Test-Passw0rd!',
      firstName: 'An',
      lastName: 'Live',
      fullName: 'Live An',
      status: USER_STATUS.ACTIVE,
      roleIds: [],
      organizationUnits: [],
      customFields: { employee_level: 'L1' },
    });
    const savedLevels = async (userId: number) => {
      const rows = await customFieldValues.findByEntityAndRecord('users.user', String(userId));
      return rows.filter((r) => r.fieldKey === 'employee_level').map((r) => r.optionCode);
    };
    const failure = new Error('cannot save');
    let userId = 0;

    try {
      // This actor only has access to their own record, so they may not create somebody else
      const limitedActor = {
        id: 999_999,
        roles: [],
        permissions: ['users.create'],
        dataScope: DATA_SCOPE.SELF,
      };
      await expect(
        usersService.create(newUser(`${tag}_refused`), limitedActor.id, limitedActor),
      ).rejects.toThrow('security.dataScopeForbidden');

      const upsertValue = jest.spyOn(customFieldValues, 'upsertValue').mockRejectedValue(failure);
      try {
        await expect(usersService.create(newUser(`${tag}_no_fields`))).rejects.toBe(failure);
      } finally {
        upsertValue.mockRestore();
      }
      expect(await users.countBy({ username: Like(`${tag}%`) })).toBe(0);

      const user = await usersService.create(newUser(`${tag}_ok`));
      userId = user.id;
      expect(user.customFields).toMatchObject({ employee_level: 'L1' });
      expect(await savedLevels(userId)).toEqual(['L1']);

      const newValues = {
        email: `${tag}_new@example.test`,
        customFields: { employee_level: 'L3' },
      };
      for (const step of [
        jest
          .spyOn(context.moduleFixture.get(UserProfileRepository), 'upsertByUserId')
          .mockRejectedValue(failure),
        jest.spyOn(customFieldValues, 'upsertValue').mockRejectedValue(failure),
      ]) {
        try {
          await expect(usersService.update(userId, newValues)).rejects.toBe(failure);
        } finally {
          step.mockRestore();
        }
        const unchanged = await usersService.getById(userId);
        expect(unchanged.email).toBe(user.email);
        expect(unchanged.customFields).toMatchObject({ employee_level: 'L1' });
        expect(await savedLevels(userId)).toEqual(['L1']);
      }

      const updated = await usersService.update(userId, newValues);
      expect(updated).toMatchObject({
        email: newValues.email,
        customFields: { employee_level: 'L3' },
      });
      expect(await savedLevels(userId)).toEqual(['L3']);
    } finally {
      await users.delete({ username: Like(`${tag}%`) });
      await customFieldValues.repository.delete({
        entityCode: 'users.user',
        recordId: String(userId),
      });
    }
  });

  it('P1 Live Sample CRUD Module: the module copied by module:create works over HTTP on a real table', async () => {
    const tokenService = context.moduleFixture.get(TokenService);
    const recordAudit = jest.spyOn(context.moduleFixture.get(AuditLogService), 'record');
    const signIn = async (permissions: string[]) => {
      const token = await tokenService.signAccessToken({ sub: 1, roles: [], permissions });
      return { authorization: `Bearer ${token}` };
    };
    const reader = await signIn(['sample-orders.read']);
    const editor = await signIn(
      ['read', 'create', 'update', 'delete'].map((action) => `sample-orders.${action}`),
    );
    const call = (
      method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
      path: string,
      payload?: unknown,
      headers = editor,
    ) =>
      context.injectJson<Record<string, unknown> & Array<Record<string, unknown>>>({
        method,
        url: `/sample-orders${path}`,
        headers,
        ...(payload === undefined ? {} : { payload }),
      });

    const migration = new CreateSampleOrdersTable1700000000000();
    const queryRunner = dataSource.createQueryRunner();
    try {
      await migration.up(queryRunner);

      const created = await call('POST', '', { title: ' Bàn phím ' });
      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({ title: 'Bàn phím', description: null });
      const id = Number(created.body.data['id']);
      await call('POST', '', { title: 'Chuột', description: 'Không dây' });

      expect((await call('POST', '', { title: 'Loa' }, reader)).status).toBe(403);
      expect((await call('POST', '', { title: '' })).status).toBe(400);

      const page = await call('GET', '?limit=1');
      expect(page.body.data.map((item) => item['title'])).toEqual(['Chuột']);
      expect(page.body.meta).toMatchObject({ total: 2 });
      const found = await call('GET', '?search=phím', undefined, reader);
      expect(found.body.data.map((item) => item['id'])).toEqual([id]);

      const updated = await call('PATCH', `/${id}`, { description: 'Có đèn' });
      expect(updated.body.data).toMatchObject({ title: 'Bàn phím', description: 'Có đèn' });
      expect((await call('GET', `/${id}`)).body.data).toMatchObject({ description: 'Có đèn' });

      expect((await call('DELETE', `/${id}`)).body.data).toEqual({ deleted: true, id });
      const missing = await call('GET', `/${id}`);
      expect(missing.status).toBe(404);
      expect(missing.body.error?.message).toBe('Không tìm thấy bản ghi');

      const auditActions = recordAudit.mock.calls
        .map(([entry]) => entry)
        .filter((entry) => entry.module === 'sample-orders' && entry.resourceId === id)
        .map((entry) => entry.action);
      expect(auditActions).toEqual([
        'sample-orders.create',
        'sample-orders.update',
        'sample-orders.delete',
      ]);
    } finally {
      recordAudit.mockRestore();
      await migration.down(queryRunner);
      await queryRunner.release();
    }
  });

  it('P1 Live SQL Reconciliation: a job, its run, the difference found and the repair are all saved', async () => {
    const tokenService = context.moduleFixture.get(TokenService);
    const signIn = async (userId: number) => {
      const permissions = [
        'reconciliation.read',
        'reconciliation.job.manage',
        'reconciliation.run.execute',
        'reconciliation.repair.propose',
        'reconciliation.repair.approve',
        'reconciliation.repair.execute',
      ];
      const token = await tokenService.signAccessToken({ sub: userId, roles: [], permissions });
      return { authorization: `Bearer ${token}` };
    };
    const [proposer, approver] = [await signIn(1), await signIn(2)];
    const post = async (path: string, payload: unknown, headers = proposer) => {
      const response = await context.injectJson<Record<string, unknown>>({
        method: 'POST',
        url: `/reconciliation${path}`,
        headers,
        payload,
      });
      expect(response).toMatchObject({ status: 201 });
      return response.body.data;
    };

    const jobCode = `live-${Date.now()}`;
    const job = await post('/jobs', { jobCode, name: 'Live job', adapterCode: 'generic-dataset' });
    const run = await post(`/jobs/${String(job['id'])}/run`, {
      internalRecords: [{ recordKey: 'ORDER-1', status: 'PAID', amount: 250 }],
      externalRecords: [{ recordKey: 'ORDER-1', status: 'PAID', amount: 100 }],
    });
    const differences = await context.injectJson<Array<Record<string, unknown>>>({
      method: 'GET',
      url: `/reconciliation/discrepancies?runId=${String(run['id'])}`,
      headers: proposer,
    });
    expect(differences.body.data).toMatchObject([{ recordKey: 'ORDER-1' }]);

    const repair = await post('/repairs', {
      discrepancyId: differences.body.data[0]?.['id'],
      handlerCode: 'generic-dataset-repair',
      payload: { syncFromExternal: true },
      reason: 'Take the amount from the bank statement',
    });
    await post(`/repairs/${String(repair['id'])}/approve`, { note: 'Checked' }, approver);
    const applied = await post(`/repairs/${String(repair['id'])}/apply`, {});
    expect(applied).toMatchObject({
      beforeSnapshot: { amount: 250 },
      afterSnapshot: { amount: 100 },
    });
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
