import * as net from 'node:net';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from '@jest/globals';
import type { HttpClientContract } from '../../../src/packages/http-client/index.js';
import { resolveNotificationRuntimeConfig } from '../../../src/modules/notification-delivery/helpers/notification-delivery-config.helper.js';
import {
  probeHttpEndpoint,
  probeSmtpServer,
  sendEmailViaHttpApi,
  sendPushViaHttpApi,
  sendSmsViaHttpApi,
  sendSmtpEmail,
} from '../../../src/modules/notification-delivery/helpers/notification-transport.helper.js';
import { buildNotificationDelivery } from './build-notification-delivery.js';

/** HTTP client giả: trả về đúng phản hồi cho trước và ghi lại lời gọi */
function fakeHttp(status: number, data = '', headers: Record<string, string> = {}) {
  const calls: unknown[][] = [];
  const client = {
    requestRaw: async (...args: unknown[]) => {
      calls.push(args);
      return { status, data, headers };
    },
  } as unknown as HttpClientContract;
  return { client, calls };
}

/** Máy chủ SMTP giả: từ chối người nhận nếu rcptReply khác 250 */
async function startSmtp(rcptReply: string): Promise<net.Server> {
  const server = net.createServer((socket) => {
    let inData = false;
    socket.write('220 hi\r\n');
    socket.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (inData) {
        if (text.endsWith('\r\n.\r\n')) {
          inData = false;
          socket.write('250 queued\r\n');
        }
        return;
      }
      if (text.startsWith('RCPT')) socket.write(`${rcptReply}\r\n`);
      else if (text.startsWith('DATA')) {
        inData = true;
        socket.write('354 go\r\n');
      } else socket.write('250 ok\r\n');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

const mail = {
  host: '127.0.0.1',
  fromAddress: 'a@core.local',
  toAddress: 'b@core.local',
  subject: 'Xin chào',
  textBody: 'body',
};

describe('notification transports', () => {
  it('sends e-mail over SMTP and reports a hard bounce', async () => {
    for (const [reply, expected] of [
      ['250 ok', { success: true, status: 'SENT', providerMessageId: 'id-1' }],
      ['550 no user', { errorCode: 'SMTP_550', shouldSuppressDestination: true }],
    ] as const) {
      const server = await startSmtp(reply);
      const { port } = server.address() as AddressInfo;
      await expect(sendSmtpEmail({ ...mail, port, messageId: 'id-1' })).resolves.toMatchObject(
        expected,
      );
      await expect(probeSmtpServer({ host: mail.host, port })).resolves.toMatchObject({ ok: true });
      server.close();
    }
  });

  it('sends e-mail over an HTTP API and classifies errors', async () => {
    const base = {
      providerCode: 'RESEND',
      apiUrl: 'https://mail.test',
      apiKey: 'k',
      fromAddress: mail.fromAddress,
      toAddress: mail.toAddress,
      subject: 's',
      textBody: 't',
      idempotencyKey: 'i',
      timeoutMs: 1000,
    };
    await expect(
      sendEmailViaHttpApi({ ...base, httpClient: fakeHttp(200, '{"id":"m1"}').client }),
    ).resolves.toMatchObject({ success: true, providerMessageId: 'm1' });
    await expect(
      sendEmailViaHttpApi({ ...base, httpClient: fakeHttp(429).client }),
    ).resolves.toMatchObject({ errorCode: 'EMAIL_HTTP_429', success: false });
  });

  it('sends SMS through Twilio and reports missing configuration', async () => {
    const base = {
      providerCode: 'TWILIO',
      apiUrl: '',
      senderId: 'CORE',
      toPhone: '+84900000000',
      body: 'hi',
      idempotencyKey: 'i',
      timeoutMs: 1000,
    };
    const http = fakeHttp(201, '{"sid":"SM1"}');
    await expect(
      sendSmsViaHttpApi({ ...base, accountSid: 'AC1', httpClient: http.client }),
    ).resolves.toMatchObject({ success: true, providerMessageId: 'SM1' });
    expect(http.calls[0]?.[1]).toBe('https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json');
    await expect(sendSmsViaHttpApi(base)).resolves.toMatchObject({
      errorCode: 'SMS_CONFIG_MISSING',
    });
  });

  it('chooses WebPush, FCM or webhook for push', async () => {
    const base = { providerCode: 'P', deviceToken: 'd', title: 't', body: 'b', timeoutMs: 1000 };
    await expect(
      sendPushViaHttpApi({
        ...base,
        webPushEndpoint: 'https://push.test/x',
        httpClient: fakeHttp(201, '', { location: 'loc-1' }).client,
      }),
    ).resolves.toMatchObject({ providerMessageId: 'loc-1' });
    await expect(
      sendPushViaHttpApi({
        ...base,
        fcmProjectId: 'p',
        fcmAccessToken: 'tok',
        httpClient: fakeHttp(200, '{"name":"fcm/1"}').client,
      }),
    ).resolves.toMatchObject({ providerMessageId: 'fcm/1' });
    await expect(
      sendPushViaHttpApi({
        ...base,
        webhookUrl: 'https://hook.test',
        httpClient: fakeHttp(410).client,
      }),
    ).resolves.toMatchObject({ errorCode: 'PUSH_UNREGISTERED_TOKEN' });
    await expect(sendPushViaHttpApi(base)).resolves.toMatchObject({
      errorCode: 'PUSH_CONFIG_MISSING',
    });
    await expect(
      probeHttpEndpoint('https://x.test', 1000, fakeHttp(503).client),
    ).resolves.toMatchObject({ ok: false, errorCode: 'HTTP_503' });
  });
});

describe('notification delivery defaults and queue jobs', () => {
  it('returns the default runtime config of every channel', () => {
    expect(resolveNotificationRuntimeConfig(null)).toMatchObject({
      enabled: true,
      enabledChannels: ['IN_APP', 'EMAIL', 'SMS', 'PUSH'],
      defaultChannels: ['IN_APP'],
      retentionDays: 90,
      paginationMaxPageSize: 100,
      emailProvider: 'CONSOLE',
      emailFromName: 'Core System',
      emailDailyQuota: 50000,
      emailCostPerMessage: 20,
      smsSenderId: 'CORE_APP',
      smsMonthlyBudget: 5000000,
      smsCostPerSegment: 800,
      pushDailyQuota: 100000,
      dispatchBatchSize: 100,
      retryMaxAttempts: 3,
      quotaCurrency: 'VND',
    });
  });

  it('publishes an OTP job to the critical queue', async () => {
    const published: unknown[][] = [];
    const publisher = {
      publish: async (...args: unknown[]) => {
        published.push(args);
        return null;
      },
    };
    const service = buildNotificationDelivery({
      channelsRepo: {} as never,
      adapterRegistry: { getAdapter: () => null } as never,
      usersPublicService: null,
      messagePublisher: publisher as never,
    });
    await service.enqueueChannelJob({
      channel: ' sms ',
      templateCode: 'LOGIN_OTP',
      recipients: [{ recipientAddress: '0900' }],
    });
    const [topic, payload, queue, options] = published[0] as unknown[];
    expect([topic, queue]).toEqual(['notifications.dispatch_single', 'system.critical']);
    expect(payload).toMatchObject({ channel: 'SMS', templateCode: 'LOGIN_OTP', batchSize: 50 });
    expect(options).toMatchObject({
      priority: 1,
      index: { channel: 'SMS', templateCode: 'LOGIN_OTP' },
    });
  });
});
