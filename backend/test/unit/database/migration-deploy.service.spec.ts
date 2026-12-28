import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { CoreConfigService } from '@packages/config/index.js';
import {
  DatabaseOperationError,
  type DatabaseConnectionService,
  type DatabaseOperationsService,
  type MigrationPreflightReport,
  type MigrationPreflightService,
  type PostMigrationVerifierService,
} from '@packages/database/index.js';
import type { AuditLogService } from '@packages/security/index.js';
import type { IBackupOpsPublicService } from '@modules/backup-ops/contracts/index.js';
import { MigrationDeployService } from '@modules/database-ops/index.js';
import { applyTestEnv } from '../../fixtures/env.fixture.js';

type RolloutRepoParam = ConstructorParameters<typeof MigrationDeployService>[5];

function createPreflightReport(
  overrides: Partial<MigrationPreflightReport> = {},
): MigrationPreflightReport {
  return {
    checkedAt: new Date().toISOString(),
    mode: 'online',
    passed: true,
    strictPassed: true,
    overallRiskLevel: 'LOW',
    requiresBackup: false,
    totalMigrations: 1,
    appliedCount: 0,
    pendingCount: 1,
    errorCount: 0,
    warningCount: 0,
    items: [
      {
        name: 'AddCol1764400000000',
        timestamp: 1764400000000,
        status: 'pending',
        phase: 'expand',
        riskLevel: overrides.overallRiskLevel ?? 'LOW',
        requiresBackup: overrides.requiresBackup ?? false,
        checksum: 'abc123',
        dependsOn: [],
        findings: [],
      },
    ],
    findings: [],
    ...overrides,
  };
}

