import 'reflect-metadata';
import type { Type } from '@nestjs/common';
import { PARAMTYPES_METADATA, SELF_DECLARED_DEPS_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ApiModule } from '@apps/api/api.module.js';
import { CliModule } from '@apps/cli/cli.module.js';
import { SchedulerModule } from '@apps/scheduler/scheduler.module.js';
import { HeavyJobProcessor } from '@apps/worker/processors/heavy/heavy-job.processor.js';
import { SystemProcessor } from '@apps/worker/processors/system/system.processor.js';
import { WorkerModule } from '@apps/worker/worker.module.js';
import { REDIS_CLIENT_FACTORY } from '@packages/redis/index.js';
import { mockRedisFactory } from '../../concerns/test-app.concern.js';

/** Khi gặp `X | null`, interface hoặc `import type`, TypeScript chỉ ghi lại một trong các kiểu chung này. */
const TYPES_NEST_CANNOT_RESOLVE: readonly unknown[] = [
  undefined,
  Object,
  Function,
  String,
  Number,
  Boolean,
  Array,
];

/** Được phép không có token. Ghi theo dạng `TênLớp[vị trí tham số]`, kèm tên tham số. */
const ALLOWED_WITHOUT_TOKEN: Record<string, string> = {
  // Chỉ để test tự truyền vào; khi chạy thật luôn dùng giá trị mặc định
  'BaseCacheProvider[3]': 'options',
  'CircuitBreakerRegistry[0]': 'clock',
  'JobMonitoringService[3]': 'injectedProvider',
  'ModuleOwnershipService[0]': 'defaultBackendRoot',
  'PostMigrationVerifierService[3]': 'httpFetch',
  'QueueMonitoringService[4]': 'injectedProvider',
  'SecretService[1]': 'options',
  'VersionCatalogService[0]': 'defaultBackendRoot',
  // UsersModule tự đăng ký 4 việc chạy nền này, worker không cần nhận qua constructor
  'HeavyJobProcessor[3]': 'userImportService',
  'HeavyJobProcessor[5]': 'userExportService',
  'HeavyJobProcessor[6]': 'userReportService',
  'HeavyJobProcessor[7]': 'userSearchService',
  // PasswordService gắn vào sau qua `setSecuritySettingsService` (hai module không import vòng được)
  'SessionService[5]': 'securitySettingsService',
  // Lớp của chính NestJS
  'Logger[0]': 'context',
  'Logger[1]': 'options',
  'ParseIntPipe[0]': 'options',
};

/**
 * Tham số bị bỏ trống nhưng CHỦ Ý giữ nguyên: bật lên là hệ thống gửi ra ngoài thật hoặc chạy khác đi.
 * Chỉ bật khi chủ dự án duyệt, bật xong thì xoá dòng đó; không thêm dòng mới vào đây.
 */
const WAITING_FOR_APPROVAL: Record<string, string> = {
  // Đọc được `.env` thì sẽ gửi e-mail, SMS, push thật ra ngoài
  'EmailChannelProviderAdapter[0]': 'config',
  'PushChannelProviderAdapter[0]': 'config',
  'SmsChannelProviderAdapter[0]': 'config',
  // Đọc được `.env` thì sẽ gọi lịch Google/Microsoft thật
  'CalendarService[11]': 'config',
  // Worker luôn gửi OTP bằng kênh CONSOLE nên mã không tới người dùng mà lại nằm trong Redis
  'DefaultEmailNotificationAdapter[0]': 'messagePublisher',
  'DefaultSmsOtpProvider[0]': 'messagePublisher',
  // Xuất nền bỏ qua bước làm sạch file CSV
  'UserExportService[5]': 'messagePublisher',
  // Mật khẩu mặc định của người dùng mới sẽ nằm trong Redis
  'UserImportService[5]': 'messagePublisher',
  // API trả `QUEUED` thay vì kết quả ngay như hiện nay
  'UserReportService[5]': 'messagePublisher',
  'UserSearchService[3]': 'messagePublisher',
  // Mỗi lần tải file lớn hoặc chờ quét sẽ đẩy thêm một việc vào hàng đợi
  'FilesService[13]': 'messagePublisher',
};

/**
 * Trả về các tham số constructor không có kiểu hoặc token, NestJS sẽ âm thầm truyền `undefined`.
 * Không kiểm tra module có nạp provider hay không: tham số `@Optional` thiếu provider vẫn là `undefined`.
 */
function findParamsWithoutToken(providerClass: Type): string[] {
  const paramTypes: unknown[] = Reflect.getMetadata(PARAMTYPES_METADATA, providerClass) ?? [];
  const injectedByToken: { index: number }[] =
    Reflect.getMetadata(SELF_DECLARED_DEPS_METADATA, providerClass) ?? [];
  const indexesWithToken = new Set(injectedByToken.map(({ index }) => index));

  return paramTypes.flatMap((type, index) =>
    !indexesWithToken.has(index) && TYPES_NEST_CANNOT_RESOLVE.includes(type)
      ? [`${providerClass.name}[${index}]`]
      : [],
  );
}

/** Nạp một runtime như khi chạy thật rồi kiểm tra mọi lớp mà NestJS khởi tạo trong đó. */
async function scanRuntime(rootModule: Type): Promise<string[]> {
  const app = await Test.createTestingModule({ imports: [rootModule] })
    .overrideProvider(REDIS_CLIENT_FACTORY)
    .useValue(mockRedisFactory)
    .compile();

  const found: string[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    const wrappers = [
      ...module.providers.values(),
      ...module.controllers.values(),
      ...module.injectables.values(),
    ];
    for (const wrapper of wrappers) {
      if (!wrapper.isNotMetatype) found.push(...findParamsWithoutToken(wrapper.metatype as Type));
    }
  }
  await app.close();
  return found;
}

describe('Mọi tham số constructor đều có kiểu hoặc token để NestJS tìm provider', () => {
  it('không tham số nào mất kiểu do `X | null`, interface hoặc `import type` (sửa bằng `ten?: TenLop` hoặc thêm `@Inject(TOKEN)`)', async () => {
    const found = new Set<string>();
    for (const rootModule of [ApiModule, WorkerModule, SchedulerModule, CliModule]) {
      for (const param of await scanRuntime(rootModule)) found.add(param);
    }

    expect([...found].sort()).toEqual(
      Object.keys({ ...ALLOWED_WITHOUT_TOKEN, ...WAITING_FOR_APPROVAL }).sort(),
    );
  }, 60_000);

  it('worker nhận được dịch vụ của các module tùy chọn; thiếu token thì việc nền bị bỏ mà không báo lỗi', async () => {
    const app = await Test.createTestingModule({ imports: [WorkerModule] })
      .overrideProvider(REDIS_CLIENT_FACTORY)
      .useValue(mockRedisFactory)
      .compile();

    expect(app.get(SystemProcessor)).toMatchObject({
      notificationChannelsService: expect.anything(),
      workflowsService: expect.anything(),
      calendarService: expect.anything(),
    });
    expect(app.get(HeavyJobProcessor)).toMatchObject({ backfillOrchestrator: expect.anything() });
    await app.close();
  }, 60_000);
});
