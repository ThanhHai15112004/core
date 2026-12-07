import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestAppException,
  ConflictAppException,
  ExportRegistryService,
  ForbiddenAppException,
  ImportRegistryService,
  SequenceRegistryService,
  SettingRegistryService,
} from '@packages/kernel/index.js';
import { QUEUES, type BaseMessagePublisherProvider } from '@packages/messaging/index.js';
import {
  AuditLogService,
  DATA_SCOPE,
  DataScopeService,
  type UserIdentity,
} from '@packages/security/index.js';
import type { IFilesPublicService } from '@modules/files/index.js';
import type { INotificationsPublicService } from '@modules/notifications/index.js';
import type { InternalRequestEntity } from '@project-modules/internal-requests/entities/internal-request.entity.js';
import { InternalRequestMapper } from '@project-modules/internal-requests/mappers/internal-request.mapper.js';
import type { InternalRequestRepository } from '@project-modules/internal-requests/repositories/internal-request.repository.js';
import { InternalRequestsService } from '@project-modules/internal-requests/services/internal-requests.service.js';

describe('InternalRequestsService (Sample Domain Module — CRUD, RBAC Scope, Files, Notifications, Import/Export & Queue)', () => {
  let store: InternalRequestEntity[];
  let seqId: number;
  let repoMock: InternalRequestRepository;
  let filesMock: IFilesPublicService;
  let notificationsMock: INotificationsPublicService;
  let publisherMock: BaseMessagePublisherProvider;
  let auditLogService: AuditLogService;
  let dataScopeService: DataScopeService;
  let importRegistry: ImportRegistryService;
  let exportRegistry: ExportRegistryService;
  let service: InternalRequestsService;

  const adminActor: UserIdentity = {
    id: 1,
    email: 'admin@core.local',
    roles: ['super_admin'],
    permissions: [
      'internal-requests.read',
      'internal-requests.create',
      'internal-requests.approve',
    ],
    organizationUnitIds: [10],
  };

  const staffActor: UserIdentity = {
    id: 22,
    email: 'staff@core.local',
    roles: ['staff'],
    permissions: ['internal-requests.read', 'internal-requests.create', 'internal-requests.update'],
    organizationUnitIds: [20],
  };

  beforeEach(() => {
    store = [];
    seqId = 1;

    repoMock = {
      findById: jest.fn(async (id: number) => store.find((e) => e.id === Number(id)) ?? null),
      findByCode: jest.fn(async (code: string) => store.find((e) => e.code === code) ?? null),
      saveEntity: jest.fn(async (partial: Partial<InternalRequestEntity>) => {
        if (partial.id) {
          const idx = store.findIndex((e) => e.id === partial.id);
          if (idx >= 0) {
            const updated = {
              ...store[idx]!,
              ...partial,
              updatedAt: new Date(),
            } as InternalRequestEntity;
            store[idx] = updated;
            return updated;
          }
        }
        const now = new Date();
        const created = {
          id: seqId++,
          version: 1,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          ...partial,
        } as InternalRequestEntity;
        store.push(created);
        return created;
      }),
      softDeleteById: jest.fn(async (id: number) => {
        store = store.filter((e) => e.id !== id);
      }),
      findPaginated: jest.fn(async () => ({
        items: store,
        total: store.length,
        nullableTotal: store.length,
        page: 1,
        limit: 20,
        skip: 0,
        take: 20,
        countMode: 'exact' as const,
      })),
      findForExport: jest.fn(async () => store),
      countStats: jest.fn(async () => ({
        total: store.length,
        byStatus: store.reduce<Record<string, number>>((acc, item) => {
          acc[item.statusCode] = (acc[item.statusCode] ?? 0) + 1;
          return acc;
        }, {}),
        totalEstimatedAmount: store.reduce(
          (sum, item) => sum + Number(item.estimatedAmount ?? 0),
          0,
        ),
      })),
    } as unknown as InternalRequestRepository;

    filesMock = {
      ensureActiveFilesExist: jest.fn(async () => []),
      syncEntityFileUsages: jest.fn(async () => undefined),
    } as unknown as IFilesPublicService;

    notificationsMock = {
      dispatch: jest.fn(async () => ({ id: 1 }) as never),
    } as unknown as INotificationsPublicService;

    publisherMock = {
      publish: jest.fn(async (topic: string, payload: unknown) => ({
        id: `job-${topic}-1`,
        topic,
        payload,
        occurredAt: new Date().toISOString(),
      })),
    } as unknown as BaseMessagePublisherProvider;

    auditLogService = new AuditLogService();
    dataScopeService = new DataScopeService();
    dataScopeService.registerRoleScopeResolver(async (roles) =>
      roles.includes('super_admin') ? [DATA_SCOPE.ALL] : [DATA_SCOPE.SELF],
    );

    const sequenceRegistry = new SequenceRegistryService();
    const settingRegistry = new SettingRegistryService();
    importRegistry = new ImportRegistryService();
    exportRegistry = new ExportRegistryService();

    service = new InternalRequestsService(
      repoMock,
      new InternalRequestMapper(),
      dataScopeService,
      auditLogService,
      filesMock,
      notificationsMock,
      publisherMock,
      sequenceRegistry,
      settingRegistry,
      importRegistry,
      exportRegistry,
    );
    service.onModuleInit();
  });

  it('runs complete CRUD + Sequence + File Usage + Audit + Approval + Notification workflow', async () => {
    const created = await service.create(
      {
        title: 'Mua màn hình 4K cho đội Pilot',
        description: 'Phục vụ kiểm thử Operations Console',
        categoryCode: 'PROCUREMENT',
        priorityCode: 'HIGH',
        estimatedAmount: 12000000,
        attachmentFileIds: [101, 102],
      },
      staffActor,
    );

    expect(created.code).toMatch(/^REQ-\d{4}-\d{4}$/);
    expect(created.statusCode).toBe('DRAFT');
    expect(created.attachmentFileIds).toEqual([101, 102]);
    expect(filesMock.ensureActiveFilesExist).toHaveBeenCalledWith([101, 102]);
    expect(filesMock.syncEntityFileUsages).toHaveBeenCalledTimes(1);

    const submitted = await service.submit(created.id, staffActor);
    expect(submitted.statusCode).toBe('PENDING_APPROVAL');
    expect(notificationsMock.dispatch).toHaveBeenCalledTimes(1);

    // Editing a pending request must fail
    await expect(
      service.update(created.id, { title: 'Sửa khi đang chờ duyệt' }, staffActor),
    ).rejects.toThrow(BadRequestAppException);

    // Approve by admin
    const approved = await service.approve(created.id, { note: 'Đã duyệt ngân sách' }, adminActor);
    expect(approved.statusCode).toBe('APPROVED');
    expect(approved.approverId).toBe(adminActor.id);
    expect(notificationsMock.dispatch).toHaveBeenCalledTimes(2);

    // Approved requests cannot transition again or be deleted
    await expect(service.reject(created.id, { note: 'Hủy' }, adminActor)).rejects.toThrow(
      ConflictAppException,
    );
    await expect(service.remove(created.id, adminActor)).rejects.toThrow(BadRequestAppException);
  });

  it('enforces Data Scope isolation between users with SELF scope', async () => {
    const adminReq = await service.create(
      {
        title: 'Yêu cầu mật của Admin',
        categoryCode: 'ACCESS_REQUEST',
        priorityCode: 'URGENT',
      },
      adminActor,
    );

    await expect(service.findById(adminReq.id, staffActor)).rejects.toThrow(ForbiddenAppException);
  });

  it('supports Import template, Preview validation, Sync/Async Import, Sync/Async Export & Worker Registry executors', async () => {
    const template = service.exportImportTemplate('csv');
    expect(template.format).toBe('csv');
    expect(template.csvContent).toContain('REQ-PILOT-001');

    // Preview detects invalid short title row
    const preview = await service.previewImport({
      csvContent: [
        'code,title,categoryCode,priorityCode,estimatedAmount',
        'REQ-IMP-01,Cấp tài khoản staging,ACCESS_REQUEST,HIGH,0',
        'REQ-IMP-02,ab,IT_SUPPORT,LOW,100',
      ].join('\n'),
      duplicateStrategy: 'SKIP',
    });
    expect(preview.validRowsCount).toBe(1);
    expect(preview.invalidRowsCount).toBe(1);

    // Sync bulk import
    const imported = await service.bulkImport(
      {
        csvContent: [
          'code,title,categoryCode,priorityCode,estimatedAmount',
          'REQ-IMP-01,Cấp tài khoản staging,ACCESS_REQUEST,HIGH,0',
        ].join('\n'),
        duplicateStrategy: 'SKIP',
      },
      adminActor,
    );
    expect(imported.importedCount).toBe(1);
    expect(imported.failedCount).toBe(0);

    // Async bulk import publishes to QUEUES.SYSTEM_HEAVY
    const queuedImport = await service.bulkImport(
      {
        items: [{ title: 'Tác vụ import bất đồng bộ qua worker' }],
        async: true,
      },
      adminActor,
    );
    expect(queuedImport.queued).toBe(true);
    expect(publisherMock.publish).toHaveBeenCalledWith(
      'internal-requests.import',
      expect.objectContaining({ operation: 'import', profileCode: 'internal-requests' }),
      QUEUES.SYSTEM_HEAVY,
    );

    // Sync export CSV + Async export Queue
    const exported = await service.exportRequests({ format: 'csv' }, adminActor);
    expect(exported.totalExported).toBe(1);
    expect(exported.csvContent).toContain('REQ-IMP-01');

    const queuedExport = await service.exportRequests({ format: 'xlsx', async: true }, adminActor);
    expect(queuedExport.queued).toBe(true);
    expect(publisherMock.publish).toHaveBeenCalledWith(
      'internal-requests.export',
      expect.objectContaining({ operation: 'export', profileCode: 'internal-requests' }),
      QUEUES.SYSTEM_HEAVY,
    );

    // Verify HeavyJobProcessor worker executors are registered cleanly in ImportRegistryService & ExportRegistryService
    const workerImportExec = importRegistry.resolveWorkerExecutor({
      profileCode: 'internal-requests',
    });
    const workerExportExec = exportRegistry.resolveWorkerExecutor({
      profileCode: 'internal-requests',
    });
    expect(workerImportExec).toBeDefined();
    expect(workerExportExec).toBeDefined();

    const workerImportOut = await workerImportExec!.executeChunkImport({
      items: [{ code: 'REQ-WRK-01', title: 'Imported via Heavy Worker' }],
      actorId: adminActor.id,
    });
    expect(workerImportOut.importedCount).toBe(1);

    const workerExportOut = await workerExportExec!.executeExport({
      format: 'csv',
      actorId: adminActor.id,
      jobId: 'job-test-1',
    });
    expect(workerExportOut.totalExported).toBe(2);
    expect(workerExportOut.csvContent).toContain('REQ-WRK-01');
  });
});
