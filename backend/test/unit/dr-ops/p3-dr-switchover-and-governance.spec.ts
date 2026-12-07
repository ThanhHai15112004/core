import { createHmac } from 'node:crypto';
import * as http from 'node:http';
import type * as net from 'node:net';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { CoreConfigService } from '@packages/config/index.js';
import { BaseHttpClientProvider } from '@packages/http-client/index.js';
import { DataGovernanceHookRegistry } from '@packages/kernel/index.js';
import { PersonalDataContributorsService } from '../../../src/modules/data-governance/services/personal-data-contributors.service.js';
import type { DrProfileEntity } from '../../../src/modules/dr-ops/entities/dr-profile.entity.js';
import type { DrSwitchExecutionEntity } from '../../../src/modules/dr-ops/entities/dr-switch-execution.entity.js';
import {
  DR_CHECKLIST_STEP_STATUS,
  DR_OPERATIONAL_STATE,
  DR_SITE_ROLE,
  DR_SWITCH_DIRECTION,
  DR_SWITCH_MODE,
  DR_SWITCH_STATUS,
  DR_TOPOLOGY_MODE,
} from '../../../src/modules/dr-ops/enum/dr-ops.enum.js';
import { DrSwitchGuardException } from '../../../src/modules/dr-ops/exceptions/dr-ops.exceptions.js';
import { DrSwitchoverService } from '../../../src/modules/dr-ops/services/dr-switchover.service.js';

interface RecordedReq {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}

