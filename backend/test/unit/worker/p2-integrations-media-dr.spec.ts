import { generateKeyPairSync } from 'node:crypto';
import * as http from 'node:http';
import * as net from 'node:net';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import {
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import sharp from 'sharp';
import { CoreConfigService } from '@packages/config/index.js';
import {
  CircuitBreakerRegistry,
  HttpClientMetricsService,
  HttpServiceRegistry,
  RetryStormMonitor,
} from '@packages/http-client/index.js';
import {
  DataGovernanceHookRegistry,
  DomainEventBusService,
  ExportRegistryService,
  PROVIDER_TYPE,
  ProviderRegistryService,
  SearchRegistryService,
  buildMinimalTabularPdfBuffer,
  buildXlsxBuffer,
  defaultFeatureFlagRegistry,
  parseXlsxToMatrix,
} from '@packages/kernel/index.js';
import { SystemProcessor } from '../../../src/apps/worker/processors/system/system.processor.js';
import {
  GoogleCalendarProviderAdapter,
  MicrosoftCalendarProviderAdapter,
} from '../../../src/modules/calendar/adapters/calendar-provider.adapters.js';
import { CALENDAR_FEATURE_FLAGS } from '../../../src/modules/calendar/enum/calendar.enum.js';
import {
  DR_DRILL_STATUS,
  DR_DRILL_TYPE,
  DR_OPERATIONAL_STATE,
  DR_RECONCILE_STATUS,
  DR_SITE_ROLE,
  DR_SYNC_SCOPE,
  DR_TOPOLOGY_MODE,
} from '../../../src/modules/dr-ops/enum/dr-ops.enum.js';
import { DrDrillService } from '../../../src/modules/dr-ops/services/dr-drill.service.js';
import { DrReconciliationService } from '../../../src/modules/dr-ops/services/dr-reconciliation.service.js';
import { DrSyncService } from '../../../src/modules/dr-ops/services/dr-sync.service.js';
import { ExportsService } from '../../../src/modules/exports/services/exports.service.js';
import { FILE_STATUS } from '../../../src/modules/files/contracts/index.js';
import { EICAR_SIGNATURE } from '../../../src/modules/files/enum/files.enum.js';
import {
  scanBufferForMalware,
  scanBufferWithClamAv,
} from '../../../src/modules/files/helpers/file-security-scanner.helper.js';
import { uploadSingleFile } from '../../../src/modules/files/helpers/file-upload-orchestrator.helper.js';
import {
  encodeRawPng,
  processAndOptimizeImageBufferAsync,
  tryResizeSimplePng,
} from '../../../src/modules/files/helpers/image-processor.helper.js';
import { FileValidationService } from '../../../src/modules/files/services/file-validation.service.js';
import { HttpClientOpsService } from '../../../src/modules/http-client-ops/services/http-client-ops.service.js';
import {
  EmailChannelProviderAdapter,
  PushChannelProviderAdapter,
  SmsChannelProviderAdapter,
} from '../../../src/modules/notification-delivery/adapters/notification-channel.adapters.js';
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_ERROR_TYPE,
  NOTIFICATION_SUPPRESSION_REASON,
} from '../../../src/modules/notification-delivery/enum/notification-delivery.enum.js';
import { ProviderHealthTelemetryService } from '../../../src/modules/provider-registry/services/provider-health-telemetry.service.js';
import { HttpExternalSearchEngineClient } from '../../../src/modules/search/adapters/http-external-search.client.js';
import { NOTIFICATION_DOCUMENT_FORMAT } from '../../../src/modules/templates/enum/templates.enum.js';
import { buildRenderedDocumentPayload } from '../../../src/modules/templates/helpers/notification-template.helper.js';

interface RecordedHttpReq {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}

