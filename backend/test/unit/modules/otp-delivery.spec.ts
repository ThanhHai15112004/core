import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { CriticalProcessor } from '@apps/worker/processors/critical/critical.processor.js';
import { NotificationsProcessor } from '@apps/worker/processors/notifications/notifications.processor.js';
import { CoreConfigService } from '@packages/config/index.js';
import {
  PROVIDER_HEALTH_STATUS,
  PROVIDER_ROLE,
  PROVIDER_STATUS,
  PROVIDER_TYPE,
  defaultProviderRegistry,
} from '@packages/kernel/index.js';
import {
  type BaseMessagePublisherProvider,
  QUEUES,
  serializeMessage,
} from '@packages/messaging/index.js';
import { MetricsRegistryService } from '@packages/metrics/index.js';
import {
  DefaultEmailNotificationAdapter,
  DefaultSmsOtpProvider,
} from '@modules/credentials/index.js';
import {
  type ChannelProviderSendRequest,
  EmailChannelProviderAdapter,
  NOTIFICATION_CHANNEL,
  NOTIFICATION_ERROR_TYPE,
  NotificationChannelAdapterRegistry,
} from '@modules/notification-delivery/index.js';

/** Tạo cấu hình giả lập đang chạy ở một môi trường */
function createConfig(env: string): CoreConfigService {
  const config = new CoreConfigService();
  Object.defineProperty(config, 'app', { value: { ...config.app, env } });
  return config;
}

/** Khai báo một nhà cung cấp email đang chạy, giống khi admin cấu hình SMTP trên giao diện */
function registerSmtpProvider(status: number = PROVIDER_STATUS.ACTIVE): void {
  defaultProviderRegistry.replaceSnapshot(
    [
      {
        id: 1,
        providerType: PROVIDER_TYPE.EMAIL,
        providerCode: 'shop_smtp',
        driverCode: 'smtp',
        displayName: 'Shop SMTP',
        domainRefCode: 'SMTP',
        httpServiceName: null,
        role: PROVIDER_ROLE.PRIMARY,
        isPrimary: true,
        priority: 1,
        fallbackAllowed: false,
        status,
        statusName: status === PROVIDER_STATUS.ACTIVE ? 'ACTIVE' : 'PAUSED',
        pausedAt: null,
        pausedReason: null,
        secretRef: null,
        hasEncryptedSecrets: false,
        config: { smtpHost: 'smtp.shop.example' },
        healthStatus: PROVIDER_HEALTH_STATUS.HEALTHY,
        healthStatusName: 'HEALTHY',
        lastHealthCheckAt: null,
        lastHealthLatencyMs: null,
        lastHealthErrorCode: null,
      },
    ] as Parameters<typeof defaultProviderRegistry.replaceSnapshot>[0],
    [],
  );
}

/** Tạo bộ gửi giả: ghi lại yêu cầu gửi thay vì gửi email thật */
function createRecordingChannels() {
  const requests: ChannelProviderSendRequest[] = [];
  const channels = new NotificationChannelAdapterRegistry();
  channels.registerAdapter(NOTIFICATION_CHANNEL.EMAIL, {
    channel: NOTIFICATION_CHANNEL.EMAIL,
    send: async (request) => {
      requests.push(request);
      return {
        success: true,
        status: 'SENT',
        providerCode: request.providerCode,
        providerMessageId: 'msg-1',
        errorType: NOTIFICATION_ERROR_TYPE.NONE,
        errorCode: null,
        errorMessage: null,
        shouldSuppressDestination: false,
      };
    },
  });
  return { channels, requests };
}

/** Tạo một việc trong hàng đợi để đưa cho worker xử lý */
function createJob(queueName: string, topic: string, payload: unknown): Job {
  return {
    id: 'job-1',
    name: topic,
    queueName,
    data: serializeMessage(topic, payload),
    opts: { attempts: 3 },
    timestamp: Date.now(),
    attemptsMade: 0,
    attemptsStarted: 1,
    progress: 0,
    updateProgress: async () => undefined,
    log: async () => undefined,
  } as unknown as Job;
}

const workingQueue = { publish: async () => ({}) } as unknown as BaseMessagePublisherProvider;
const queueTurnedOff = {
  publish: async () => {
    throw new Error('QUEUE_DISABLED');
  },
} as unknown as BaseMessagePublisherProvider;

const resetEmail = {
  userId: 7,
  email: 'customer@example.com',
  otpCode: '112233',
  expiresInSeconds: 300,
  purpose: 'PASSWORD_RESET' as const,
};
const otpJobPayload = {
  userId: 7,
  recipientAddress: 'customer@example.com',
  channel: 'EMAIL',
  code: '112233',
  templateCode: 'MFA_EMAIL_OTP',
};