async function startMockServer(
  handler: (req: RecordedReq, res: http.ServerResponse) => void,
): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      handler(
        {
          method: req.method ?? 'GET',
          url: req.url ?? '/',
          headers: req.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        },
        res,
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as net.AddressInfo;
  return {
    url: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function createSwitchHarness(
  drOverrides: Record<string, unknown>,
  profileOverrides?: Partial<DrProfileEntity>,
) {
  const baseCfg = new CoreConfigService();
  const cfg = {
    ...baseCfg,
    dr: {
      ...baseCfg.dr,
      enabled: true,
      liveSwitchEnabled: true,
      ...drOverrides,
    },
  } as CoreConfigService;

  const profile = {
    id: 1,
    code: 'DEFAULT',
    isEnabled: true,
    topologyMode: DR_TOPOLOGY_MODE.WARM_STANDBY,
    rpoTargetSeconds: 900,
    rtoTargetSeconds: 1800,
    activeSite: DR_SITE_ROLE.PRIMARY,
    operationalState: DR_OPERATIONAL_STATE.NORMAL,
    ...profileOverrides,
  } as DrProfileEntity;

  let savedSwitch: DrSwitchExecutionEntity | null = null;
  const service = new DrSwitchoverService(
    cfg,
    { getOrCreateDefaultProfile: async () => profile } as never,
    { isDatabaseReady: () => true, saveEntity: async (p: DrProfileEntity) => p } as never,
    {
      findActiveInProgress: async () => null,
      findByIdSafe: async () => savedSwitch,
      saveEntity: async (partial: Partial<DrSwitchExecutionEntity>) => {
        const now = new Date();
        savedSwitch = {
          id: 100,
          version: 1,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          ...(savedSwitch ?? {}),
          ...partial,
        } as DrSwitchExecutionEntity;
        return savedSwitch;
      },
    } as never,
    { publishEvent: async () => true } as never,
    undefined,
    new BaseHttpClientProvider(),
  );

  return { service, profile, getSavedSwitch: () => savedSwitch };
}

describe('P3 Upgrades: DR LIVE Webhook/DNS Cutover & Data Governance Retention Executors', () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it('13.7.5/13.7.6 — Blocks LIVE switchover when target site health guard fails, then succeeds with signed webhook + Cloudflare DNS cutover', async () => {
    let targetHealthy = false;
    const calls: RecordedReq[] = [];
    const secret = 'p3-hmac-secret';

    const srv = await startMockServer((req, res) => {
      calls.push(req);
      if (req.url === '/health/ready') {
        res.writeHead(targetHealthy ? 200 : 503, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ready: targetHealthy }));
        return;
      }
      if (req.url === '/webhook') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      if (req.url === '/zones/z1/dns_records/r1' && req.method === 'PATCH') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
        return;
      }
      res.writeHead(404);
      res.end();
    });
    cleanups.push(srv.close);

    const { service, profile, getSavedSwitch } = createSwitchHarness(
      {
        requireTargetHealthBeforeSwitch: true,
        switchWebhookUrl: `${srv.url}/webhook`,
        switchWebhookSecret: secret,
        dns: {
          provider: 'cloudflare',
          apiBaseUrl: srv.url,
          apiTokenSecret: 'cf-token-123',
          zoneId: 'z1',
          recordId: 'r1',
          recordName: 'app.example.invalid',
          recordType: 'CNAME',
          ttl: 60,
          proxied: false,
          primaryTarget: 'primary.example.invalid',
          drTarget: 'dr.example.invalid',
        },
      },
      { drEndpoint: srv.url, primaryEndpoint: srv.url },
    );

    const initiated = await service.initiateSwitch({
      direction: DR_SWITCH_DIRECTION.FAILOVER,
      mode: DR_SWITCH_MODE.LIVE,
      reason: 'Primary DC power outage',
      confirm: 'FAILOVER',
      actorName: 'sre-lead',
    });
    for (const step of initiated.checklist) {
      if (step.required) {
        await service.updateChecklistStep(initiated.id, step.stepKey, {
          status: DR_CHECKLIST_STEP_STATUS.COMPLETED,
          actorName: 'sre-lead',
        });
      }
    }

    // 1. Target site unhealthy (503) -> blocks LIVE cutover before touching webhook/DNS
    await expect(
      service.completeSwitch(initiated.id, { confirm: 'FAILOVER', actorName: 'sre-lead' }),
    ).rejects.toThrow(DrSwitchGuardException);
    expect(calls.some((c) => c.url === '/webhook')).toBe(false);
    expect(calls.some((c) => c.url.includes('/dns_records/'))).toBe(false);

    // 2. Target site becomes healthy -> executes health probe + signed webhook + Cloudflare DNS PATCH
    targetHealthy = true;
    const completed = await service.completeSwitch(initiated.id, {
      confirm: 'FAILOVER',
      actorName: 'sre-lead',
    });
    expect(completed.status).toBe(DR_SWITCH_STATUS.COMPLETED);
    expect(profile.activeSite).toBe(DR_SITE_ROLE.DR);

    const hookReq = calls.find((c) => c.url === '/webhook');
    expect(hookReq).toBeDefined();
    const expectedLegacySig = `sha256=${createHmac('sha256', secret).update(hookReq!.body).digest('hex')}`;
    expect(hookReq!.headers['x-dr-signature']).toBe(expectedLegacySig);
    const ts = String(hookReq!.headers['x-dr-timestamp']);
    const expectedV2Sig = `t=${ts},v1=${createHmac('sha256', secret).update(`${ts}.${hookReq!.body}`).digest('hex')}`;
    expect(hookReq!.headers['x-dr-signature-v2']).toBe(expectedV2Sig);

    const dnsReq = calls.find((c) => c.url === '/zones/z1/dns_records/r1');
    expect(dnsReq).toBeDefined();
    expect(JSON.parse(dnsReq!.body)).toMatchObject({
      content: 'dr.example.invalid',
      type: 'CNAME',
    });

    const meta = JSON.parse(getSavedSwitch()!.metadataJson ?? '{}') as {
      liveCutoverEvidence?: {
        dnsCutover?: { executed: boolean; targetValue: string };
        webhookDelivery?: { dispatched: boolean };
      };
    };
    expect(meta.liveCutoverEvidence?.webhookDelivery?.dispatched).toBe(true);
    expect(meta.liveCutoverEvidence?.dnsCutover?.targetValue).toBe('dr.example.invalid');
  });

  it('13.7.6 — LIVE FAILBACK routes DNS back to primaryTarget via generic DNS webhook and rejects Cloudflare success=false', async () => {
    let failCloudflare = false;
    const dnsCalls: RecordedReq[] = [];
    const srv = await startMockServer((req, res) => {
      dnsCalls.push(req);
      if (req.url === '/dns-hook') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ updated: true }));
        return;
      }
      if (req.url === '/zones/z1/dns_records/r1') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify(
            failCloudflare ? { success: false, errors: [{ code: 9109 }] } : { success: true },
          ),
        );
        return;
      }
      res.writeHead(200);
      res.end('ok');
    });
    cleanups.push(srv.close);

    // 1. LIVE FAILBACK via generic DNS webhook -> routes to primaryTarget
    const fb = createSwitchHarness(
      {
        switchWebhookUrl: '',
        requireTargetHealthBeforeSwitch: false,
        dns: {
          provider: 'webhook',
          apiBaseUrl: `${srv.url}/dns-hook`,
          apiTokenSecret: 'dns-hook-tok',
          zoneId: '',
          recordId: '',
          recordName: 'app.example.invalid',
          recordType: 'A',
          ttl: 60,
          proxied: false,
          primaryTarget: '10.10.1.10',
          drTarget: '10.20.2.20',
        },
      },
      { activeSite: DR_SITE_ROLE.DR, operationalState: DR_OPERATIONAL_STATE.RUNNING_ON_DR },
    );

    const started = await fb.service.initiateSwitch({
      direction: DR_SWITCH_DIRECTION.FAILBACK,
      mode: DR_SWITCH_MODE.LIVE,
      reason: 'Primary DC recovered and synced',
      confirm: 'FAILBACK',
      actorName: 'sre-lead',
    });
    for (const step of started.checklist) {
      if (step.required) {
        await fb.service.updateChecklistStep(started.id, step.stepKey, {
          status: DR_CHECKLIST_STEP_STATUS.COMPLETED,
          actorName: 'sre-lead',
        });
      }
    }
    const done = await fb.service.completeSwitch(started.id, {
      confirm: 'FAILBACK',
      actorName: 'sre-lead',
    });
    expect(done.status).toBe(DR_SWITCH_STATUS.COMPLETED);
    expect(fb.profile.activeSite).toBe(DR_SITE_ROLE.PRIMARY);
    expect(JSON.parse(dnsCalls[0]!.body)).toMatchObject({
      direction: 'FAILBACK',
      targetValue: '10.10.1.10',
    });

    // 2. Cloudflare success=false fails guard cleanly
    failCloudflare = true;
    const cfFail = createSwitchHarness({
      switchWebhookUrl: '',
      requireTargetHealthBeforeSwitch: false,
      dns: {
        provider: 'cloudflare',
        apiBaseUrl: srv.url,
        apiTokenSecret: 'cf-tok',
        zoneId: 'z1',
        recordId: 'r1',
        recordName: 'app.example.invalid',
        recordType: 'CNAME',
        ttl: 60,
        proxied: false,
        primaryTarget: 'p.invalid',
        drTarget: 'd.invalid',
      },
    });
    const cfInit = await cfFail.service.initiateSwitch({
      direction: DR_SWITCH_DIRECTION.FAILOVER,
      mode: DR_SWITCH_MODE.LIVE,
      reason: 'Test CF rejection',
      confirm: 'FAILOVER',
      actorName: 'sre-lead',
    });
    for (const step of cfInit.checklist) {
      if (step.required) {
        await cfFail.service.updateChecklistStep(cfInit.id, step.stepKey, {
          status: DR_CHECKLIST_STEP_STATUS.COMPLETED,
          actorName: 'sre-lead',
        });
      }
    }
    await expect(
      cfFail.service.completeSwitch(cfInit.id, { confirm: 'FAILOVER', actorName: 'sre-lead' }),
    ).rejects.toThrow(DrSwitchGuardException);
  });

  it('14.5.3 — PersonalDataContributorsService registers real retention executors for files.records, audit.logs, and auth.sessions', async () => {
    const hookRegistry = new DataGovernanceHookRegistry();
    const purgeSpy = jest.fn(async () => ({ purgedCount: 2, purgedIds: [1, 2] }));
    const cleanupSpy = jest.fn(async () => ({
      retentionDays: 30,
      action: 'trash' as const,
      cleanedCount: 3,
      cleanedIds: [3, 4, 5],
    }));

    const svc = new PersonalDataContributorsService(
      {
        contributorKey: 'privacy.consents',
        moduleName: 'data-governance',
        dataTypeCode: 'privacy.consents',
        defaultClassification: 'CONFIDENTIAL',
        collectPersonalData: async () => ({
          moduleName: 'data-governance',
          dataTypeCode: 'privacy.consents',
          classificationLevel: 'CONFIDENTIAL',
          recordCount: 0,
          records: [],
        }),
        executeRetention: async () => ({
          dataTypeCode: 'privacy.consents',
          scannedCount: 0,
          affectedCount: 0,
          skippedLegalHoldCount: 0,
          actionApplied: 'NONE',
        }),
      } as never,
      undefined,
      {
        listUserSessions: async () => [],
        listUserLoginHistory: async () => [],
        revokeAllUserSessions: async () => 0,
      } as never,
      {
        listAuditLogs: async () => ({
          data: [{ id: 1, createdAt: '2020-01-01T00:00:00.000Z' }],
          meta: { totalItems: 1 },
        }),
      } as never,
      undefined,
      undefined,
      hookRegistry,
      {
        purgeExpiredTrash: purgeSpy,
        cleanupUnusedFiles: cleanupSpy,
      } as never,
    );

    svc.registerBuiltinContributorsAndRetention();

    const filesExec = hookRegistry.getRetentionExecutor('files.records');
    const auditExec = hookRegistry.getRetentionExecutor('audit.logs');
    const sessionsExec = hookRegistry.getRetentionExecutor('auth.sessions');

    expect(filesExec).toBeDefined();
    expect(auditExec).toBeDefined();
    expect(sessionsExec).toBeDefined();

    const commonInput = {
      policyCode: 'RET-1',
      dataTypeCode: 'files.records',
      retentionDays: 30,
      cutoffDate: new Date(Date.now() - 30 * 86_400_000),
      retentionAction: 'ARCHIVE' as const,
      dryRun: false,
      isUserUnderLegalHold: async () => false,
      isResourceUnderLegalHold: async () => false,
    };

    const filesRes = await filesExec!.executeRetention(commonInput);
    expect(purgeSpy).toHaveBeenCalledTimes(1);
    expect(cleanupSpy).toHaveBeenCalledTimes(1);
    expect(filesRes.affectedCount).toBe(5);

    const auditRes = await auditExec!.executeRetention({
      ...commonInput,
      dataTypeCode: 'audit.logs',
    });
    expect(auditRes.affectedCount).toBe(0);
    expect(auditRes.skippedLegalHoldCount).toBe(1);
    expect(auditRes.actionApplied).toBe('RETAINED_IMMUTABLE_AUDIT');

    const sessionsRes = await sessionsExec!.executeRetention({
      ...commonInput,
      dataTypeCode: 'auth.sessions',
    });
    expect(sessionsRes.actionApplied).toBe('SESSION_TTL_POLICY_ENFORCED');
  });
});
