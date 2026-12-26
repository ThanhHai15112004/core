import {
  BaseHttpClientProvider,
  HttpStatusError,
  type HttpClientContract,
  type HttpMethod,
} from '@packages/http-client/index.js';
import type {
  ExternalSearchEngineClientContract,
  SearchDocumentRecord,
  SearchQueryInput,
} from '@packages/kernel/index.js';

export interface HttpExternalSearchEngineOptions {
  readonly engine: 'ELASTICSEARCH' | 'OPENSEARCH';
  readonly baseUrl: string;
  readonly indexPrefix?: string | undefined;
  readonly username?: string | undefined;
  readonly password?: string | undefined;
  readonly apiKey?: string | undefined;
  readonly timeoutMs?: number | undefined;
  readonly httpClient?: HttpClientContract | null | undefined;
}

interface EsBulkResponse {
  readonly errors?: boolean;
  readonly items?: Array<Record<string, { status?: number; error?: unknown }>>;
}

interface EsDeleteByQueryResponse {
  readonly deleted?: number;
}

interface EsSearchResponse {
  readonly hits?: {
    readonly hits?: Array<{
      readonly _id?: string;
      readonly _source?: Record<string, unknown>;
    }>;
  };
}

/**
 * 8.5.3 — Client HTTP chuẩn cho Elasticsearch / OpenSearch (không phụ thuộc package nặng, 0 CVE).
 * Hỗ trợ `_bulk` NDJSON, `_delete_by_query`, `_search` (multi_match + bool.filter), Basic Auth / ApiKey, timeout và `ping()`.
 */
export class HttpExternalSearchEngineClient implements ExternalSearchEngineClientContract {
  public readonly engine: 'ELASTICSEARCH' | 'OPENSEARCH';
  public readonly indexPrefix: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly authHeader: string | null;
  private readonly httpClient: HttpClientContract;
  private connected: boolean;

  constructor(options: HttpExternalSearchEngineOptions) {
    this.engine = options.engine;
    this.baseUrl = options.baseUrl.trim().replace(/\/+$/, '');
    this.indexPrefix = options.indexPrefix?.trim() || 'core_search';
    this.timeoutMs = Math.max(500, options.timeoutMs ?? 8_000);
    this.httpClient = options.httpClient ?? new BaseHttpClientProvider();
    this.connected = this.baseUrl.length > 0;

    if (options.apiKey?.trim()) {
      this.authHeader = `ApiKey ${options.apiKey.trim()}`;
    } else if (options.username?.trim()) {
      const encoded = Buffer.from(
        `${options.username.trim()}:${options.password ?? ''}`,
        'utf8',
      ).toString('base64');
      this.authHeader = `Basic ${encoded}`;
    } else {
      this.authHeader = null;
    }
  }

  /** Cho biết máy tìm kiếm ngoài còn liên lạc được không, dựa trên lần gọi gần nhất */
  public isConnected(): boolean {
    return this.connected && this.baseUrl.length > 0;
  }

  /** Tạo header cho request gửi tới máy tìm kiếm, kèm thông tin đăng nhập nếu có cấu hình */
  private buildHeaders(contentType: string): Record<string, string> {
    const headers: Record<string, string> = {
      'content-type': contentType,
      accept: 'application/json',
    };
    if (this.authHeader) {
      headers.authorization = this.authHeader;
    }
    return headers;
  }

  /** Gửi một request tới máy tìm kiếm và ghi nhớ còn kết nối không; mất kết nối thì ném lỗi, không tự thử lại */
  private async request(
    path: string,
    init: { method: HttpMethod; contentType?: string; body?: string },
  ): Promise<{ status: number; ok: boolean; text: string }> {
    try {
      const res = await this.httpClient.requestRaw<string>(
        init.method,
        `${this.baseUrl}${path}`,
        init.body,
        {
          service: `search-${this.engine.toLowerCase()}`,
          headers: this.buildHeaders(init.contentType ?? 'application/json'),
          timeoutMs: this.timeoutMs,
          responseType: 'text',
          retry: { maxRetries: 0 },
          skipCircuitBreaker: true,
        },
      );
      const text = typeof res.data === 'string' ? res.data : '';
      this.connected = res.status < 500;
      return { status: res.status, ok: res.status >= 200 && res.status < 300, text };
    } catch (error) {
      if (error instanceof HttpStatusError && error.status !== null) {
        this.connected = error.status < 500;
        return {
          status: error.status,
          ok: false,
          text: error.responseSnippet ?? error.message,
        };
      }
      this.connected = false;
      throw error;
    }
  }

