import { afterEach, describe, expect, it } from '@jest/globals';
import type { CacheInvalidationService } from '@packages/cache/index.js';
import {
  DataGovernanceHookRegistry,
  ExportRegistryService,
  ImportRegistryService,
  ReportRegistryService,
  SearchRegistryService,
  defaultModuleStateRegistry,
  discoverInstalledModules,
} from '@packages/kernel/index.js';
import { ExportsService } from '@modules/exports/index.js';
import { ExportHistoryRepository } from '@modules/exports/repositories/export-history.repository.js';
import { ImportsService } from '@modules/imports/index.js';
import type { ImportHistoryRepository } from '@modules/imports/repositories/import-history.repository.js';
import { ReportsService } from '@modules/reports/index.js';
import type { ReportHistoryRepository } from '@modules/reports/repositories/report-history.repository.js';
import type { ReportScheduleRepository } from '@modules/reports/repositories/report-schedule.repository.js';
import { SearchService } from '@modules/search/index.js';
import { In, type DataSource } from 'typeorm';
import type { SearchSyncHistoryRepository } from '@modules/search/repositories/search-sync-history.repository.js';

type Row = Record<string, unknown> & { id: number };

// Bảng giả đã có sẵn một dòng cũ id = 1, giống database sau khi API khởi động lại
function createOldTable(extra: Record<string, unknown> = {}) {
  const rows = new Map<number, Row>([[1, { id: 1, jobId: 'cu', ...extra }]]);
  const findBy = (key: string, value: unknown) =>
    [...rows.values()].find((row) => row[key] === value) ?? null;
  const repository = {
    findById: async (id: number) => rows.get(id) ?? null,
    findByJobId: async (jobId: string) => findBy('jobId', jobId),
    findByToken: async (token: string) => findBy('downloadToken', token),
    saveEntity: async (partial: Partial<Row>) => {
      const id = partial.id ?? Math.max(0, ...rows.keys()) + 1;
      const saved = { ...rows.get(id), ...partial, id } as Row;
      rows.set(id, saved);
      return saved;
    },
    listFiltered: async (filter?: { actorId?: number }) =>
      [...rows.values()].filter(
        (row) => filter?.actorId === undefined || row['actorId'] === filter.actorId,
      ),
    deleteById: async (id: number) => rows.delete(id),
    findIdsByActor: async (actorId: number) =>
      [...rows.values()].filter((row) => row['actorId'] === actorId).map((row) => row.id),
    deleteByIds: async (ids: readonly number[]) => ids.forEach((id) => rows.delete(id)),
  };
  return { rows, repository };
}

afterEach(() => defaultModuleStateRegistry.resetForTest());

describe('Lịch sử sau khi khởi động lại không ghi đè dòng cũ', () => {
  it('export: thêm dòng mới và đổi ID trong RAM theo database', async () => {
    const { rows, repository } = createOldTable();
    const registry = new ExportRegistryService();
    const service = new ExportsService(repository as unknown as ExportHistoryRepository, registry);
    const record = registry.startExportHistory({
      profileCode: 'users',
      module: 'users',
      format: 'csv',
    });

    await expect(service.persistHistoryRecordToDb(record)).resolves.toBe(2);
    expect(rows.get(1)).toEqual({ id: 1, jobId: 'cu' });
    expect(registry.getHistoryById(2)?.jobId).toBe(record.jobId);
    expect(registry.getHistoryById(1)).toBeNull();
  });

  it('import: thêm dòng mới, kể cả khi worker gửi historyId trùng dòng cũ', async () => {
    const { rows, repository } = createOldTable();
    const registry = new ImportRegistryService();
    const service = new ImportsService(repository as unknown as ImportHistoryRepository, registry);
    const record = registry.startImportHistory({
      profileCode: 'users',
      module: 'users',
      format: 'csv',
      duplicateStrategy: 'SKIP',
      totalRows: 1,
    });

    await expect(service.persistHistoryRecordToDb(record)).resolves.toBe(2);
    await service.syncWorkerProgressToDb({
      historyId: 1,
      jobId: 'job-moi',
      profileCode: 'users',
      module: 'users',
      fileName: 'a.csv',
      format: 'csv',
      duplicateStrategy: 'SKIP',
      status: 'COMPLETED',
      totalRows: 1,
      processedRows: 1,
      createdCount: 1,
      updatedCount: 0,
      skippedCount: 0,
      failedCount: 0,
    });
    expect(rows.get(1)).toEqual({ id: 1, jobId: 'cu' });
    expect(rows.size).toBe(3);
  });

  it('report và search: thêm dòng mới, trả về ID database', async () => {
    const reportTable = createOldTable();
    const reportRegistry = new ReportRegistryService();
    const reports = new ReportsService(
      undefined,
      reportTable.repository as unknown as ReportHistoryRepository,
      reportRegistry,
    );
    const report = reportRegistry.startReportHistory({
      reportCode: 'users.summary_dashboard',
      module: 'users',
      parameters: {} as never,
    });
    await expect(reports.persistHistoryToDb(report)).resolves.toBe(2);
    expect(reportRegistry.getHistoryById(2)?.jobId).toBe(report.jobId);

    const searchTable = createOldTable();
    const searchRegistry = new SearchRegistryService();
    const search = new SearchService(
      undefined,
      searchTable.repository as unknown as SearchSyncHistoryRepository,
      undefined,
      searchRegistry,
    );
    const history = searchRegistry.createSyncHistory({ operation: 'SYNC', module: 'users' });
    await expect(search.persistSyncHistoryToDb(history)).resolves.toBe(2);
    expect(searchTable.rows.get(1)).toEqual({ id: 1, jobId: 'cu' });
    expect(searchRegistry.getSyncHistoryById(history.id)).toBeNull();
  });
});