describe('MigrationDeployService', () => {
  let config: CoreConfigService;

  beforeEach(() => {
    applyTestEnv({
      NODE_ENV: 'production',
      STORAGE_DRIVER: 's3',
      OPS_DATABASE_MIGRATIONS_ENABLED: 'true',
      DB_MIGRATION_REQUIRE_APPROVAL_IN_PROD: 'true',
    });
    config = new CoreConfigService();
  });

  function buildService(opts: {
    report: MigrationPreflightReport;
    backupOverview?: Awaited<ReturnType<IBackupOpsPublicService['getOverview']>>;
    autoBackupSuccess?: boolean;
  }) {
    const savedRollouts: Record<string, unknown>[] = [];
    const connection = {
      connected: () => ({ options: { type: 'postgres' } }),
      getStatus: () => ({ state: 'connected' }),
    } as unknown as DatabaseConnectionService;

    const operations = {
      runMigrations: jest.fn(async () => ({
        at: new Date().toISOString(),
        status: 'completed' as const,
        executed: ['AddCol1764400000000'],
        error: null,
        durationMs: 42,
        metrics: [
          {
            name: 'AddCol1764400000000',
            checksum: 'abc123',
            durationMs: 42,
            lockTimeoutMs: 5000,
            statementTimeoutMs: 60000,
            exceededLockWarn: false,
          },
        ],
        maxMigrationDurationMs: 42,
        checksums: { AddCol1764400000000: 'abc123' },
      })),
    } as unknown as DatabaseOperationsService;

    const preflight = {
      analyze: jest.fn(async () => opts.report),
    } as unknown as MigrationPreflightService;

    const verifier = {
      verify: jest.fn(async () => ({
        checkedAt: new Date().toISOString(),
        passed: true,
        durationMs: 12,
        schema: {
          passed: true,
          pendingCount: 0,
          tamperedCount: 0,
          invalidIndexes: [],
          missingTables: [],
        },
        data: { passed: true, totalChecks: 1, failedChecks: 0 },
        health: {
          passed: true,
          dbOk: true,
          dbLatencyMs: 3,
          appHealthChecked: false,
          appHealthOk: null,
          appHealthUrl: null,
        },
        checks: [],
      })),
    } as unknown as PostMigrationVerifierService;

    const rolloutRepo = {
      findLatestChecksumMap: async () => ({}),
      saveSafe: jest.fn(async (data: Record<string, unknown>) => {
        savedRollouts.push(data);
        return { id: 1, ...data };
      }),
      listRecent: async () => [],
    } as unknown as RolloutRepoParam;

    const backupOps = {
      getOverview: jest.fn(
        async () =>
          opts.backupOverview ?? {
            latestDatabaseBackup: null,
          },
      ),
      runBackup: jest.fn(async () => ({
        id: 99,
        backupCode: 'BKP-DB-99',
        status: 'SUCCESS',
        verifyStatus: 'PENDING',
        startedAt: new Date().toISOString(),
      })),
      verifyBackupRecord: jest.fn(async () => ({
        passed: opts.autoBackupSuccess ?? true,
        summary: 'Restore drill ok',
      })),
    } as unknown as IBackupOpsPublicService;

    const auditLog = { record: jest.fn(async () => undefined) } as unknown as AuditLogService;

    const service = new MigrationDeployService(
      config,
      connection,
      operations,
      preflight,
      verifier,
      rolloutRepo,
      backupOps,
      auditLog,
    );

    return { service, operations, verifier, rolloutRepo, backupOps, savedRollouts, auditLog };
  }

  it('requires approvedBy on production before deploying pending migrations', async () => {
    const { service } = buildService({ report: createPreflightReport() });
    await expect(service.deployMigrations({ releaseVersion: '2.0.0' })).rejects.toThrow();
  });

  it('blocks high-risk migrations when no verified recent backup exists, and succeeds when autoBackup=true', async () => {
    const riskyReport = createPreflightReport({
      overallRiskLevel: 'HIGH',
      requiresBackup: true,
    });

    const blocked = buildService({ report: riskyReport });
    await expect(
      blocked.service.deployMigrations({
        releaseVersion: '2.0.0',
        approvedBy: 'release-manager',
      }),
    ).rejects.toThrow();

    const withAutoBackup = buildService({ report: riskyReport, autoBackupSuccess: true });
    const res = await withAutoBackup.service.deployMigrations({
      releaseVersion: '2.0.0',
      approvedBy: 'release-manager',
      approvalTicket: 'CHG-404',
      autoBackup: true,
    });

    expect(res.status).toBe('SUCCESS');
    expect(res.backupRecordId).toBe(99);
    expect(res.backupCode).toBe('BKP-DB-99');
    expect(res.backupVerified).toBe(true);
    expect(res.approvedBy).toBe('release-manager');
    expect(res.postCheck?.passed).toBe(true);
    expect(withAutoBackup.savedRollouts.length).toBeGreaterThanOrEqual(2);
  });

  it('blocks breaking DDL when allowBreaking is false', async () => {
    const breakingReport = createPreflightReport({
      passed: false,
      overallRiskLevel: 'CRITICAL',
      requiresBackup: false,
      findings: [
        {
          code: 'EXPAND_CONTRACT_VIOLATION',
          severity: 'error',
          category: 'expand_contract',
          migrationName: 'DropCol1764400000000',
          message: 'DROP COLUMN without phase=contract',
        },
      ],
    });
    const { service } = buildService({ report: breakingReport });
    await expect(
      service.deployMigrations({
        releaseVersion: '2.0.0',
        approvedBy: 'release-manager',
      }),
    ).rejects.toThrow();
  });

  it('saves RUNNING before the migration starts, then FAILED when it breaks', async () => {
    const approved = { releaseVersion: '2.0.0', approvedBy: 'release-manager' };

    const busy = buildService({ report: createPreflightReport() });
    jest
      .mocked(busy.operations.runMigrations)
      .mockRejectedValueOnce(new DatabaseOperationError('BUSY', 'another run holds the lock'));
    await expect(busy.service.deployMigrations(approved)).rejects.toThrow('database.error.BUSY');
    expect(busy.savedRollouts).toMatchObject([
      { status: 'RUNNING', releaseVersion: '2.0.0' },
      { status: 'FAILED', errorMessage: 'another run holds the lock' },
    ]);

    const failed = buildService({ report: createPreflightReport() });
    jest.mocked(failed.operations.runMigrations).mockResolvedValueOnce({
      at: new Date().toISOString(),
      status: 'failed',
      executed: [],
      error: 'lock timeout',
      durationMs: 5,
    });
    expect(await failed.service.deployMigrations(approved)).toMatchObject({
      status: 'FAILED',
      errorMessage: 'lock timeout',
      postCheck: null,
    });
    expect(failed.savedRollouts.map((r) => r['status'])).toEqual(['RUNNING', 'FAILED']);
    expect(failed.verifier.verify).not.toHaveBeenCalled();
  });

  it('ends as POST_CHECK_FAILED with an audit entry when the check after the migration breaks', async () => {
    const { service, verifier, savedRollouts, auditLog } = buildService({
      report: createPreflightReport(),
    });
    jest.mocked(verifier.verify).mockRejectedValueOnce(new Error('connection lost'));
    const errorMessage = 'Post-migration verification could not run: connection lost';

    expect(await service.deployMigrations({ approvedBy: 'release-manager' })).toMatchObject({
      status: 'POST_CHECK_FAILED',
      errorMessage,
      postCheck: null,
      executedMigrations: [{ name: 'AddCol1764400000000' }],
    });
    expect(savedRollouts).toMatchObject([
      { status: 'RUNNING' },
      { status: 'POST_CHECK_FAILED', errorMessage, postCheckReportJson: null },
    ]);
    expect(auditLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'MIGRATION_POST_CHECK_FAILED',
        afterData: expect.objectContaining({ succeeded: false, error: errorMessage }),
      }),
    );
  });

  it('dry run checks everything but neither saves nor runs anything', async () => {
    const dryRun = buildService({ report: createPreflightReport() });
    const res = await dryRun.service.deployMigrations({ approvedBy: 'me', dryRun: true });
    expect(res).toMatchObject({ status: 'DRY_RUN_READY', dryRun: true, phase: 'expand' });
    expect(dryRun.savedRollouts).toEqual([]);
    expect(dryRun.operations.runMigrations).not.toHaveBeenCalled();
  });

  it('reports preflight, backup readiness, post-migration check and history', async () => {
    const latestDatabaseBackup = {
      id: 7,
      backupCode: 'BKP-DB-7',
      status: 'SUCCESS',
      verifyStatus: 'PASSED',
      startedAt: new Date().toISOString(),
    };
    const { service, rolloutRepo } = buildService({
      report: createPreflightReport({ requiresBackup: true }),
      backupOverview: { latestDatabaseBackup } as never,
    });

    expect(await service.runPreflight()).toMatchObject({
      report: { requiresBackup: true },
      backupReadiness: { required: true, satisfied: true, latestBackupCode: 'BKP-DB-7' },
      environment: 'production',
      approvalRequiredInProd: true,
    });
    const noBackup = buildService({ report: createPreflightReport() }).service;
    expect(await noBackup.evaluateBackupReadiness(true)).toMatchObject({ satisfied: false });
    expect(await noBackup.evaluateBackupReadiness(false)).toMatchObject({ satisfied: true });

    expect((await service.verifyPostMigration()).passed).toBe(true);

    jest.spyOn(rolloutRepo, 'listRecent').mockResolvedValueOnce([
      {
        rolloutCode: 'mig-1',
        executedMigrationsJson: '[{"name":"AddCol1764400000000"}]',
        preflightReportJson: '{"passed":true}',
        postCheckReportJson: null,
        startedAt: new Date('2026-11-25T00:00:00Z'),
        finishedAt: null,
      },
    ] as never);
    expect(await service.listRolloutHistory()).toMatchObject([
      {
        rolloutCode: 'mig-1',
        executedMigrations: [{ name: 'AddCol1764400000000' }],
        preflightSummary: { passed: true },
        postCheckSummary: null,
        startedAt: '2026-11-25T00:00:00.000Z',
      },
    ]);
  });
});
