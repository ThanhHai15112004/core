import { SequenceRegistryService } from '@packages/kernel/index.js';
import { RequestContextService } from '@packages/logging/index.js';
import { SequencesService } from '@modules/sequences/services/sequences.service.js';
import { createInMemorySequenceStorage } from '../../fixtures/in-memory-sequences.fixture.js';

const DATABASE_DOWN = new Error('connect ECONNREFUSED 127.0.0.1:3306');
const RULE = { key: 'orders.sales_order', name: 'Mã đơn hàng', prefix: 'ORD' };
const FILE_CODE = 'files.file_code';
const IN_2026 = { at: '2026-10-20T08:00:00.000Z' };

/** Mỗi lần gọi là một tiến trình mới; truyền `storage` để các tiến trình dùng chung database. */
function startProcess(storage = createInMemorySequenceStorage()) {
  const registry = new SequenceRegistryService();
  const service = new SequencesService(
    storage.ruleRepository,
    storage.counterRepository,
    storage.historyRepository,
    storage.transactionManager,
    registry,
  );
  return { ...storage, storage, registry, service };
}

describe('SequencesService — không được báo thành công khi database lỗi', () => {
  it('tạo quy tắc: báo lỗi và quy tắc không được đưa vào sử dụng', async () => {
    const { service, registry, ruleRepository } = startProcess();
    await service.syncManifests();
    ruleRepository.saveEntity = async () => Promise.reject(DATABASE_DOWN);

    await expect(service.createSequenceRule(RULE)).rejects.toBe(DATABASE_DOWN);
    expect(registry.getRule(RULE.key)).toBeNull();
  });

  it('sửa quy tắc: báo lỗi và quy tắc cũ vẫn được dùng', async () => {
    const { service, registry, ruleRepository } = startProcess();
    await service.createSequenceRule(RULE);
    ruleRepository.saveEntity = async () => Promise.reject(DATABASE_DOWN);

    await expect(service.updateSequenceRule(RULE.key, { prefix: 'NEW' })).rejects.toBe(
      DATABASE_DOWN,
    );
    expect(registry.getRule(RULE.key)?.prefix).toBe('ORD');
  });

  it('không ghi được lịch sử thì cũng không lưu quy tắc', async () => {
    const { service, registry, rules, historyRepository } = startProcess();
    historyRepository.saveEntity = async () => Promise.reject(DATABASE_DOWN);

    await expect(service.createSequenceRule(RULE)).rejects.toBe(DATABASE_DOWN);
    expect(rules.has(RULE.key)).toBe(false);
    expect(registry.getRule(RULE.key)).toBeNull();
  });

  it('email hoặc thông tin trình duyệt quá dài: vẫn lưu được, lịch sử chỉ giữ phần vừa cột', async () => {
    const { service, historyRepository } = startProcess();
    const saveHistory = historyRepository.saveEntity;
    const saved: Array<Record<string, unknown>> = [];
    historyRepository.saveEntity = async (row) => {
      saved.push(row as Record<string, unknown>);
      return saveHistory(row);
    };

    const request = { correlationId: 'c'.repeat(300), userAgent: 'u'.repeat(300) };
    const actor = { id: 1, email: 'e'.repeat(250), roles: [], permissions: [] };
    await RequestContextService.runWith(request, () => service.createSequenceRule(RULE, actor));
    expect(saved).toEqual([
      expect.objectContaining({
        actorIdentifier: 'e'.repeat(150),
        userAgent: 'u'.repeat(255),
        correlationId: 'c'.repeat(128),
      }),
    ]);
  });

  it('đọc lịch sử: báo lỗi thay vì trả danh sách trong bộ nhớ', async () => {
    const { service, historyRepository } = startProcess();
    historyRepository.findFiltered = async () => Promise.reject(DATABASE_DOWN);

    await expect(service.listHistory()).rejects.toBe(DATABASE_DOWN);
  });
});