  /** Hỏi thử máy tìm kiếm có đang hoạt động không; trả về đúng/sai, không ném lỗi */
  public async ping(): Promise<boolean> {
    if (!this.baseUrl) return false;
    try {
      const res = await this.request('/_cluster/health', { method: 'GET' });
      this.connected = res.ok;
      return res.ok;
    } catch {
      this.connected = false;
      return false;
    }
  }

  /** Gửi nhiều tài liệu lên máy tìm kiếm trong một lần, trả về số tài liệu được nhận; máy từ chối thì báo lỗi */
  public async bulkIndex(
    indexName: string,
    documents: readonly SearchDocumentRecord[],
  ): Promise<{ readonly indexedCount: number }> {
    if (documents.length === 0) {
      return { indexedCount: 0 };
    }
    const lines: string[] = [];
    for (const doc of documents) {
      lines.push(JSON.stringify({ index: { _index: indexName, _id: doc.documentKey } }));
      lines.push(JSON.stringify(doc));
    }
    const ndjson = `${lines.join('\n')}\n`;

    const res = await this.request(`/${encodeURIComponent(indexName)}/_bulk?refresh=wait_for`, {
      method: 'POST',
      contentType: 'application/x-ndjson',
      body: ndjson,
    });
    if (!res.ok) {
      throw new Error(
        `[${this.engine}] _bulk failed with HTTP ${res.status}: ${res.text.slice(0, 240)}`,
      );
    }
    let indexedCount = documents.length;
    if (res.text.trim().startsWith('{')) {
      const parsed = JSON.parse(res.text) as EsBulkResponse;
      if (Array.isArray(parsed.items)) {
        indexedCount = parsed.items.filter((item) => {
          const action = item.index ?? item.create ?? item.update;
          return action && !action.error && (action.status ?? 200) < 300;
        }).length;
      }
    }
    return { indexedCount };
  }

  /** Xóa tài liệu khỏi máy tìm kiếm theo bộ lọc; không có điều kiện nào thì xóa hết tài liệu trong index */
  public async deleteByQuery(
    indexName: string,
    filter: {
      readonly module?: string | undefined;
      readonly entityType?: string | undefined;
      readonly entityCode?: string | undefined;
      readonly documentIds?: readonly (string | number)[] | undefined;
    },
  ): Promise<{ readonly deletedCount: number }> {
    const mustClauses: Array<Record<string, unknown>> = [];
    if (filter.module) {
      mustClauses.push({ term: { 'module.keyword': filter.module.trim().toLowerCase() } });
    }
    if (filter.entityType) {
      mustClauses.push({ term: { 'entityType.keyword': filter.entityType.trim() } });
    }
    if (filter.entityCode) {
      mustClauses.push({ term: { 'entityCode.keyword': filter.entityCode.trim() } });
    }
    if (filter.documentIds && filter.documentIds.length > 0) {
      mustClauses.push({
        terms: { id: filter.documentIds.map((id) => String(id)) },
      });
    }

    const queryBody =
      mustClauses.length > 0
        ? { query: { bool: { filter: mustClauses } } }
        : { query: { match_all: {} } };

    const res = await this.request(
      `/${encodeURIComponent(indexName)}/_delete_by_query?refresh=true&conflicts=proceed`,
      {
        method: 'POST',
        body: JSON.stringify(queryBody),
      },
    );

    if (res.status === 404) {
      return { deletedCount: 0 };
    }
    if (!res.ok) {
      throw new Error(
        `[${this.engine}] _delete_by_query failed with HTTP ${res.status}: ${res.text.slice(0, 240)}`,
      );
    }

    let deletedCount = 0;
    if (res.text.trim().startsWith('{')) {
      const parsed = JSON.parse(res.text) as EsDeleteByQueryResponse;
      deletedCount = typeof parsed.deleted === 'number' ? parsed.deleted : 0;
    }
    return { deletedCount };
  }