async function startLocalHttpServer(
  handler: (req: RecordedHttpReq, res: http.ServerResponse) => void,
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

async function startLocalSmtpServer(options: { rejectRcpt550?: boolean } = {}): Promise<{
  port: number;
  commands: string[];
  receivedData: string[];
  close: () => Promise<void>;
}> {
  const commands: string[] = [];
  const receivedData: string[] = [];
  const server = net.createServer((socket) => {
    let inData = false;
    let dataBuf = '';
    let lineBuf = '';
    socket.write('220 mock-smtp.local ESMTP ready\r\n');
    socket.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (inData) {
        dataBuf += text;
        if (dataBuf.includes('\r\n.\r\n')) {
          inData = false;
          receivedData.push(dataBuf.split('\r\n.\r\n')[0] ?? '');
          dataBuf = '';
          socket.write('250 2.0.0 OK queued\r\n');
        }
        return;
      }
      lineBuf += text;
      let idx = lineBuf.indexOf('\r\n');
      while (idx !== -1) {
        const cmd = lineBuf.slice(0, idx);
        lineBuf = lineBuf.slice(idx + 2);
        commands.push(cmd);
        const upper = cmd.toUpperCase();
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-mock-smtp.local\r\n250 AUTH PLAIN LOGIN\r\n');
        } else if (upper.startsWith('AUTH PLAIN')) {
          socket.write('235 2.7.0 Authentication successful\r\n');
        } else if (upper.startsWith('MAIL FROM')) {
          socket.write('250 2.1.0 OK\r\n');
        } else if (upper.startsWith('RCPT TO')) {
          if (options.rejectRcpt550) {
            socket.write('550 5.1.1 User unknown\r\n');
          } else {
            socket.write('250 2.1.5 OK\r\n');
          }
        } else if (upper === 'DATA') {
          inData = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'NOOP') {
          socket.write('250 OK\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 OK\r\n');
        }
        idx = lineBuf.indexOf('\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as net.AddressInfo;
  return {
    port: addr.port,
    commands,
    receivedData,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function startLocalClamAvServer(
  verdict: 'OK' | 'FOUND',
): Promise<{ port: number; receivedBytes: number; close: () => Promise<void> }> {
  let receivedBytes = 0;
  const server = net.createServer((socket) => {
    let raw = Buffer.alloc(0);
    let parsedHeader = false;
    socket.on('data', (chunk) => {
      raw = Buffer.concat([raw, chunk]);
      if (!parsedHeader) {
        const nul = raw.indexOf(0);
        if (nul === -1) return;
        const cmd = raw.subarray(0, nul).toString('ascii');
        if (cmd !== 'zINSTREAM') {
          socket.end('stream: UNKNOWN COMMAND ERROR\0');
          return;
        }
        raw = raw.subarray(nul + 1);
        parsedHeader = true;
      }
      while (raw.length >= 4) {
        const len = raw.readUInt32BE(0);
        if (len === 0) {
          socket.end(verdict === 'OK' ? 'stream: OK\0' : 'stream: Win.Test.EICAR_HDB-1 FOUND\0');
          return;
        }
        if (raw.length < 4 + len) return;
        receivedBytes += len;
        raw = raw.subarray(4 + len);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as net.AddressInfo;
  return {
    port: addr.port,
    get receivedBytes() {
      return receivedBytes;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('P2 Upgrades: Real Channel Adapters, Calendar, ES/OpenSearch, Sharp/ClamAV/PDF, DR S3 & Masking', () => {
  const s3Mock = mockClient(S3Client);
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    s3Mock.reset();
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it('7.2.1/10.6.5 — EmailChannelProviderAdapter sends real SMTP MIME email, classifies 550 hard bounce, and executes real SMTP health probe', async () => {
    const smtp = await startLocalSmtpServer();
    cleanups.push(smtp.close);

    const adapter = new EmailChannelProviderAdapter();
    const res = await adapter.send({
      channel: NOTIFICATION_CHANNEL.EMAIL,
      providerCode: 'SMTP_PRIMARY',
      destination: 'alice@example.com',
      subject: 'Thông báo P2',
      body: 'Plain body',
      htmlBody: '<p>HTML body</p>',
      fromAddress: 'noreply@core.local',
      fromName: 'Core Team',
      idempotencyKey: 'idem-smtp-1',
      metadata: {
        providerConfig: {
          smtpHost: '127.0.0.1',
          smtpPort: smtp.port,
          smtpSecure: false,
          smtpUser: 'mailer',
          smtpPassword: 'secret',
        },
      },
    });

    expect(res.success).toBe(true);
    expect(res.status).toBe('SENT');
    expect(smtp.commands.some((c) => c.startsWith('AUTH PLAIN '))).toBe(true);
    expect(smtp.commands).toContain('RCPT TO:<alice@example.com>');
    expect(smtp.receivedData[0]).toContain('multipart/alternative');

    // Real SMTP health probe
    const health = await adapter.checkHealth({
      providerId: 1,
      providerCode: 'SMTP_PRIMARY',
      providerType: PROVIDER_TYPE.EMAIL,
      driverCode: 'smtp',
      domainRefCode: null,
      secretRef: null,
      config: { smtpHost: '127.0.0.1', smtpPort: smtp.port, smtpSecure: false },
      timeoutMs: 2000,
    });
    expect(health.status).toBe('HEALTHY');
    expect(health.details?.transport).toBe('smtp');

    // Hard bounce 550 triggers suppression
    const smtp550 = await startLocalSmtpServer({ rejectRcpt550: true });
    cleanups.push(smtp550.close);
    const bounceRes = await adapter.send({
      channel: NOTIFICATION_CHANNEL.EMAIL,
      providerCode: 'SMTP_PRIMARY',
      destination: 'ghost@example.com',
      subject: 'Test',
      body: 'Hello',
      idempotencyKey: 'idem-smtp-550',
      metadata: {
        providerConfig: { smtpHost: '127.0.0.1', smtpPort: smtp550.port, smtpSecure: false },
      },
    });
    expect(bounceRes.success).toBe(false);
    expect(bounceRes.errorType).toBe(NOTIFICATION_ERROR_TYPE.PERMANENT);
    expect(bounceRes.shouldSuppressDestination).toBe(true);
    expect(bounceRes.suppressionReason).toBe(NOTIFICATION_SUPPRESSION_REASON.HARD_BOUNCE);
  });

  it('7.2.1/7.2.2/7.2.3 — Email HTTP (SendGrid), SMS HTTP (Twilio), and WebPush VAPID ES256 + 410 suppression work over real HTTP', async () => {
    const received: RecordedHttpReq[] = [];
    const srv = await startLocalHttpServer((req, res) => {
      received.push(req);
      if (req.url === '/sendgrid') {
        res.writeHead(202, { 'x-message-id': 'sg-msg-123' });
        res.end('');
        return;
      }
      if (req.url === '/twilio') {
        res.writeHead(201, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ sid: 'SM999888' }));
        return;
      }
      if (req.url === '/webpush/ok') {
        res.writeHead(201, { location: 'https://push.local/msg/1' });
        res.end('');
        return;
      }
      if (req.url === '/webpush/gone') {
        res.writeHead(410, { 'content-type': 'text/plain' });
        res.end('Subscription expired');
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });
    cleanups.push(srv.close);

    const emailAdapter = new EmailChannelProviderAdapter();
    const emailRes = await emailAdapter.send({
      channel: NOTIFICATION_CHANNEL.EMAIL,
      providerCode: 'SENDGRID_LIVE',
      destination: 'bob@example.com',
      subject: 'Hello SG',
      body: 'Hi Bob',
      idempotencyKey: 'idem-sg-1',
      metadata: { providerConfig: { apiUrl: `${srv.url}/sendgrid`, apiKey: 'SG.test-key' } },
    });
    expect(emailRes.success).toBe(true);
    expect(emailRes.providerMessageId).toBe('sg-msg-123');
    expect(received[0]?.headers.authorization).toBe('Bearer SG.test-key');

    const smsAdapter = new SmsChannelProviderAdapter();
    const smsRes = await smsAdapter.send({
      channel: NOTIFICATION_CHANNEL.SMS,
      providerCode: 'TWILIO_LIVE',
      destination: '+84901234567',
      body: 'OTP 123456',
      senderId: 'CORE',
      idempotencyKey: 'idem-sms-1',
      metadata: {
        providerConfig: {
          apiUrl: `${srv.url}/twilio`,
          accountSid: 'AC123',
          apiSecret: 'auth-tok',
        },
      },
    });
    expect(smsRes.success).toBe(true);
    expect(smsRes.providerMessageId).toBe('SM999888');
    expect(received[1]?.headers.authorization).toMatch(/^Basic /);
    expect(received[1]?.body).toContain('To=%2B84901234567');

    // Generate ephemeral P-256 keypair to test real ES256 VAPID JWT signing
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const vapidPrivatePem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();

    const pushAdapter = new PushChannelProviderAdapter();
    const pushOk = await pushAdapter.send({
      channel: NOTIFICATION_CHANNEL.PUSH,
      providerCode: 'WEBPUSH_LIVE',
      destination: 'device-token-1',
      subject: 'New Message',
      body: 'You have mail',
      pushSubscription: {
        endpoint: `${srv.url}/webpush/ok`,
        p256dhKey: 'p256-pub',
        authKey: 'auth-sec',
      },
      idempotencyKey: 'idem-push-1',
      metadata: {
        providerConfig: {
          vapidPublicKey: 'BPublicVapidKey',
          vapidPrivateKey: vapidPrivatePem,
          vapidSubject: 'mailto:ops@core.local',
        },
      },
    });
    expect(pushOk.success).toBe(true);
    expect(received[2]?.headers.authorization).toMatch(
      /^vapid t=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+, k=BPublicVapidKey$/,
    );

    const pushGone = await pushAdapter.send({
      channel: NOTIFICATION_CHANNEL.PUSH,
      providerCode: 'WEBPUSH_LIVE',
      destination: 'device-token-dead',
      subject: 'Test',
      body: 'Dead sub',
      pushSubscription: { endpoint: `${srv.url}/webpush/gone` },
      idempotencyKey: 'idem-push-410',
    });
    expect(pushGone.success).toBe(false);
    expect(pushGone.shouldSuppressDestination).toBe(true);
    expect(pushGone.suppressionReason).toBe(NOTIFICATION_SUPPRESSION_REASON.UNREGISTERED_TOKEN);
  });

  it('10.6.5/12.4.6 — ProviderHealthTelemetryService prioritizes config.healthCheckUrl over wildcard "*" probe', async () => {
    const registry = new ProviderRegistryService();
    const wildcardSpy = jest.fn(async () => ({ status: 'HEALTHY' as const, latencyMs: 0 }));
    registry.registerHealthProbe(PROVIDER_TYPE.EMAIL, '*', wildcardSpy);

    const httpSpy = jest.fn(async () => ({ durationMs: 18, status: 200 }));
    const telemetrySvc = new ProviderHealthTelemetryService(
      {
        findById: async () => ({
          id: 10,
          providerCode: 'sendgrid-prod',
          providerType: PROVIDER_TYPE.EMAIL,
          driverCode: 'sendgrid',
          domainRefCode: null,
          secretRef: null,
          httpServiceName: 'sendgrid',
          status: 1,
          configJson: JSON.stringify({ healthCheckUrl: 'https://status.sendgrid.com/health' }),
        }),
        saveEntity: async (e: unknown) => e,
      } as never,
      {} as never,
      { saveEntity: async (e: unknown) => e } as never,
      { findByProviderAndWindow: async () => [] } as never,
      {} as never,
      registry,
      undefined,
      { requestRaw: httpSpy } as never,
    );

    // Invoke private executeProbeForEntry via runHealthCheckForEntry
    const execProbe = (
      telemetrySvc as unknown as {
        executeProbeForEntry: (entry: unknown, cfg: unknown) => Promise<{ status: string }>;
      }
    ).executeProbeForEntry.bind(telemetrySvc);
    const result = await execProbe(
      {
        id: 10,
        providerCode: 'sendgrid-prod',
        providerType: PROVIDER_TYPE.EMAIL,
        driverCode: 'sendgrid',
        domainRefCode: null,
        secretRef: null,
        httpServiceName: 'sendgrid',
        status: 1,
        configJson: JSON.stringify({ healthCheckUrl: 'https://example.com/health' }),
      },
      { healthCheckTimeoutMs: 3000, allowPrivateHealthUrls: true },
    );

    expect(result.status).toBe('HEALTHY');
    expect(httpSpy).toHaveBeenCalledTimes(1);
    expect(wildcardSpy).not.toHaveBeenCalled();
  });

  it('9.7.7 — GoogleCalendarProviderAdapter & MicrosoftCalendarProviderAdapter call real REST APIs when accessToken is provided', async () => {
    defaultFeatureFlagRegistry.registerManifestFlags([
      {
        key: CALENDAR_FEATURE_FLAGS.GOOGLE_SYNC_ENABLED,
        name: 'Google Calendar Sync',
        description: 'Enable Google Calendar sync for test',
        module: 'calendar',
        isEnabled: true,
      },
      {
        key: CALENDAR_FEATURE_FLAGS.MICROSOFT_SYNC_ENABLED,
        name: 'Microsoft Calendar Sync',
        description: 'Enable Microsoft Calendar sync for test',
        module: 'calendar',
        isEnabled: true,
      },
    ]);

    const calls: RecordedHttpReq[] = [];
    const srv = await startLocalHttpServer((req, res) => {
      calls.push(req);
      if (req.url.includes('/calendars/primary/events') && req.method === 'POST') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            id: 'google-live-ev-1',
            etag: '"g-etag-1"',
            htmlLink: 'https://calendar.google.com/event?eid=1',
            hangoutLink: 'https://meet.google.com/abc-defg-hij',
          }),
        );
        return;
      }
      if (req.url.includes('/me/events') && req.method === 'POST') {
        res.writeHead(201, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            id: 'ms-live-ev-1',
            '@odata.etag': 'W/"ms-1"',
            webLink: 'https://outlook.office.com/item/1',
            onlineMeeting: { joinUrl: 'https://teams.microsoft.com/l/meetup-join/live1' },
          }),
        );
        return;
      }
      if (req.method === 'DELETE') {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
    });
    cleanups.push(srv.close);

    const gAdapter = new GoogleCalendarProviderAdapter();
    const gUpsert = await gAdapter.syncEventUpsert({
      eventId: 1,
      eventCode: 'EVT-1',
      title: 'Sprint Review',
      description: 'Demo P2',
      startAt: new Date('2026-12-10T09:00:00Z'),
      endAt: new Date('2026-12-10T10:00:00Z'),
      timezone: 'Asia/Ho_Chi_Minh',
      isAllDay: false,
      location: 'Room A',
      meetingUrl: null,
      recurrenceRule: { frequency: 'WEEKLY', interval: 1, byWeekDays: [1, 3], count: 4 },
      accessToken: 'google-oauth-tok',
      apiBaseUrlOverride: srv.url,
    });
    expect(gUpsert.syncStatus).toBe('SYNCED');
    expect(gUpsert.externalEventId).toBe('google-live-ev-1');
    expect(gUpsert.conferenceUrl).toBe('https://meet.google.com/abc-defg-hij');
    expect(calls[0]?.body).toContain('RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE;COUNT=4');

    const gCancel = await gAdapter.syncEventCancel({
      eventId: 1,
      eventCode: 'EVT-1',
      title: 'Sprint Review',
      description: null,
      startAt: new Date('2026-12-10T09:00:00Z'),
      endAt: new Date('2026-12-10T10:00:00Z'),
      timezone: 'UTC',
      isAllDay: false,
      location: null,
      meetingUrl: null,
      recurrenceRule: null,
      existingBinding: gUpsert,
      accessToken: 'google-oauth-tok',
      apiBaseUrlOverride: srv.url,
    });
    expect(gCancel.syncStatus).toBe('CANCELLED');
    expect(calls[1]?.method).toBe('DELETE');

    const msAdapter = new MicrosoftCalendarProviderAdapter();
    const msUpsert = await msAdapter.syncEventUpsert({
      eventId: 2,
      eventCode: 'EVT-2',
      title: 'Architecture Sync',
      description: 'Review DR',
      startAt: new Date('2026-12-11T09:00:00Z'),
      endAt: new Date('2026-12-11T10:00:00Z'),
      timezone: 'UTC',
      isAllDay: false,
      location: null,
      meetingUrl: null,
      recurrenceRule: null,
      accessToken: 'ms-graph-tok',
      apiBaseUrlOverride: srv.url,
    });
    expect(msUpsert.syncStatus).toBe('SYNCED');
    expect(msUpsert.externalEventId).toBe('ms-live-ev-1');
    expect(msUpsert.conferenceUrl).toBe('https://teams.microsoft.com/l/meetup-join/live1');
  });

  it('8.5.3 — HttpExternalSearchEngineClient executes real _bulk, _search, _delete_by_query, and ping() via SearchRegistryService', async () => {
    const indexedDocs = new Map<string, Record<string, unknown>>();
    const srv = await startLocalHttpServer((req, res) => {
      expect(req.headers.authorization).toBe('ApiKey es-secret-key');
      if (req.url === '/_cluster/health') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ status: 'green' }));
        return;
      }
      if (req.url.includes('/_bulk')) {
        const lines = req.body.trim().split('\n');
        const items: Array<Record<string, unknown>> = [];
        for (let i = 0; i < lines.length; i += 2) {
          const meta = JSON.parse(lines[i]!) as { index: { _id: string } };
          const doc = JSON.parse(lines[i + 1]!) as Record<string, unknown>;
          indexedDocs.set(meta.index._id, doc);
          items.push({ index: { status: 201 } });
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ errors: false, items }));
        return;
      }
      if (req.url.includes('/_search')) {
        const hits = [...indexedDocs.values()].map((doc) => ({
          _id: String(doc.documentKey),
          _source: doc,
        }));
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ hits: { hits } }));
        return;
      }
      if (req.url.includes('/_delete_by_query')) {
        const deleted = indexedDocs.size;
        indexedDocs.clear();
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ deleted }));
        return;
      }
      res.writeHead(404);
      res.end();
    });
    cleanups.push(srv.close);

    const client = new HttpExternalSearchEngineClient({
      engine: 'ELASTICSEARCH',
      baseUrl: srv.url,
      indexPrefix: 'test_idx',
      apiKey: 'es-secret-key',
    });
    expect(await client.ping()).toBe(true);

    const searchReg = new SearchRegistryService();
    searchReg.registerSearchableEntity({
      code: 'users.profile',
      module: 'users',
      entityType: 'user',
      name: 'Users',
      requiredPermission: 'users.read',
    });
    searchReg.registerExternalSearchClient(client);

    await searchReg.syncDocuments([
      {
        id: 101,
        entityCode: 'users.profile',
        title: 'Nguyễn Văn Hùng',
        subtitle: 'hung@enterprise.vn',
      },
    ]);
    expect(indexedDocs.size).toBe(1);

    const found = await searchReg.search({ keyword: 'hung' }, { bypassPermissionCheck: true });
    expect(found.driverUsed).toBe('ELASTICSEARCH');
    expect(found.hits).toHaveLength(1);
    expect(found.hits[0]?.title).toBe('Nguyễn Văn Hùng');

    const removed = await searchReg.removeDocuments('users.profile', [101]);
    expect(removed.removedCount).toBe(1);
    expect(indexedDocs.size).toBe(0);
  });

  it('9.6.3/6.3.5/6.3.6 — Template PDF generates real PDF 1.4 with /Contents & xref; Sharp resizes JPEG + real thumbnail; pure-Node resizes PNG filter-4 (Paeth)', async () => {
    // 1. Valid Template PDF
    const doc = buildRenderedDocumentPayload({
      templateId: 1,
      templateCode: 'INVOICE_PDF',
      locale: 'vi',
      versionUsed: 2,
      documentFormat: NOTIFICATION_DOCUMENT_FORMAT.PDF,
      subjectTemplate: 'HÓA ĐƠN {{code}}',
      bodyTemplate: 'Khách hàng: {{name}}\nTổng tiền: {{amount}} VND',
      htmlTemplate: null,
      variables: { code: 'INV-2026', name: 'Công ty ABC', amount: '1,000,000' },
    });
    const pdfBuf = Buffer.from(doc.contentBase64, 'base64');
    const pdfText = pdfBuf.toString('utf8');
    expect(pdfText.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdfText).toContain('/Font << /F1 3 0 R /F2 4 0 R >>');
    expect(pdfText).toContain('/Contents 6 0 R');
    expect(pdfText).toContain('HOA DON INV-2026');
    expect(pdfText).toContain('xref\n0 7\n');
    expect(pdfText).toContain('startxref\n');

    // 2. Real Sharp JPEG resize + real non-solid-blue thumbnail
    const realJpeg = await sharp({
      create: {
        width: 400,
        height: 200,
        channels: 3,
        background: { r: 220, g: 30, b: 30 },
      },
    })
      .jpeg({ quality: 95 })
      .toBuffer();

    const processed = await processAndOptimizeImageBufferAsync(realJpeg, 'jpg', 'image/jpeg', {
      optimize: true,
      generateThumbnail: true,
      maxWidth: 200,
      maxHeight: 200,
      quality: 75,
      thumbnailMaxDim: 64,
    });
    expect(processed.dimensions).toEqual({ width: 200, height: 100 });
    expect(processed.thumbnail).not.toBeNull();
    expect(processed.thumbnail?.width).toBe(64);
    expect(processed.thumbnail?.height).toBe(32);
    // Verify thumbnail pixel color is genuinely red (~220,30,30), NOT fake #3b82f6 blue!
    const { data: thumbPixels } = await sharp(processed.thumbnail!.buffer)
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(thumbPixels[0]).toBeGreaterThan(180);
    expect(thumbPixels[2]).toBeLessThan(80);

    // 3. Pure-Node PNG Filter-4 (Paeth) decoding & resizing
    const w = 16;
    const h = 16;
    const stride = 1 + w * 4;
    const rawPaeth = Buffer.alloc(stride * h);
    for (let y = 0; y < h; y++) {
      const rowStart = y * stride;
      rawPaeth[rowStart] = 4; // Paeth filter!
      if (y === 0) {
        // First pixel (10, 200, 30, 255), remaining delta 0 => solid green via Paeth reconstruction
        rawPaeth[rowStart + 1] = 10;
        rawPaeth[rowStart + 2] = 200;
        rawPaeth[rowStart + 3] = 30;
        rawPaeth[rowStart + 4] = 255;
      }
    }
    const paethPng = encodeRawPng(w, h, 6, rawPaeth);
    const resizedPaeth = tryResizeSimplePng(paethPng, 8, 8);
    expect(resizedPaeth).not.toBeNull();
    expect(resizedPaeth!.readUInt32BE(16)).toBe(8);
    expect(resizedPaeth!.readUInt32BE(20)).toBe(8);
  });

  it('6.3.3/6.3.7 — Full-buffer malware scan (>64KB), ClamAV zINSTREAM protocol, Quarantine prefix isolation, and Worker unused cleanup', async () => {
    // EICAR placed beyond 64KB offset (at 100KB) is still detected!
    const paddedPayload = Buffer.concat([
      Buffer.alloc(100_000, 0x41),
      Buffer.from(EICAR_SIGNATURE, 'ascii'),
    ]);
    const deepScan = scanBufferForMalware(paddedPayload, 'txt');
    expect(deepScan.clean).toBe(false);
    expect(deepScan.threatName).toBe('EICAR_TEST_VIRUS');

    // Real ClamAV TCP zINSTREAM OK & FOUND
    const clamOk = await startLocalClamAvServer('OK');
    cleanups.push(clamOk.close);
    const okScan = await scanBufferWithClamAv(Buffer.from('clean data'), {
      enabled: true,
      host: '127.0.0.1',
      port: clamOk.port,
      timeoutMs: 2000,
    });
    expect(okScan.clean).toBe(true);
    expect(clamOk.receivedBytes).toBe(10);

    const clamBad = await startLocalClamAvServer('FOUND');
    cleanups.push(clamBad.close);
    const badScan = await scanBufferWithClamAv(Buffer.from('bad data'), {
      enabled: true,
      host: '127.0.0.1',
      port: clamBad.port,
      timeoutMs: 2000,
    });
    expect(badScan.clean).toBe(false);
    expect(badScan.threatName).toBe('CLAMAV:Win.Test.EICAR_HDB-1');

    // Quarantined file stored under <prefix>/quarantine/... and NOT mixed with active keys
    const uploadedKeys: string[] = [];
    const validationSvc = new FileValidationService();
    const saved = await uploadSingleFile(
      {
        storage: {
          driverName: 'local',
          upload: async (key: string) => {
            uploadedKeys.push(key);
          },
          delete: async () => undefined,
        } as never,
        filesRepo: {
          findByChecksumSha256: async () => [],
          findAllForStats: async () => [],
          saveEntity: async (e: Record<string, unknown>) => ({ id: 77, ...e }),
        } as never,
        foldersRepo: {} as never,
        validationService: validationSvc,
        chunkSessionManager: {} as never,
        resolvePrimaryOrgId: () => 1,
        generateEntityCode: async () => 'FIL-0077',
        recordAudit: async () => undefined,
        loadUploaderSummaries: async () => new Map(),
        toFileRecordResponse: (entity: Record<string, unknown>) => entity as never,
        getById: async () => ({}) as never,
      } as never,
      {
        fileName: 'infected.txt',
        textContent: EICAR_SIGNATURE,
        quarantineOnThreat: true,
      },
    );
    expect(saved.status).toBe(FILE_STATUS.QUARANTINED);
    expect(saved.storageKey).toMatch(/^files\/quarantine\//);
    expect(uploadedKeys[0]).toMatch(/^files\/quarantine\//);

    // Worker maintenance tick invokes cleanupUnusedFiles
    const cleanupSpy = jest.fn(async () => ({
      retentionDays: 30,
      action: 'trash' as const,
      cleanedCount: 4,
      cleanedIds: [1, 2, 3, 4],
    }));
    const sysProc = new SystemProcessor(
      new CoreConfigService(),
      {
        counter: () => ({ inc: () => undefined }),
        histogram: () => ({ observe: () => undefined }),
      } as never,
      undefined as never,
      {
        purgeExpiredTrash: async () => ({ purgedCount: 1, purgedIds: [9] }),
        cleanupUnusedFiles: cleanupSpy,
      } as never,
    );
    const tickRes = (await (
      sysProc as unknown as {
        handle: (env: unknown, job: unknown) => Promise<Record<string, unknown>>;
      }
    ).handle(
      { id: 'maint-1', topic: 'system.maintenance.tick', payload: {} },
      { id: 'job-1' },
    )) as Record<string, unknown>;
    expect(cleanupSpy).toHaveBeenCalledWith({ action: 'trash' });
    expect(tickRes.cleanedUnusedFilesCount).toBe(4);
  });

  it('13.7.4/13.7.7/13.7.8 — DR S3 replicates to real secondary bucket, TCP-only DB does not fake lag=0, and DR drill fails on discrepancies', async () => {
    const putCalls: Array<{ Bucket?: string; Key?: string }> = [];
    s3Mock.on(HeadObjectCommand).rejects({ name: 'NotFound', $metadata: { httpStatusCode: 404 } });
    s3Mock.on(PutObjectCommand).callsFake((input) => {
      putCalls.push({ Bucket: input.Bucket, Key: input.Key });
      return {};
    });
    s3Mock.on(ListObjectsV2Command).resolves({
      Contents: [{ Key: 'dr-replica/docs/a.pdf', Size: 11 }],
      IsTruncated: false,
    });
    s3Mock.on(HeadBucketCommand).resolves({});

    const baseCfg = new CoreConfigService();
    const tcpServer = net.createServer((s) => s.end());
    await new Promise<void>((resolve) => tcpServer.listen(0, '127.0.0.1', () => resolve()));
    cleanups.push(() => new Promise<void>((resolve) => tcpServer.close(() => resolve())));
    const tcpPort = (tcpServer.address() as net.AddressInfo).port;

    const drCfg = {
      ...baseCfg,
      dr: {
        ...baseCfg.dr,
        enabled: true,
        db: { host: '127.0.0.1', port: tcpPort, database: '', username: '', password: '' },
        storage: {
          ...baseCfg.dr.storage,
          driver: 's3' as const,
          prefix: 'dr-replica',
          s3Region: 'ap-southeast-2',
          s3Bucket: 'enterprise-dr-bucket',
          s3AccessKeySecret: 'AKIA_TEST',
          s3SecretKey: 'SECRET_TEST',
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
      activeSite: DR_SITE_ROLE.PRIMARY,
      operationalState: DR_OPERATIONAL_STATE.NORMAL,
      drillIntervalDays: 30,
    };

    const syncSvc = new DrSyncService(
      { get: () => null } as never,
      drCfg,
      { getOrCreateDefaultProfile: async () => profile } as never,
      { isDatabaseReady: () => false } as never,
      { saveEntity: async (e: Record<string, unknown>) => ({ id: 1, ...e }) } as never,
      {
        driverName: 's3',
        download: async () => Buffer.from('hello world'),
        upload: async () => undefined,
        exists: async () => false,
      } as never,
      { publishEvent: async () => true, emitAlert: async () => ({}) } as never,
      undefined,
      {
        provider: {
          scan: async () => ({
            objects: [{ key: 'docs/a.pdf', size: 11 }],
            total: 1,
            truncated: false,
          }),
        },
      } as never,
    );

    const syncRes = await syncSvc.runSync({ scope: DR_SYNC_SCOPE.FULL });
    expect(putCalls).toEqual([{ Bucket: 'enterprise-dr-bucket', Key: 'dr-replica/docs/a.pdf' }]);
    expect(syncRes.storageSyncedCount).toBe(1);
    // TCP-only without DB credentials MUST NOT fabricate dbLagSeconds = 0
    expect(syncRes.dbLagSeconds).toBeNull();
    expect(syncRes.dbCheckpoint).toBe(`tcp-ok:127.0.0.1:${tcpPort}`);

    // Reconciliation reads real secondary DR S3 bucket via ListObjectsV2Command
    const recSvc = new DrReconciliationService(
      drCfg,
      { getOrCreateDefaultProfile: async () => profile } as never,
      { saveEntity: async (e: Record<string, unknown>) => ({ id: 1, ...e }) } as never,
      { isDatabaseReady: () => false } as never,
      { publishEvent: async () => true, emitAlert: async () => ({}) } as never,
      undefined,
      {
        provider: {
          scan: async () => ({
            objects: [{ key: 'docs/a.pdf', size: 11 }],
            total: 1,
            truncated: false,
          }),
        },
      } as never,
    );
    const recRes = await recSvc.runReconciliation({ scope: DR_SYNC_SCOPE.STORAGE });
    expect(recRes.status).toBe(DR_RECONCILE_STATUS.PASSED);
    expect(recRes.storageObjectsChecked).toBe(1);
    expect(recRes.totalDiscrepancies).toBe(0);

    // DR Drill fails when reconciliation reports discrepancies
    const drillSvc = new DrDrillService(
      baseCfg,
      { getOrCreateDefaultProfile: async () => profile } as never,
      { isDatabaseReady: () => false } as never,
      { saveEntity: async (e: Record<string, unknown>) => ({ id: 1, ...e }) } as never,
      { runSync: async () => ({ syncCode: 'DRS-1', actualRpoSeconds: 10, rpoMet: true }) } as never,
      {
        initiateSwitch: async () => ({ id: 5, switchCode: 'FOV-1', checklist: [] }),
        updateChecklistStep: async () => ({}),
        completeSwitch: async () => ({ switchCode: 'FOV-1' }),
      } as never,
      {
        runReconciliation: async () => ({
          id: 9,
          reportCode: 'DRC-BAD',
          status: DR_RECONCILE_STATUS.DISCREPANCIES_FOUND,
          totalDiscrepancies: 3,
        }),
      } as never,
      { publishEvent: async () => true, emitAlert: async () => ({}) } as never,
    );
    const drillRes = await drillSvc.runDrill({ drillType: DR_DRILL_TYPE.MANUAL_SIMULATION });
    expect(drillRes.status).toBe(DR_DRILL_STATUS.FAILED);
  });

  it('reports a table that DR reconciliation could not check', async () => {
    const recSvc = new DrReconciliationService(
      { dr: { reconcileTables: ['files'], db: { host: '', database: '', username: '' } } } as never,
      { getOrCreateDefaultProfile: async () => ({ code: 'DEFAULT' }) } as never,
      { saveEntity: async (e: Record<string, unknown>) => ({ id: 1, ...e }) } as never,
      { isDatabaseReady: () => false } as never,
      { publishEvent: async () => true, emitAlert: async () => ({}) } as never,
      {
        isInitialized: true,
        query: async (sql: string) => {
          if (sql.includes('storage_key')) throw new Error("Unknown column 'storage_key'");
          return [{ cnt: 3 }];
        },
      } as never,
    );

    const report = await recSvc.runReconciliation({ scope: DR_SYNC_SCOPE.DATABASE });
    expect(report.status).toBe(DR_RECONCILE_STATUS.DISCREPANCIES_FOUND);
    expect(report.totalDiscrepancies).toBe(1);
    expect(JSON.stringify(report)).toContain("Unknown column 'storage_key'");
  });

  it('14.5.2/11.4.8 — ExportsService masks PII in XLSX & PDF outputs; HttpClientOpsService publishes RetryStorm DomainEvents', async () => {
    const expReg = new ExportRegistryService();
    const govHooks = new DataGovernanceHookRegistry();
    govHooks.registerSensitiveFieldEvaluator({
      getLogRedactFieldNames: () => [],
      listRulesForResource: async () => [],
      sanitizeRecordForActor: async <T extends Record<string, unknown>>(
        _resourceType: string,
        record: T,
      ) => record,
      sanitizeCsvExport: async ({ csvContent }) => ({
        csvContent: (csvContent ?? '').replace(/0901234567/g, '090***4567'),
        maskedColumns: ['phone'],
        maskedCellsCount: 1,
      }),
    });

    const rawHeaders = ['name', 'phone'];
    const rawRows = [['Alice', '0901234567']];
    const rawXlsx = buildXlsxBuffer(rawHeaders, rawRows).toString('base64');
    const rawPdf = buildMinimalTabularPdfBuffer(rawHeaders, rawRows).toString('base64');

    expReg.registerWorkerExecutor({
      profileCode: 'users.directory',
      module: 'users',
      requiredPermission: 'users.export',
      executeExport: async () => ({
        format: 'xlsx',
        fileName: 'users.xlsx',
        totalExported: 1,
        csvContent: 'name,phone\r\nAlice,0901234567\r\n',
        xlsxBase64: rawXlsx,
        pdfBase64: rawPdf,
      }),
    });

    const exportsSvc = new ExportsService(undefined, expReg, undefined, govHooks);
    const exported = await exportsSvc.executeExport(
      'users.directory',
      { format: 'xlsx' } as never,
      { id: 1, roles: ['user'], permissions: ['users.export'] } as never,
    );

    expect(exported.csvContent).toContain('090***4567');
    expect(exported.csvContent).not.toContain('0901234567');
    const xlsxMatrix = parseXlsxToMatrix(Buffer.from(exported.xlsxBase64, 'base64'));
    expect(JSON.stringify(xlsxMatrix)).toContain('090***4567');
    expect(JSON.stringify(xlsxMatrix)).not.toContain('0901234567');
    const decodedPdf = Buffer.from(exported.pdfBase64 ?? '', 'base64').toString('utf8');
    expect(decodedPdf).toContain('090***4567');
    expect(decodedPdf).not.toContain('0901234567');

    // RetryStormMonitor -> HttpClientOpsService -> DomainEventBus
    const eventBus = new DomainEventBusService();
    const observedEvents: string[] = [];
    eventBus.registerHandler({
      id: 'test-retry-storm-listener',
      module: 'test',
      eventPattern: 'http_client.retry_storm.*',
      criticality: 'optional',
      handler: (evt) => {
        observedEvents.push(evt.type);
      },
    });

    const stormMonitor = new RetryStormMonitor();
    stormMonitor.setPolicyOverride({
      retriesPerMinThreshold: 5,
      retryRatioPercent: 50,
      minRequests: 5,
      sheddingEnabled: true,
    });
    const opsSvc = new HttpClientOpsService(
      new HttpServiceRegistry(),
      new CircuitBreakerRegistry(),
      new HttpClientMetricsService(),
      new CoreConfigService(),
      undefined,
      undefined,
      stormMonitor,
      undefined,
      undefined,
      eventBus,
    );
    cleanups.push(() => opsSvc.onModuleDestroy());

    const baseNow = Date.now();
    for (let i = 0; i < 6; i++) {
      stormMonitor.recordRequest('payment-gateway', baseNow + i);
      stormMonitor.recordRetry('payment-gateway', baseNow + i);
    }
    // Wait microtask for fire-and-forget DomainEventBus publish
    await new Promise((r) => setTimeout(r, 20));
    expect(observedEvents).toContain('HttpClientRetryStormStarted');

    // Advance past 60s window to trigger recovery
    stormMonitor.evaluateService('payment-gateway', baseNow + 65_000);
    await new Promise((r) => setTimeout(r, 20));
    expect(observedEvents).toContain('HttpClientRetryStormRecovered');
  });
});