describe('SequencesService — không được cấp mã trùng', () => {
  it('mất kết nối database: báo lỗi, không tự cấp số trong bộ nhớ', async () => {
    const { service, counterRepository } = startProcess();
    await service.createSequenceRule(RULE);
    counterRepository.allocateRange = async () => Promise.reject(DATABASE_DOWN);

    await expect(service.nextCode(RULE.key)).rejects.toBe(DATABASE_DOWN);
  });

  it('khởi động lúc database lỗi: báo lỗi, khi database chạy lại thì nối tiếp số cũ', async () => {
    const before = startProcess();
    const first = await before.registry.nextCode(FILE_CODE, IN_2026);

    const restarted = startProcess(before.storage);
    const { findByKey } = before.ruleRepository;
    before.ruleRepository.findByKey = async () => Promise.reject(DATABASE_DOWN);
    await expect(restarted.registry.nextCode(FILE_CODE, IN_2026)).rejects.toBe(DATABASE_DOWN);

    before.ruleRepository.findByKey = findByKey;
    const second = await restarted.registry.nextCode(FILE_CODE, IN_2026);
    expect(second.sequenceNumber).toBe(first.sequenceNumber + 1);
  });

  it('dữ liệu cũ lưu bộ đếm theo id tạm: nối tiếp số cũ, không đếm lại từ 1', async () => {
    const { service, registry, counterRepository } = startProcess();
    await service.createSequenceRule(RULE);
    await counterRepository.allocateRange({
      sequenceId: 121,
      sequenceKey: RULE.key,
      periodKey: '2026',
      organizationUnitId: null,
      unitScopeKey: 'GLOBAL',
      startValue: 1,
      step: 1,
      count: 3,
    });

    const next = await registry.nextCode(RULE.key, IN_2026);
    expect(next.sequenceNumber).toBe(4);
  });

  it('nhiều yêu cầu đầu tiên đến cùng lúc: yêu cầu nào cũng nhận được mã riêng', async () => {
    const { registry } = startProcess();

    const results = await Promise.all([
      registry.nextCode(FILE_CODE, IN_2026),
      registry.nextCode(FILE_CODE, IN_2026),
      registry.nextCode('calendar.event_code', IN_2026),
    ]);
    expect(new Set(results.map((r) => r.code)).size).toBe(3);
  });
});

describe('SequencesService — quy tắc trong database là bản chuẩn', () => {
  it('mã đầu tiên sau khi khởi động lại dùng đúng cấu hình đã lưu', async () => {
    const before = startProcess();
    await before.service.updateSequenceRule(FILE_CODE, { prefix: 'TL' });

    const restarted = startProcess(before.storage);
    const first = await restarted.registry.nextCode(FILE_CODE, IN_2026);
    expect(first.code).toBe('TL-2026-000001');
  });

  it('tiến trình khác vừa sửa quy tắc: sinh mã, xem và sửa tiếp đều theo bản mới', async () => {
    const processA = startProcess();
    await processA.service.createSequenceRule(RULE);
    const processB = startProcess(processA.storage);
    await processB.service.listSequences();

    await processA.service.updateSequenceRule(RULE.key, { prefix: 'NEW' });

    const generated = await processB.registry.nextCode(RULE.key, IN_2026);
    expect(generated.code).toBe('NEW-2026-000001');
    expect((await processB.service.getSequenceByKey(RULE.key)).prefix).toBe('NEW');
    const listed = await processB.service.listSequences();
    expect(listed.find((r) => r.key === RULE.key)?.prefix).toBe('NEW');

    await processB.service.updateSequenceRule(RULE.key, { name: 'Tên mới' });
    expect(processA.rules.get(RULE.key)?.prefix).toBe('NEW');
    const [lastChange] = await processB.service.listHistory({ sequenceKey: RULE.key });
    expect(lastChange?.oldState).toMatchObject({ prefix: 'NEW', name: RULE.name });
  });

  it('xem trước theo đúng quy tắc đang lưu, kể cả khi tiến trình khác vừa sửa', async () => {
    const processA = startProcess();
    await processA.service.createSequenceRule(RULE);
    const processB = startProcess(processA.storage);
    expect((await processB.service.preview({ key: RULE.key })).sampleCode).toContain('ORD-');

    await processA.service.updateSequenceRule(RULE.key, { prefix: 'NEW' });
    expect((await processB.service.preview({ key: RULE.key })).sampleCode).toContain('NEW-');
  });

  it('số hiện tại: tính cả mã do tiến trình khác vừa cấp', async () => {
    const processA = startProcess();
    await processA.service.createSequenceRule(RULE);
    const processB = startProcess(processA.storage);
    await processB.service.listSequences();

    await processA.registry.nextBatch(RULE.key, 3);

    expect((await processB.service.getSequenceByKey(RULE.key)).currentCounterValue).toBe(3);
    const listed = await processB.service.listSequences();
    expect(listed.find((r) => r.key === RULE.key)?.currentCounterValue).toBe(3);
  });

  it('nạp riêng một quy tắc trước: các quy tắc trong manifest vẫn dùng được', async () => {
    const { service } = startProcess();
    await service.syncManifests([RULE]);

    expect((await service.getSequenceByKey(FILE_CODE)).key).toBe(FILE_CODE);
  });

  it('module khai báo quy tắc trong code: lưu vào database rồi mới cấp số', async () => {
    const { registry, rules } = startProcess();
    const manifestRule = registry.getRule(FILE_CODE)!;
    registry.registerRule({ ...manifestRule, key: 'demo.code_in_code', prefix: 'DEMO' });

    const generated = await registry.nextCode('demo.code_in_code', IN_2026);
    expect(generated.code).toBe('DEMO-2026-000001');
    expect(rules.get('demo.code_in_code')?.prefix).toBe('DEMO');
  });
});