  /** Tìm tài liệu theo từ khóa (cho phép gõ sai nhẹ) và bộ lọc, tối đa 500 kết quả; chưa có index thì trả rỗng */
  public async search(
    indexName: string,
    query: SearchQueryInput,
  ): Promise<readonly SearchDocumentRecord[]> {
    const filters: Array<Record<string, unknown>> = [];
    if (query.module) {
      filters.push({ term: { 'module.keyword': query.module.trim().toLowerCase() } });
    }
    if (query.entityType) {
      filters.push({ term: { 'entityType.keyword': query.entityType.trim() } });
    }
    if (query.entityCode) {
      filters.push({ term: { 'entityCode.keyword': query.entityCode.trim() } });
    }
    if (query.status !== undefined) {
      filters.push({ term: { status: query.status } });
    }
    if (query.organizationUnitId !== undefined) {
      filters.push({ term: { organizationUnitId: query.organizationUnitId } });
    }

    const keyword = query.keyword.trim();
    const mustClause: Array<Record<string, unknown>> = keyword
      ? [
          {
            multi_match: {
              query: keyword,
              fields: ['title^3', 'subtitle^2', 'keywords^2', 'searchableText'],
              type: 'best_fields',
              fuzziness: 'AUTO',
            },
          },
        ]
      : [{ match_all: {} }];

    const size = Math.min(
      500,
      Math.max(20, (query.limit ?? 20) * Math.max(1, query.page ?? 1) * 2),
    );
    const body = {
      size,
      query: {
        bool: {
          must: mustClause,
          ...(filters.length > 0 ? { filter: filters } : {}),
        },
      },
    };

    const res = await this.request(`/${encodeURIComponent(indexName)}/_search`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (res.status === 404) {
      return [];
    }
    if (!res.ok) {
      throw new Error(
        `[${this.engine}] _search failed with HTTP ${res.status}: ${res.text.slice(0, 240)}`,
      );
    }

    if (!res.text.trim().startsWith('{')) {
      return [];
    }
    const parsed = JSON.parse(res.text) as EsSearchResponse;
    const rawHits = parsed.hits?.hits ?? [];
    return rawHits
      .map((hit) => hit._source)
      .filter((src): src is Record<string, unknown> => Boolean(src && typeof src === 'object'))
      .map((src) => ({
        documentKey: String(src.documentKey ?? `${src.entityCode ?? 'unknown'}:${src.id ?? ''}`),
        id:
          typeof src.id === 'number' || typeof src.id === 'string' ? src.id : String(src.id ?? ''),
        entityCode: String(src.entityCode ?? ''),
        module: String(src.module ?? ''),
        entityType: String(src.entityType ?? ''),
        title: String(src.title ?? ''),
        subtitle: typeof src.subtitle === 'string' ? src.subtitle : null,
        keywords: Array.isArray(src.keywords) ? src.keywords.map((k) => String(k)) : [],
        searchableText: String(src.searchableText ?? ''),
        ownerId: typeof src.ownerId === 'number' ? src.ownerId : null,
        organizationUnitId:
          typeof src.organizationUnitId === 'number' ? src.organizationUnitId : null,
        status:
          typeof src.status === 'number' || typeof src.status === 'string' ? src.status : null,
        metadata:
          src.metadata && typeof src.metadata === 'object'
            ? (src.metadata as Record<string, unknown>)
            : {},
        sourceUpdatedAt: String(src.sourceUpdatedAt ?? new Date().toISOString()),
        indexedAt: String(src.indexedAt ?? new Date().toISOString()),
      }));
  }
}