describe('Chỉ người có quyền đọc mới thấy file export của người khác', () => {
  const stranger = { id: 2, roles: [], permissions: ['codes.read'] };

  it('ẩn lịch sử, chi tiết và link tải; chủ file vẫn tải được', async () => {
    const registry = new ExportRegistryService();
    const service = new ExportsService(undefined, registry);
    const record = registry.startExportHistory({
      profileCode: 'users',
      module: 'users',
      format: 'csv',
      actorId: 1,
    });
    const artifact = registry.storeTemporaryArtifact({
      profileCode: 'users',
      module: 'users',
      fileName: 'a.csv',
      format: 'csv',
      totalExported: 1,
      buffer: Buffer.from('a'),
      actorId: 1,
      historyId: record.id,
      jobId: record.jobId,
    });
    const owner = { ...stranger, id: 1 };
    const reader = { ...stranger, permissions: ['exports.read'] };

    await expect(service.listHistories({}, stranger)).resolves.toEqual([]);
    await expect(service.listHistories({}, reader)).resolves.toHaveLength(1);
    await expect(service.getHistoryById(record.id, stranger)).rejects.toThrow();
    await expect(service.getJobProgress(record.jobId ?? '', stranger)).rejects.toThrow();
    await expect(
      service.downloadTemporaryExport(artifact.token, new Date(), stranger),
    ).rejects.toThrow();
    await expect(
      service.downloadTemporaryExport(artifact.token, new Date(), owner),
    ).resolves.toMatchObject({ fileName: 'a.csv' });

    await expect(service.deleteHistory(record.id, stranger)).rejects.toThrow();
    await expect(service.deleteHistory(record.id, owner)).resolves.toMatchObject({ deleted: true });
  });

  it('lưu lại dòng đã có thì giữ nguyên chủ file', async () => {
    const { rows, repository } = createOldTable({ actorId: 1 });
    const registry = new ExportRegistryService();
    const service = new ExportsService(repository as unknown as ExportHistoryRepository, registry);
    const record = registry.startExportHistory({
      profileCode: 'users',
      module: 'users',
      format: 'csv',
      jobId: 'cu',
      actorId: 2,
    });

    await service.persistHistoryRecordToDb(record);
    expect(rows.get(1)).toMatchObject({ jobId: 'cu', actorId: 1 });
  });
});