describe('Gửi mã OTP và email đặt lại mật khẩu', () => {
  const metrics = new MetricsRegistryService({ runtime: 'worker' });
  let warn: jest.SpiedFunction<Logger['warn']>;

  beforeEach(() => {
    defaultProviderRegistry.replaceSnapshot([], []);
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    defaultProviderRegistry.replaceSnapshot([], []);
    warn.mockRestore();
  });

  it('worker gửi mã OTP qua nhà cung cấp đang cấu hình, không cố định CONSOLE', async () => {
    registerSmtpProvider();
    const { channels, requests } = createRecordingChannels();
    const processor = new CriticalProcessor(createConfig('test'), metrics, undefined, channels);

    const result = await processor.process(
      createJob(QUEUES.SYSTEM_CRITICAL, 'auth.otp.send', otpJobPayload),
    );

    expect(result).toMatchObject({ deliveredCount: 1 });
    expect(requests[0]).toMatchObject({
      providerCode: 'SHOP_SMTP',
      destination: 'customer@example.com',
      body: 'Verification code: 112233',
      metadata: { providerConfig: { smtpHost: 'smtp.shop.example' } },
    });
  });

  it('worker thông báo cũng dùng nhà cung cấp đang cấu hình khi việc không chỉ định', async () => {
    registerSmtpProvider();
    const { channels, requests } = createRecordingChannels();
    const processor = new NotificationsProcessor(
      createConfig('test'),
      metrics,
      undefined,
      channels,
    );
    const recipients = [{ userId: 7, recipientAddress: 'customer@example.com' }];

    await processor.process(
      createJob(QUEUES.SYSTEM_NOTIFICATIONS, 'notifications.dispatch_batch', { recipients }),
    );
    await processor.process(
      createJob(QUEUES.SYSTEM_NOTIFICATIONS, 'notifications.dispatch_batch', {
        recipients,
        providerCode: 'ses',
      }),
    );

    expect(requests.map((request) => request.providerCode)).toEqual(['SHOP_SMTP', 'SES']);
    expect(requests[0]?.metadata).toMatchObject({
      providerConfig: { smtpHost: 'smtp.shop.example' },
    });
  });

  it('nhà cung cấp đang tạm dừng và không có dự phòng thì không gửi qua nó', async () => {
    registerSmtpProvider(PROVIDER_STATUS.PAUSED);
    const { channels, requests } = createRecordingChannels();
    const processor = new CriticalProcessor(createConfig('test'), metrics, undefined, channels);

    await processor.process(createJob(QUEUES.SYSTEM_CRITICAL, 'auth.otp.send', otpJobPayload));

    expect(requests[0]).toMatchObject({
      providerCode: 'CONSOLE',
      metadata: { providerConfig: {} },
    });
  });

  it('production chưa cấu hình nhà cung cấp: không tính là đã gửi và có cảnh báo rõ ràng', async () => {
    const processor = new CriticalProcessor(createConfig('production'), metrics);

    const result = await processor.process(
      createJob(QUEUES.SYSTEM_CRITICAL, 'auth.otp.send', otpJobPayload),
    );

    expect(result).toMatchObject({ deliveredCount: 0 });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('NOT sent'));
  });

  it('delivered chỉ là true khi tin đã vào hàng đợi hoặc đã gửi thật', async () => {
    const { channels, requests } = createRecordingChannels();

    const queued = new DefaultEmailNotificationAdapter(workingQueue, channels);
    expect(await queued.sendOtpEmail(resetEmail)).toMatchObject({ delivered: true });
    expect(requests).toHaveLength(0);

    // Hàng đợi tắt -> gửi ngay trong tiến trình hiện tại
    const direct = new DefaultEmailNotificationAdapter(queueTurnedOff, channels);
    expect(await direct.sendOtpEmail(resetEmail)).toMatchObject({ delivered: true });
    expect(requests[0]).toMatchObject({ destination: 'customer@example.com' });

    // Hàng đợi tắt và chưa có nhà cung cấp -> chỉ ghi log
    const logged = new DefaultEmailNotificationAdapter(queueTurnedOff);
    expect(await logged.sendOtpEmail(resetEmail)).toMatchObject({ delivered: false });

    // Không nối hàng đợi -> chưa gửi gì
    const notConnected = new DefaultSmsOtpProvider();
    expect(
      await notConnected.sendOtpSms({
        userId: 7,
        phone: '0909888777',
        otpCode: '112233',
        expiresInSeconds: 300,
        purpose: 'MFA_SMS_OTP',
      }),
    ).toMatchObject({ delivered: false });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('NOT sent'));
  });

  it('chỉ giả lập lỗi gửi tin ở môi trường test, không áp dụng cho khách hàng thật', async () => {
    const request: ChannelProviderSendRequest = {
      channel: NOTIFICATION_CHANNEL.EMAIL,
      providerCode: 'CONSOLE',
      destination: 'timeout.transient@example.com',
      body: 'Xin chào',
      idempotencyKey: 'key-1',
    };

    const inTest = await new EmailChannelProviderAdapter(createConfig('test')).send(request);
    const inProduction = await new EmailChannelProviderAdapter(createConfig('production')).send(
      request,
    );

    expect(inTest).toMatchObject({ success: false, errorCode: 'PROVIDER_TIMEOUT_503' });
    expect(inProduction).toMatchObject({ success: true, loggedOnly: true });
  });
});
