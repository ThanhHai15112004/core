import { Inject, Injectable, Logger, type OnModuleInit, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { HTTP_CLIENT_TOKEN, type HttpClientContract } from '@packages/http-client/index.js';
import {
  NotFoundAppException,
  SearchRegistryService,
  defaultModuleStateRegistry,
  defaultSearchRegistry,
  normalizeSearchText,
  safeJsonParseObject,
  safeJsonParseStringArray,
  type ExternalSearchEngineClientContract,
  type RegisteredSearchableEntity,
  type SearchActorScopeContext,
  type SearchDocumentInput,
  type SearchDocumentRecord,
  type SearchIndexLagReport,
  type SearchQueryResult,
  type SearchSyncHistoryRecord,
  type ZeroResultKeywordStat,
} from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { ISearchPublicService } from '../contracts/index.js';
import { HttpExternalSearchEngineClient } from '../adapters/http-external-search.client.js';
import type { SearchDocumentEntity } from '../entities/search-document.entity.js';
import type { SearchSyncHistoryEntity } from '../entities/search-sync-history.entity.js';
import type { SearchZeroResultKeywordEntity } from '../entities/search-zero-result-keyword.entity.js';
import { SearchDocumentRepository } from '../repositories/search-document.repository.js';
import { SearchSyncHistoryRepository } from '../repositories/search-sync-history.repository.js';
import { SearchZeroResultKeywordRepository } from '../repositories/search-zero-result-keyword.repository.js';
import type {
  ListSearchSyncHistoriesQuery,
  ListSearchableEntitiesQuery,
  ListZeroResultKeywordsQuery,
  RebuildSearchIndexBody,
  SearchGlobalQuery,
  SearchIndexLagQuery,
  SyncSearchIndexBody,
} from '../requests/search.requests.js';

@Injectable()
export class SearchService implements ISearchPublicService, OnModuleInit {
  private readonly logger = new Logger(SearchService.name);
  private readonly searchRegistry: SearchRegistryService;

  constructor(
    @Optional() private readonly documentRepository?: SearchDocumentRepository,
    @Optional() private readonly syncHistoryRepository?: SearchSyncHistoryRepository,
    @Optional() private readonly zeroResultRepository?: SearchZeroResultKeywordRepository,
    @Optional() searchRegistry?: SearchRegistryService,
    @Optional() private readonly config?: CoreConfigService,
    @Optional()
    @Inject(HTTP_CLIENT_TOKEN)
    private readonly httpClient?: HttpClientContract | null,
  ) {
    this.searchRegistry = searchRegistry ?? defaultSearchRegistry;
    this.ensureInjectedSearchAdaptersRegistered();
    this.registerDatabaseSearchDelegates();
    this.autoConfigureExternalSearchClient();
  }

  /** Khi khởi động: nối phần tìm kiếm với database và kết nối máy tìm kiếm ngoài nếu có cấu hình */
  public onModuleInit(): void {
    this.registerDatabaseSearchDelegates();
    this.autoConfigureExternalSearchClient();
  }

  /** Đăng ký máy tìm kiếm ngoài theo cấu hình; đang dùng database hoặc thiếu địa chỉ thì bỏ qua */
  private autoConfigureExternalSearchClient(): void {
    const searchCfg = this.config?.integrations.search;
    if (!searchCfg || searchCfg.driver === 'DATABASE' || !searchCfg.url) {
      return;
    }
    const client = new HttpExternalSearchEngineClient({
      engine: searchCfg.driver,
      baseUrl: searchCfg.url,
      indexPrefix: searchCfg.indexPrefix,
      username: searchCfg.username,
      password: searchCfg.password,
      apiKey: searchCfg.apiKeySecret,
      timeoutMs: searchCfg.timeoutMs,
      httpClient: this.httpClient,
    });
    this.searchRegistry.registerExternalSearchClient(client);
    this.logger.log(
      `[SearchService] Registered ${searchCfg.driver} HTTP search client (${searchCfg.url}, prefix=${searchCfg.indexPrefix})`,
    );
  }

  /** Đăng ký hai hàm tìm và đếm tài liệu trong database để bộ tìm kiếm chung dùng */
  private registerDatabaseSearchDelegates(): void {
    if (!this.documentRepository) return;

    const delegates = {
      queryDocuments: async (
        query: Parameters<SearchDocumentRepository['searchDocuments']>[0],
      ): Promise<readonly SearchDocumentRecord[] | null> => {
        if (
          !this.documentRepository ||
          typeof this.documentRepository.searchDocuments !== 'function'
        ) {
          return null;
        }
        const entities = await this.documentRepository.searchDocuments(query);
        if (entities === null) return null;
        return entities.map((entity) => this.mapDocumentEntityToRecord(entity));
      },
      countDocuments: async (filter?: {
        readonly module?: string | undefined;
        readonly entityType?: string | undefined;
        readonly entityCode?: string | undefined;
      }): Promise<number | null> => {
        if (
          !this.documentRepository ||
          typeof this.documentRepository.countByFilter !== 'function'
        ) {
          return null;
        }
        return this.documentRepository.countByFilter(filter);
      },
      removeDocuments: async (
        entityCode: string,
        documentIds?: readonly (string | number)[],
      ): Promise<number> =>
        (await this.documentRepository?.deleteByEntityAndIds(entityCode, documentIds)) ?? 0,
    };

    this.searchRegistry.registerDatabaseSearchDelegates(delegates);
    if (this.searchRegistry !== defaultSearchRegistry) {
      defaultSearchRegistry.registerDatabaseSearchDelegates(delegates);
    }
  }

  /** Nạp lại danh sách đối tượng cho phép tìm kiếm mà các module đã khai báo */
  private ensureInjectedSearchAdaptersRegistered(): void {
    this.searchRegistry.syncFromManifests();
  }

  /** 8.5.3 — Đăng ký hoặc thay thế client Elasticsearch / OpenSearch tùy chọn lúc runtime */
  public registerExternalSearchClient(client: ExternalSearchEngineClientContract | null): void {
    this.searchRegistry.registerExternalSearchClient(client);
  }

  /** 8.5.1 — Danh sách các thực thể được phép tìm kiếm đã đăng ký theo module */
  public listSearchableEntities(query?: ListSearchableEntitiesQuery): RegisteredSearchableEntity[] {
    this.ensureInjectedSearchAdaptersRegistered();

    return this.searchRegistry.listSearchableEntities({
      ...(query?.module ? { module: query.module } : {}),
      ...(query?.entityType ? { entityType: query.entityType } : {}),
    });
  }

  /** Thêm mới hoặc cập nhật tài liệu vào Search Index & bảng `search_documents` (Thêm / Sửa) */
  public async indexDocuments(
    documents: readonly SearchDocumentInput[],
    actorId?: number | null,
  ): Promise<{
    readonly driverUsed: string;
    readonly indexedCount: number;
    readonly history: SearchSyncHistoryRecord;
  }> {
    this.ensureInjectedSearchAdaptersRegistered();

    const synced = await this.searchRegistry.syncDocuments(documents, {
      actorId: actorId ?? null,
      executionMode: 'SYNC',
    });
    await this.persistSearchDocumentsToDb(documents);
    return { ...synced, history: await this.saveSyncHistory(synced.history) };
  }

  /** Xóa tài liệu khỏi Search Index & bảng `search_documents` theo `entityCode` và `documentIds` (Xóa) */
  public async removeDocuments(
    entityCode: string,
    documentIds?: readonly (string | number)[],
    actorId?: number | null,
  ): Promise<{
    readonly deleted: true;
    readonly entityCode: string;
    readonly removedCount: number;
  }> {
    const cleanCode = entityCode.trim();
    const { removedCount } = await this.searchRegistry.removeDocuments(cleanCode, documentIds);

    const history = this.searchRegistry.createSyncHistory({
      operation: 'REMOVE',
      module: cleanCode.split('.')[0] ?? 'system',
      entityType: cleanCode,
      entityCode: cleanCode,
      driverUsed: this.searchRegistry.getActiveDriver(),
      executionMode: 'SYNC',
      status: 'COMPLETED',
      indexedCount: 0,
      removedCount,
      actorId: actorId ?? null,
    });
    await this.persistSyncHistoryToDb(history);

    return {
      deleted: true,
      entityCode: cleanCode,
      removedCount,
    };
  }

  /**
   * 8.5.1, 8.5.2, 8.5.3, 8.5.6, 8.5.7 & 8.5.8 — Tìm kiếm toàn hệ thống qua `SearchRegistryService`,
   * áp dụng quyền & Data Scope, theo dõi độ trễ Index và lưu thống kê từ khóa 0 kết quả vào DB.
   */
  public async searchGlobal(
    query: SearchGlobalQuery,
    actor?: UserIdentity,
    options?: {
      readonly autoSeedFromDatabase?: boolean | undefined;
      readonly scopeOverride?: SearchActorScopeContext | undefined;
    },
  ): Promise<SearchQueryResult> {
    this.ensureInjectedSearchAdaptersRegistered();

    const targetModule = query.module ?? query.entityCode?.split('.')[0] ?? 'users';
    const executor =
      this.searchRegistry.resolveWorkerExecutor({
        module: targetModule,
        entityCode: query.entityCode,
      }) ??
      defaultSearchRegistry.resolveWorkerExecutor({
        module: targetModule,
        entityCode: query.entityCode,
      });

    const result =
      executor && typeof executor.search === 'function'
        ? await executor.search(query, actor, options)
        : await this.searchRegistry.search(
            query,
            options?.scopeOverride ??
              (actor
                ? {
                    actorId: actor.id,
                    permissions: actor.permissions ?? [],
                    roles: actor.roles ?? [],
                    ...(actor.organizationUnitIds && actor.organizationUnitIds.length > 0
                      ? {
                          organizationUnitId: actor.organizationUnitIds[0],
                          allowedOrganizationUnitIds: actor.organizationUnitIds,
                        }
                      : {}),
                  }
                : undefined),
          );

    if (result.total === 0 && query.keyword.trim().length > 0) {
      const stats = this.searchRegistry.listZeroResultKeywords({ limit: 5 });
      const latest = stats.find((s) => s.normalizedKeyword === query.keyword.trim().toLowerCase());
      if (latest) {
        await this.persistZeroResultStatToDb(latest, actor?.id ?? null);
      }
    }

    return result;
  }

  /** 8.5.4 — Đồng bộ dữ liệu sang Search Index qua `SearchRegistryService` (trực tiếp hoặc chạy bằng Queue `system.heavy`) */
  public async syncSearchIndex(
    body?: SyncSearchIndexBody,
    actor?: UserIdentity,
  ): Promise<SearchSyncHistoryRecord> {
    this.ensureInjectedSearchAdaptersRegistered();
    const targetModule = body?.module ?? body?.entityCode?.split('.')[0] ?? 'users';
    const executor =
      this.searchRegistry.resolveWorkerExecutor({
        module: targetModule,
        entityCode: body?.entityCode,
      }) ??
      defaultSearchRegistry.resolveWorkerExecutor({
        module: targetModule,
        entityCode: body?.entityCode,
      });

    if (executor) {
      const history = await executor.executeSearchJob({
        operation: 'search_sync',
        ...(body?.userIds ? { documentIds: body.userIds } : {}),
        ...(body?.async !== undefined ? { async: body.async } : {}),
        ...(actor?.id !== undefined ? { actorId: actor.id } : {}),
        actor,
        jobId: `sync_${Date.now()}`,
      });
      const savedHistory = await this.saveSyncHistory(history);

      if (!this.runsInBackground(body?.async) && typeof executor.loadDocuments === 'function') {
        const docs = await executor.loadDocuments(body?.userIds);
        await this.persistSearchDocumentsToDb(docs);
      }

      return savedHistory;
    }

    const synced = await this.searchRegistry.syncDocuments([], {
      actorId: actor?.id ?? null,
      executionMode: body?.async ? 'QUEUE' : 'SYNC',
    });
    return this.saveSyncHistory(synced.history);
  }

  /** 8.5.5 — Tạo lại toàn bộ Search Index theo module hoặc loại dữ liệu (`entityType`) qua `SearchRegistryService` */
  public async rebuildSearchIndex(
    body?: RebuildSearchIndexBody,
    actor?: UserIdentity,
  ): Promise<SearchSyncHistoryRecord> {
    this.ensureInjectedSearchAdaptersRegistered();
    const targetModule = body?.module ?? body?.entityCode?.split('.')[0] ?? 'users';
    const executor =
      this.searchRegistry.resolveWorkerExecutor({
        module: targetModule,
        entityCode: body?.entityCode,
      }) ??
      defaultSearchRegistry.resolveWorkerExecutor({
        module: targetModule,
        entityCode: body?.entityCode,
      });

    if (executor) {
      const history = await executor.executeSearchJob({
        operation: 'search_rebuild',
        ...(body?.module ? { module: body.module } : {}),
        ...(body?.entityType ? { entityType: body.entityType } : {}),
        ...(body?.entityCode ? { entityCode: body.entityCode } : {}),
        ...(body?.async !== undefined ? { async: body.async } : {}),
        ...(actor?.id !== undefined ? { actorId: actor.id } : {}),
        actor,
        jobId: `rebuild_${Date.now()}`,
      });
      const savedHistory = await this.saveSyncHistory(history);

      if (!this.runsInBackground(body?.async)) {
        await this.clearSearchDocumentsInDb({
          ...(body?.module ? { module: body.module } : {}),
          ...(body?.entityType ? { entityType: body.entityType } : {}),
          ...(body?.entityCode ? { entityCode: body.entityCode } : {}),
        });
        if (typeof executor.loadDocuments === 'function') {
          const docs = await executor.loadDocuments();
          await this.persistSearchDocumentsToDb(docs);
        }
      }
      return savedHistory;
    }

    const rebuilt = await this.searchRegistry.rebuildIndex({
      ...(body?.module ? { module: body.module } : {}),
      ...(body?.entityType ? { entityType: body.entityType } : {}),
      ...(body?.entityCode ? { entityCode: body.entityCode } : {}),
      actorId: actor?.id ?? null,
      executionMode: body?.async ? 'QUEUE' : 'SYNC',
    });
    return this.saveSyncHistory(rebuilt.history);
  }

  /** Chỉ chạy nền khi người gọi yêu cầu và hàng đợi đang bật; còn lại phải tự lưu kết quả ngay */
  private runsInBackground(async: boolean | undefined): boolean {
    return async === true && defaultModuleStateRegistry.isInfraEnabled('queue');
  }

  /** 8.5.7 — Báo cáo độ trễ cập nhật Search Index (phát hiện kết quả tìm kiếm bị cũ) */
  public getSearchIndexLagReport(query?: SearchIndexLagQuery): SearchIndexLagReport {
    this.searchRegistry.syncFromManifests();

    return this.searchRegistry.getIndexLagReport({
      ...(query?.module ? { module: query.module } : {}),
      ...(query?.entityType ? { entityType: query.entityType } : {}),
      ...(query?.entityCode ? { entityCode: query.entityCode } : {}),
      ...(query?.staleOnly !== undefined ? { staleOnly: query.staleOnly } : {}),
      ...(query?.staleThresholdMs !== undefined
        ? { staleThresholdMs: query.staleThresholdMs }
        : {}),
    });
  }

  /** 8.5.8 — Thống kê các từ khóa tìm kiếm không có kết quả (Zero-Result Keywords) */
  public async listZeroResultKeywords(
    query?: ListZeroResultKeywordsQuery,
  ): Promise<ZeroResultKeywordStat[]> {
    const filter = {
      ...(query?.module ? { module: query.module } : {}),
      ...(query?.entityType ? { entityType: query.entityType } : {}),
      ...(query?.limit !== undefined ? { limit: query.limit } : {}),
    };

    const memList = this.searchRegistry.listZeroResultKeywords(filter);
    if (!this.zeroResultRepository) {
      return memList;
    }

    const dbEntities = await this.zeroResultRepository.listFiltered(filter).catch(() => []);
    if (dbEntities.length === 0) {
      return memList;
    }

    const byKey = new Map<string, ZeroResultKeywordStat>();
    for (const entity of dbEntities) {
      const mapped = this.mapZeroResultEntityToStat(entity);
      byKey.set(
        `${mapped.normalizedKeyword}:${mapped.modules[0] ?? ''}:${mapped.entityTypes[0] ?? ''}`,
        mapped,
      );
    }
    for (const mem of memList) {
      const k = `${mem.normalizedKeyword}:${mem.modules[0] ?? ''}:${mem.entityTypes[0] ?? ''}`;
      if (!byKey.has(k)) {
        byKey.set(k, mem);
      }
    }

    const limit = Math.max(1, Math.min(200, query?.limit ?? 20));
    return [...byKey.values()].sort((a, b) => b.searchCount - a.searchCount).slice(0, limit);
  }

  /** 8.5.4 & 8.5.5 — Xem lịch sử đồng bộ / tạo lại Search Index */
  public async listSearchSyncHistories(
    query?: ListSearchSyncHistoriesQuery,
  ): Promise<SearchSyncHistoryRecord[]> {
    const filter = {
      ...(query?.module ? { module: query.module } : {}),
      ...(query?.operation ? { operation: query.operation } : {}),
      ...(query?.limit !== undefined ? { limit: query.limit } : {}),
    };

    const memList = this.searchRegistry.listSyncHistories(filter);
    if (!this.syncHistoryRepository) {
      return memList;
    }

    const dbEntities = await this.syncHistoryRepository.listFiltered(filter).catch(() => []);
    if (dbEntities.length === 0) {
      return memList;
    }

    const byId = new Map<number, SearchSyncHistoryRecord>();
    for (const entity of dbEntities) {
      const mapped = this.mapSyncHistoryEntityToRecord(entity);
      byId.set(mapped.id, mapped);
    }
    for (const mem of memList) {
      if (!byId.has(mem.id)) {
        byId.set(mem.id, mem);
      }
    }

    const limit = Math.max(1, Math.min(200, query?.limit ?? 50));
    return [...byId.values()].sort((a, b) => b.id - a.id).slice(0, limit);
  }

  /** Xem chi tiết 1 bản ghi lịch sử đồng bộ Search Index theo ID */
  public async getSearchSyncHistoryById(historyId: number): Promise<SearchSyncHistoryRecord> {
    const mem = this.searchRegistry.getSyncHistoryById(historyId);
    if (mem) {
      return mem;
    }

    if (this.syncHistoryRepository) {
      const entity = await this.syncHistoryRepository.findById(historyId).catch((err) => {
        this.logger.warn(
          `Failed to query search sync history #${historyId}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      });
      if (entity) {
        return this.mapSyncHistoryEntityToRecord(entity);
      }
    }

    throw new NotFoundAppException('search.syncHistoryNotFound', { id: historyId });
  }

  /** Xóa 1 bản ghi lịch sử đồng bộ Search Index khỏi Registry và bảng `search_sync_histories` (Xóa) */
  public async deleteSearchSyncHistory(historyId: number): Promise<{
    readonly deleted: true;
    readonly id: number;
  }> {
    // Xóa trong database trước: database từ chối thì báo lỗi, không báo là đã xóa
    const deletedDb = this.syncHistoryRepository
      ? await this.syncHistoryRepository.deleteById(historyId)
      : false;
    const deletedMem = this.searchRegistry.deleteSyncHistory(historyId);

    if (!deletedMem && !deletedDb) {
      throw new NotFoundAppException('search.syncHistoryNotFound', { id: historyId });
    }

    return { deleted: true, id: historyId };
  }

  /** Xóa thống kê từ khóa 0 kết quả khỏi Registry và bảng `search_zero_result_keywords` (Xóa) */
  public async deleteZeroResultKeyword(keywordOrId: string | number): Promise<{
    readonly deleted: true;
    readonly target: string;
  }> {
    const target = String(keywordOrId).trim();
    // Xóa trong database trước: database từ chối thì báo lỗi, không báo là đã xóa
    const deletedDb = this.zeroResultRepository
      ? await this.zeroResultRepository.deleteByIdOrKeyword(keywordOrId)
      : false;
    const deletedMem = this.searchRegistry.deleteZeroResultKeyword(target);

    if (!deletedMem && !deletedDb) {
      throw new NotFoundAppException('search.zeroResultNotFound', { target });
    }

    return { deleted: true, target };
  }

  /** Lưu các tài liệu tìm kiếm vào database, kèm bản chữ không dấu để dễ tìm; lỗi thì bỏ qua, không báo */
  public async persistSearchDocumentsToDb(docs: readonly SearchDocumentInput[]): Promise<void> {
    if (!this.documentRepository || docs.length === 0) return;
    try {
      for (const doc of docs) {
        const documentKey = `${doc.entityCode.trim().toLowerCase()}:${String(doc.id).trim()}`;
        const existing = await this.documentRepository.findByDocumentKey(documentKey);
        const rawSearchable = [
          doc.title,
          doc.subtitle ?? '',
          ...(doc.keywords ?? []),
          doc.searchableText ?? '',
        ]
          .map((part) => String(part ?? '').trim())
          .filter((part) => part.length > 0)
          .join(' ');
        const normalizedSearchable = normalizeSearchText(rawSearchable);
        const combinedSearchable =
          normalizedSearchable && normalizedSearchable !== rawSearchable.toLowerCase()
            ? `${rawSearchable} ${normalizedSearchable}`
            : rawSearchable || doc.title;

        await this.documentRepository.saveEntity({
          ...(existing ? { id: existing.id } : {}),
          documentKey,
          entityCode: doc.entityCode,
          module: doc.module ?? 'users',
          entityType: doc.entityType ?? doc.entityCode,
          entityId: String(doc.id),
          title: doc.title,
          subtitle: doc.subtitle ?? null,
          keywordsJson: JSON.stringify(doc.keywords ?? []),
          searchableText: combinedSearchable,
          ownerId: typeof doc.ownerId === 'number' ? doc.ownerId : null,
          organizationUnitId:
            typeof doc.organizationUnitId === 'number' ? doc.organizationUnitId : null,
          status: doc.status !== undefined && doc.status !== null ? String(doc.status) : null,
          metadataJson: JSON.stringify(doc.metadata ?? {}),
          sourceUpdatedAt: doc.sourceUpdatedAt ? new Date(doc.sourceUpdatedAt) : new Date(),
          indexedAt: doc.indexedAt ? new Date(doc.indexedAt) : new Date(),
        });
      }
    } catch {
      // Fallback an toàn cho môi trường test không bật DB
    }
  }

  /** Xóa tài liệu tìm kiếm trong database theo bộ lọc, trả về số dòng đã xóa; lỗi thì trả 0 */
  public async clearSearchDocumentsInDb(filter?: {
    readonly module?: string | undefined;
    readonly entityType?: string | undefined;
    readonly entityCode?: string | undefined;
  }): Promise<number> {
    if (!this.documentRepository) return 0;
    return this.documentRepository.deleteByFilter(filter).catch(() => 0);
  }

  /** Lưu một lần đồng bộ và trả lại bản ghi mang ID của database */
  private async saveSyncHistory(record: SearchSyncHistoryRecord): Promise<SearchSyncHistoryRecord> {
    const savedId = await this.persistSyncHistoryToDb(record);
    return savedId ? { ...record, id: savedId } : record;
  }

  /** Lưu lịch sử đồng bộ vào database (trùng mã job thì cập nhật), trả về ID database hoặc null */
  public async persistSyncHistoryToDb(record: SearchSyncHistoryRecord): Promise<number | null> {
    if (!this.syncHistoryRepository) return null;
    try {
      const existing =
        record.jobId && typeof this.syncHistoryRepository.findByJobId === 'function'
          ? await this.syncHistoryRepository.findByJobId(record.jobId)
          : null;
      const startedMs = new Date(record.startedAt).getTime();
      const completedMs = record.completedAt ? new Date(record.completedAt).getTime() : null;
      const saved = await this.syncHistoryRepository.saveEntity({
        ...(existing ? { id: existing.id } : {}),
        operation: record.operation,
        module: record.module ?? 'system',
        entityType: record.entityType,
        entityCode: record.entityCode,
        driverUsed: record.driverUsed,
        executionMode: record.executionMode,
        status: record.status,
        indexedCount: record.indexedCount,
        removedCount: record.removedCount,
        jobId: record.jobId,
        actorId: record.actorId,
        errorMessage: record.errorMessage,
        startedAt: new Date(record.startedAt),
        completedAt: record.completedAt ? new Date(record.completedAt) : null,
        durationMs: completedMs !== null ? Math.max(0, completedMs - startedMs) : null,
      });
      // Đã có trong database thì bỏ bản RAM, để xem và xóa theo đúng ID database
      this.searchRegistry.deleteSyncHistory(record.id);
      return Number(saved.id);
    } catch {
      // Fallback an toàn cho môi trường test không bật DB
      return null;
    }
  }

  /** Lưu số lần tìm của từ khóa không ra kết quả vào database; lỗi thì bỏ qua, không báo */
  private async persistZeroResultStatToDb(
    stat: ZeroResultKeywordStat,
    actorId: number | null,
  ): Promise<void> {
    if (!this.zeroResultRepository) return;
    try {
      const primaryModule = stat.modules[0] ?? null;
      const primaryEntityType = stat.entityTypes[0] ?? null;
      const keywordKey = `${stat.normalizedKeyword}|${primaryModule ?? ''}|${primaryEntityType ?? ''}`;
      const existing = await this.zeroResultRepository.findByKeywordKey(keywordKey);
      await this.zeroResultRepository.saveEntity({
        ...(existing ? { id: existing.id } : {}),
        keywordKey,
        keyword: stat.sampleKeyword,
        normalizedKeyword: stat.normalizedKeyword,
        module: primaryModule,
        entityType: primaryEntityType,
        searchCount: stat.searchCount,
        firstSearchedAt: existing?.firstSearchedAt ?? new Date(stat.lastSearchedAt),
        lastSearchedAt: new Date(stat.lastSearchedAt),
        lastActorId: actorId ?? stat.lastActorId,
      });
    } catch {
      // Fallback an toàn cho môi trường test không bật DB
    }
  }

  /** Đổi dòng tài liệu tìm kiếm trong database sang dạng dùng chung, đọc JSON và trả id, trạng thái về số nếu được */
  private mapDocumentEntityToRecord(entity: SearchDocumentEntity): SearchDocumentRecord {
    const keywords = safeJsonParseStringArray(entity.keywordsJson ?? '[]');
    const metadata = safeJsonParseObject<Record<string, unknown>>(entity.metadataJson ?? '{}');
    const parsedNumId = Number(entity.entityId);
    const id: number | string =
      /^\d+$/.test(entity.entityId.trim()) && Number.isSafeInteger(parsedNumId)
        ? parsedNumId
        : entity.entityId;
    const rawStatus = entity.status;
    const parsedNumStatus = rawStatus !== null ? Number(rawStatus) : Number.NaN;
    const status: number | string | null =
      rawStatus === null
        ? null
        : /^\d+$/.test(rawStatus.trim()) && Number.isFinite(parsedNumStatus)
          ? parsedNumStatus
          : rawStatus;

    return {
      documentKey: entity.documentKey,
      id,
      entityCode: entity.entityCode,
      module: entity.module,
      entityType: entity.entityType,
      title: entity.title,
      subtitle: entity.subtitle,
      keywords,
      searchableText: entity.searchableText,
      ownerId: entity.ownerId,
      organizationUnitId: entity.organizationUnitId,
      status,
      metadata,
      sourceUpdatedAt:
        entity.sourceUpdatedAt instanceof Date
          ? entity.sourceUpdatedAt.toISOString()
          : String(entity.sourceUpdatedAt),
      indexedAt:
        entity.indexedAt instanceof Date
          ? entity.indexedAt.toISOString()
          : String(entity.indexedAt),
    };
  }

  /** Đổi dòng lịch sử đồng bộ tìm kiếm trong database sang dạng trả về, ngày giờ thành chuỗi ISO */
  private mapSyncHistoryEntityToRecord(entity: SearchSyncHistoryEntity): SearchSyncHistoryRecord {
    return {
      id: Number(entity.id),
      operation: entity.operation,
      module: entity.module,
      entityType: entity.entityType,
      entityCode: entity.entityCode,
      driverUsed: entity.driverUsed,
      executionMode: entity.executionMode,
      status: entity.status,
      indexedCount: entity.indexedCount,
      removedCount: entity.removedCount,
      jobId: entity.jobId,
      actorId: entity.actorId,
      errorMessage: entity.errorMessage,
      startedAt:
        entity.startedAt instanceof Date
          ? entity.startedAt.toISOString()
          : String(entity.startedAt),
      completedAt:
        entity.completedAt instanceof Date
          ? entity.completedAt.toISOString()
          : entity.completedAt
            ? String(entity.completedAt)
            : null,
    };
  }

  /** Đổi dòng thống kê từ khóa không ra kết quả trong database sang dạng trả về cho báo cáo */
  private mapZeroResultEntityToStat(entity: SearchZeroResultKeywordEntity): ZeroResultKeywordStat {
    return {
      sampleKeyword: entity.keyword,
      normalizedKeyword: entity.normalizedKeyword,
      modules: entity.module ? [entity.module] : [],
      entityTypes: entity.entityType ? [entity.entityType] : [],
      searchCount: entity.searchCount,
      lastSearchedAt:
        entity.lastSearchedAt instanceof Date
          ? entity.lastSearchedAt.toISOString()
          : String(entity.lastSearchedAt),
      lastActorId: entity.lastActorId,
    };
  }
}