describe('Xóa mọi lần xuất file của một người', () => {
  /** Tạo một lần xuất kèm file tạm trong RAM, giống lúc người dùng vừa xuất xong */
  function exportFile(registry: ExportRegistryService, actorId: number) {
    const record = registry.startExportHistory({
      profileCode: 'users',
      module: 'users',
      format: 'csv',
      actorId,
    });
    const artifact = registry.storeTemporaryArtifact({
      profileCode: 'users',
      module: 'users',
      fileName: 'a.csv',
      format: 'csv',
      totalExported: 1,
      buffer: Buffer.from('a'),
      actorId,
      historyId: record.id,
      jobId: record.jobId,
    });
    return { record: registry.getHistoryById(record.id)!, token: artifact.token };
  }

  it('xóa cả database, RAM và file tạm; lần xuất của người khác giữ nguyên', async () => {
    const { rows, repository } = createOldTable({ actorId: 42 });
    const registry = new ExportRegistryService();
    const service = new ExportsService(repository as unknown as ExportHistoryRepository, registry);
    const mine = exportFile(registry, 42);
    const others = exportFile(registry, 7);
    await service.persistHistoryRecordToDb(mine.record);
    const othersId = await service.persistHistoryRecordToDb(others.record);

    await expect(service.eraseHistoriesOfActor(42)).resolves.toEqual({
      erasedCount: 2,
      heldCount: 0,
    });

    expect([...rows.keys()]).toEqual([othersId]);
    await expect(service.listHistories({ actorId: 42 })).resolves.toEqual([]);
    await expect(service.downloadTemporaryExport(mine.token)).rejects.toThrow();
    await expect(service.downloadTemporaryExport(others.token)).resolves.toMatchObject({
      fileName: 'a.csv',
    });
  });

  it('câu lệnh tìm và xóa chỉ trúng dòng của người đó, kể cả dòng đã xóa mềm', async () => {
    const calls: unknown[] = [];
    const table = {
      find: async (options: unknown) => {
        calls.push(options);
        return [{ id: '3' }, { id: '4' }];
      },
      delete: async (where: unknown) => calls.push(where),
    };
    const repository = new ExportHistoryRepository({
      isInitialized: true,
      manager: { getRepository: () => table },
    } as unknown as DataSource);

    await expect(repository.findIdsByActor(42)).resolves.toEqual([3, 4]);
    await repository.deleteByIds([3, 4]);
    await repository.deleteByIds([]);

    expect(calls).toEqual([
      { select: { id: true }, where: { actorId: 42 }, withDeleted: true },
      { id: In([3, 4]) },
    ]);
  });

  it('kho RAM chỉ trả mỗi lượt 200 bản nhưng vẫn xóa hết', async () => {
    const registry = new ExportRegistryService();
    const service = new ExportsService(undefined, registry);
    for (let i = 0; i < 205; i += 1) exportFile(registry, 42);

    await expect(service.eraseHistoriesOfActor(42)).resolves.toMatchObject({ erasedCount: 205 });
    expect(registry.listHistories({ actorId: 42 })).toEqual([]);
  });

  it('bản đang bị tạm giữ pháp lý thì giữ lại trong database', async () => {
    const { rows, repository } = createOldTable({ actorId: 42 });
    rows.set(2, { id: 2, jobId: 'moi', actorId: 42 });
    const governanceHooks = new DataGovernanceHookRegistry();
    governanceHooks.registerLegalHoldGuard({
      checkLegalHold: async ({ resourceType, resourceId }) => ({
        onHold: resourceType === 'exports' && resourceId === 1,
        holds: [],
      }),
      assertNotOnLegalHold: async () => undefined,
    });
    const service = new ExportsService(
      repository as unknown as ExportHistoryRepository,
      new ExportRegistryService(),
      undefined,
      governanceHooks,
    );

    await expect(service.eraseHistoriesOfActor(42)).resolves.toEqual({
      erasedCount: 1,
      heldCount: 1,
    });
    expect([...rows.keys()]).toEqual([1]);
  });

  it('máy chủ khác nhận tin thì cũng bỏ lịch sử và file trong RAM của nó', async () => {
    const sentMessages: Array<{ topic: string; key?: string }> = [];
    const listeners = new Map<string, (message: { key?: string }) => void>();
    const cacheInvalidation = {
      publish: async (topic: string, payload: { key?: string }) => {
        sentMessages.push({ topic, ...payload });
        return true;
      },
      subscribe: (topic: string, listener: (message: { key?: string }) => void) => {
        listeners.set(topic, listener);
      },
    } as unknown as CacheInvalidationService;
    const createServer = (registry: ExportRegistryService) =>
      new ExportsService(undefined, registry, undefined, undefined, undefined, cacheInvalidation);
    const otherRegistry = new ExportRegistryService();
    const otherServer = createServer(otherRegistry);
    otherServer.onModuleInit();
    const { token } = exportFile(otherRegistry, 42);

    await createServer(new ExportRegistryService()).eraseHistoriesOfActor(42);
    expect(sentMessages).toHaveLength(1);
    listeners.get(sentMessages[0]!.topic)?.(sentMessages[0]!);

    expect(otherRegistry.listHistories({ actorId: 42 })).toEqual([]);
    await expect(otherServer.downloadTemporaryExport(token)).rejects.toThrow();
  });
});

