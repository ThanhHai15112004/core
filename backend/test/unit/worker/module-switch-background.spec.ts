import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { DelayedError, UnrecoverableError, type Job } from 'bullmq';
import { CoreConfigService } from '@packages/config/index.js';
import {
  DomainEventBusService,
  ExportRegistryService,
  defaultModuleStateRegistry,
} from '@packages/kernel/index.js';
import { QUEUES, serializeMessage } from '@packages/messaging/index.js';
import { MetricsRegistryService } from '@packages/metrics/index.js';
import { CacheMonitorService } from '@modules/cache-ops/services/cache-monitor.service.js';
import { ComplianceService } from '@modules/compliance/services/compliance.service.js';
import { SiemDispatcherService } from '@modules/incidents-ops/services/siem-dispatcher.service.js';
import { DatabaseMonitorService } from '@modules/database-ops/services/database-monitor.service.js';
import { MessagingMonitorService } from '@modules/messaging-ops/services/messaging-monitor.service.js';
import { AlertEvaluatorService } from '@modules/metrics-ops/services/alert-evaluator.service.js';
import { PerformanceMonitorService } from '@modules/performance/services/performance-monitor.service.js';
import { StorageMonitorService } from '@modules/storage-ops/services/storage-monitor.service.js';
import { UserExportService } from '@modules/users/export/user-export.service.js';
import { WorkerMonitorService } from '@modules/worker-ops/services/worker-monitor.service.js';
import { WorkflowsService } from '@modules/workflows/services/workflows.service.js';
import { SystemProcessor } from '../../../src/apps/worker/processors/system/system.processor.js';

const switchOff = (name: string) => defaultModuleStateRegistry.setModuleRuntimeEnabled(name, false);

function createProcessor(services: Record<number, unknown> = {}): SystemProcessor {
  const args: unknown[] = [
    new CoreConfigService(),
    new MetricsRegistryService({ runtime: 'worker' }),
  ];
  for (const [index, service] of Object.entries(services)) args[Number(index)] = service;
  return new (SystemProcessor as unknown as new (...a: unknown[]) => SystemProcessor)(...args);
}

function createJob(topic: string, extra: Record<string, unknown> = {}) {
  return {
    id: `job-${topic}`,
    name: topic,
    queueName: QUEUES.SYSTEM_EVENTS,
    data: serializeMessage(topic, {}, {}),
    timestamp: Date.now(),
    attemptsMade: 0,
    attemptsStarted: 1,
    opts: { attempts: 1 },
    log: async () => 1,
    updateProgress: async () => undefined,
    moveToDelayed: jest.fn(async () => undefined),
    ...extra,
  };
}

describe('Module đang tắt thì không chạy việc nền và không làm mất việc', () => {
  afterEach(() => defaultModuleStateRegistry.resetForTest());

  it('event bus bỏ qua handler của module đã tắt, vẫn gọi handler có tên lạ', async () => {
    const bus = new DomainEventBusService();
    const called: string[] = [];
    for (const module of ['webhooks', 'siem']) {
      bus.registerHandler({
        id: module,
        module,
        eventPattern: '*',
        handler: async () => {
          called.push(module);
        },
      });
    }
    switchOff('webhooks');

    await bus.publish({ type: 'order.paid', sourceModule: 'payments', payload: {} });

    expect(called).toEqual(['siem']);
  });

  it.each<[string, { prototype: object }]>([
    ['metrics-ops', AlertEvaluatorService],
    ['cache-ops', CacheMonitorService],
    ['database-ops', DatabaseMonitorService],
    ['messaging-ops', MessagingMonitorService],
    ['storage-ops', StorageMonitorService],
    ['worker-ops', WorkerMonitorService],
    ['performance', PerformanceMonitorService],
  ])('tick của %s không đụng tới gì khi module tắt', async (moduleName, Monitor) => {
    // Đối tượng rỗng: tick mà chạy tiếp thì sẽ đọc phải thuộc tính không có và báo lỗi
    const monitor = Object.create(Monitor.prototype) as { tick(): Promise<unknown> };
    switchOff(moduleName);

    await expect(monitor.tick()).resolves.toBeFalsy();
  });

  it('incidents-ops tắt thì sự kiện bảo mật không gửi sang SIEM và không mở sự cố', async () => {
    const dispatchPayload = jest.fn(async () => ({}));
    const ingestAlert = jest.fn(async () => ({}));
    const siem = Object.create(SiemDispatcherService.prototype) as SiemDispatcherService;
    Object.assign(siem, { dispatchPayload, lifecycleService: { ingestAlert } });
    switchOff('incidents-ops');

    await siem.onSecurityEvent(
      { eventTypeName: 'LOGIN_FAILED' } as never,
      { alertCode: 'BRUTE_FORCE' } as never,
    );

    expect(dispatchPayload).not.toHaveBeenCalled();
    expect(ingestAlert).not.toHaveBeenCalled();
  });

  it.each([
    'files.media_process',
    'notifications.dispatch_single',
    'templates.render',
    'database.backfill',
    'users.export',
  ])('job %s được hoãn 10 phút khi module sở hữu đang tắt', async (topic) => {
    for (const name of ['files', 'notification-delivery', 'templates', 'database-ops', 'exports']) {
      switchOff(name);
    }
    const job = createJob(topic);

    await expect(createProcessor().process(job as unknown as Job, 'token-1')).rejects.toThrow(
      DelayedError,
    );

    expect(job.moveToDelayed).toHaveBeenCalledWith(expect.any(Number), 'token-1');
  });

  it('tick định kỳ của module tắt chỉ bỏ lượt; job quá 7 ngày thì báo lỗi rõ', async () => {
    switchOff('webhooks');
    const tick = createJob('webhooks.tick', { repeatJobKey: 'webhooks.tick' });
    const oldJob = createJob('webhooks.delivery', { timestamp: Date.now() - 8 * 86_400_000 });

    await expect(createProcessor().process(tick as unknown as Job)).resolves.toMatchObject({
      skipped: true,
    });
    await expect(createProcessor().process(oldJob as unknown as Job)).rejects.toThrow(
      UnrecoverableError,
    );
    expect(tick.moveToDelayed).not.toHaveBeenCalled();
  });

  it('lượt bảo trì bỏ việc của module tắt, một việc lỗi không chặn việc sau', async () => {
    const files = {
      purgeExpiredTrash: jest.fn(async () => {
        throw new Error('storage down');
      }),
    };
    const workflows = { scanSlaAndNotifyOverdue: jest.fn(async () => ({})) };
    const calendar = { scanAndDispatchReminders: jest.fn(async () => ({ dispatchedCount: 1 })) };
    // Vị trí tham số của constructor: files = 3, workflows = 7, calendar = 8
    const processor = createProcessor({ 3: files, 7: workflows, 8: calendar });
    switchOff('workflows');

    await expect(
      processor.process(createJob('system.maintenance.tick') as unknown as Job),
    ).rejects.toThrow('storage down');

    expect(workflows.scanSlaAndNotifyOverdue).not.toHaveBeenCalled();
    expect(calendar.scanAndDispatchReminders).toHaveBeenCalled();
  });

  it('lượt bảo trì không đụng tới module dự án không chọn, dù module đó bị nạp ké', async () => {
    const files = { purgeExpiredTrash: jest.fn(async () => ({ purgedCount: 1 })) };
    const deliveries = { retryDueDeliveries: jest.fn(async () => ({ retriedCount: 1 })) };
    const calendar = { scanAndDispatchReminders: jest.fn(async () => ({ dispatchedCount: 1 })) };
    // Vị trí tham số của constructor: files = 3, notification-delivery = 4, calendar = 8
    const processor = createProcessor({ 3: files, 4: deliveries, 8: calendar });
    defaultModuleStateRegistry.setBootEnabledModules(['calendar', 'data-governance']);

    await processor.process(createJob('system.maintenance.tick') as unknown as Job);

    expect(files.purgeExpiredTrash).not.toHaveBeenCalled();
    expect(deliveries.retryDueDeliveries).not.toHaveBeenCalled();
    expect(calendar.scanAndDispatchReminders).toHaveBeenCalled();
  });

  it('workflows tắt thì màn phê duyệt cũng không đổi được hồ sơ', async () => {
    let coordinator: { decideStep(id: number, input: unknown): Promise<unknown> } | undefined;
    const approvals = {
      registerInstanceApprovalCoordinator: (value: typeof coordinator) => {
        coordinator = value;
      },
    };
    const args: unknown[] = Array.from({ length: 13 }, () => ({}));
    args.push(approvals, {});
    new (WorkflowsService as unknown as new (...a: unknown[]) => WorkflowsService)(...args);
    switchOff('workflows');

    await expect(coordinator!.decideStep(1, { decision: 'APPROVE' })).rejects.toThrow(
      'MODULE_DISABLED',
    );
  });

  it('cờ compliance.enabled tắt thì lượt quét trả kết quả bỏ qua, không báo lỗi', async () => {
    const service = Object.create(ComplianceService.prototype) as ComplianceService;
    Object.assign(service, {
      settingRegistry: { getNumber: () => 30, getBoolean: () => true, getString: () => '' },
      featureFlagRegistry: { isEnabled: () => false, evaluate: () => ({ enabled: false }) },
    });

    await expect(service.runReviewReminderSweep()).resolves.toMatchObject({ skipped: true });
  });

  it('gửi vào hàng đợi lỗi thì lịch sử export ghi FAILED, không treo QUEUED', async () => {
    const exportRegistry = new ExportRegistryService();
    const service = Object.create(UserExportService.prototype) as UserExportService;
    Object.assign(service, {
      exportRegistry,
      messagePublisher: {
        publish: async () => {
          throw new Error('queue down');
        },
      },
    });

    await expect(service.enqueueUsersExport({} as never)).rejects.toThrow('queue down');

    expect(exportRegistry.listHistories()[0]?.status).toBe('FAILED');
  });
});