describe('Module đã tắt thì không xuất hay báo cáo dữ liệu của nó', () => {
  it('export và report trả lỗi MODULE_DISABLED', async () => {
    defaultModuleStateRegistry.setBootEnabledModules(
      discoverInstalledModules().filter((name) => name !== 'internal-requests'),
    );
    const exportRegistry = new ExportRegistryService();
    exportRegistry.registerWorkerExecutor({
      profileCode: 'internal-requests',
      module: 'internal-requests',
      executeExport: async () => ({ totalExported: 0 }),
    } as never);
    const exportsService = new ExportsService(undefined, exportRegistry);
    await expect(
      exportsService.executeExport('internal-requests', { format: 'csv' } as never),
    ).rejects.toThrow('MODULE_DISABLED');

    const reports = new ReportsService(undefined, undefined, new ReportRegistryService());
    await expect(reports.runReport({ reportCode: 'internal-requests.summary' })).rejects.toThrow(
      'MODULE_DISABLED',
    );
  });

  it('mã báo cáo không có thật vẫn báo không tìm thấy', async () => {
    const reports = new ReportsService(undefined, undefined, new ReportRegistryService());
    await expect(reports.runReport({ reportCode: 'khong-co.that' })).rejects.toThrow(
      'reports.reportNotFound',
    );
  });
});

describe('Lịch báo cáo đã xóa không sống lại', () => {
  it('nạp lại thì bỏ lịch không còn trong database và không tạo dòng mới sau khi chạy', async () => {
    const { rows, repository } = createOldTable();
    rows.clear();
    const registry = new ReportRegistryService();
    const service = new ReportsService(
      repository as unknown as ReportScheduleRepository,
      undefined,
      registry,
    );
    const schedule = registry.createSchedule({
      reportCode: 'users.summary_dashboard',
      module: 'users',
      name: 'Hằng ngày',
      frequency: 'DAILY',
    } as never);

    await service.persistScheduleToDb(schedule);
    expect(rows.size).toBe(0);

    await service.hydrateSchedulesFromDb();
    expect(registry.listSchedules()).toEqual([]);
  });
});

describe('Database từ chối lưu thì API báo lỗi, không báo thành công', () => {
  const dbError = new Error('database refused');
  const refuse = async () => {
    throw dbError;
  };

  it('xóa lịch sử export: báo lỗi và vẫn còn trong RAM', async () => {
    const registry = new ExportRegistryService();
    const service = new ExportsService(
      { deleteById: refuse } as unknown as ExportHistoryRepository,
      registry,
    );
    const record = registry.startExportHistory({
      profileCode: 'users',
      module: 'users',
      format: 'csv',
    });

    await expect(service.deleteHistory(record.id)).rejects.toBe(dbError);
    expect(registry.getHistoryById(record.id)).not.toBeNull();
  });

  it('xóa mọi lần xuất của một người: báo lỗi và vẫn còn trong RAM', async () => {
    const { repository } = createOldTable({ actorId: 42 });
    const registry = new ExportRegistryService();
    const service = new ExportsService(
      { ...repository, deleteByIds: refuse } as unknown as ExportHistoryRepository,
      registry,
    );
    const record = registry.startExportHistory({
      profileCode: 'users',
      module: 'users',
      format: 'csv',
      actorId: 42,
    });

    await expect(service.eraseHistoriesOfActor(42)).rejects.toBe(dbError);
    expect(registry.getHistoryById(record.id)).not.toBeNull();
  });

  it('tạo, sửa, xóa lịch báo cáo: báo lỗi và RAM giữ như trước', async () => {
    const { rows, repository } = createOldTable();
    rows.clear();
    const registry = new ReportRegistryService();
    registry.registerReport({
      code: 'users.summary_dashboard',
      module: 'users',
      name: 'Tổng hợp',
      requiredPermission: 'users.report',
    } as never);
    const service = new ReportsService(
      repository as unknown as ReportScheduleRepository,
      undefined,
      registry,
    );
    const request = { reportCode: 'users.summary_dashboard', name: 'Cũ', frequency: 'DAILY' };
    const saved = await service.createReportSchedule(request as never);

    repository.saveEntity = refuse;
    repository.deleteById = refuse;

    await expect(service.createReportSchedule({ ...request, name: 'Mới' } as never)).rejects.toBe(
      dbError,
    );
    await expect(service.updateReportSchedule(saved.id, { name: 'Sửa' } as never)).rejects.toBe(
      dbError,
    );
    await expect(service.deleteReportSchedule(saved.id)).rejects.toBe(dbError);
    expect(registry.listSchedules().map((s) => s.name)).toEqual(['Cũ']);
  });
});
