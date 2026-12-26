import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { normalizeSearchText, type SearchQueryInput } from '@packages/kernel/index.js';
import { SearchDocumentEntity } from '../entities/search-document.entity.js';

/** Vô hiệu các ký tự !, %, _ trong từ khóa để câu LIKE của SQL coi chúng là ký tự bình thường */
function escapeSqlLikePattern(value: string): string {
  return value.replace(/[!%_]/g, (ch) => `!${ch}`);
}

@Injectable()
export class SearchDocumentRepository extends BaseTypeOrmRepository<SearchDocumentEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(SearchDocumentEntity, dataSource as DataSource, transactionManager);
  }

  /** Cho biết database đã kết nối xong và dùng được chưa */
  public isDbAvailable(): boolean {
    return Boolean(this.dataSource?.isInitialized);
  }

  /** Đếm tài liệu tìm kiếm trong database theo module, loại và mã đối tượng; chưa nối database thì trả null */
  public async countByFilter(filter?: {
    readonly module?: string | undefined;
    readonly entityType?: string | undefined;
    readonly entityCode?: string | undefined;
  }): Promise<number | null> {
    if (!this.dataSource?.isInitialized) return null;
    const qb = this.repository.createQueryBuilder('d');
    if (filter?.module) {
      qb.andWhere('LOWER(d.module) = :module', { module: filter.module.trim().toLowerCase() });
    }
    if (filter?.entityType) {
      qb.andWhere('LOWER(d.entity_type) = :entityType', {
        entityType: filter.entityType.trim().toLowerCase(),
      });
    }
    if (filter?.entityCode) {
      qb.andWhere('LOWER(d.entity_code) = :entityCode', {
        entityCode: filter.entityCode.trim().toLowerCase(),
      });
    }
    return qb.getCount();
  }

  /**
   * 8.5.2 — Truy vấn SQL trực tiếp trên bảng `search_documents` với tham số hóa an toàn,
   * hỗ trợ lọc theo module/entityType/entityCode/status/organizationUnitId và từ khóa tiếng Việt không dấu.
   */
  public async searchDocuments(
    query: SearchQueryInput,
    maxCandidates = 500,
  ): Promise<SearchDocumentEntity[] | null> {
    if (!this.dataSource?.isInitialized) return null;

    const qb = this.repository
      .createQueryBuilder('d')
      .orderBy('d.indexed_at', 'DESC')
      .addOrderBy('d.id', 'ASC');

    if (query.module?.trim()) {
      qb.andWhere('LOWER(d.module) = :module', { module: query.module.trim().toLowerCase() });
    }
    if (query.entityType?.trim()) {
      qb.andWhere('LOWER(d.entity_type) = :entityType', {
        entityType: query.entityType.trim().toLowerCase(),
      });
    }
    if (query.entityCode?.trim()) {
      qb.andWhere('LOWER(d.entity_code) = :entityCode', {
        entityCode: query.entityCode.trim().toLowerCase(),
      });
    }
    if (query.status !== undefined && query.status !== null && String(query.status).trim() !== '') {
      qb.andWhere('d.status = :status', { status: String(query.status).trim() });
    }
    if (query.organizationUnitId !== undefined && query.organizationUnitId !== null) {
      qb.andWhere('d.organization_unit_id = :organizationUnitId', {
        organizationUnitId: query.organizationUnitId,
      });
    }

    const rawKeyword = String(query.keyword ?? '').trim();
    const normalizedKeyword = normalizeSearchText(rawKeyword);
    const tokens = normalizedKeyword
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0)
      .slice(0, 8);
    const rawTokens = rawKeyword
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0)
      .slice(0, 8);

    for (let idx = 0; idx < tokens.length; idx += 1) {
      const normTok = tokens[idx]!;
      const rawTok = rawTokens[idx] ?? normTok;
      const normParam = `normTok_${idx}`;
      const rawParam = `rawTok_${idx}`;
      const escapedNorm = `%${escapeSqlLikePattern(normTok)}%`;
      const escapedRaw = `%${escapeSqlLikePattern(rawTok)}%`;
      if (escapedNorm === escapedRaw) {
        qb.andWhere(
          `(LOWER(d.title) LIKE :${normParam} ESCAPE '!' OR LOWER(COALESCE(d.subtitle, '')) LIKE :${normParam} ESCAPE '!' OR LOWER(d.searchable_text) LIKE :${normParam} ESCAPE '!')`,
          { [normParam]: escapedNorm },
        );
      } else {
        qb.andWhere(
          `(LOWER(d.title) LIKE :${rawParam} ESCAPE '!' OR LOWER(COALESCE(d.subtitle, '')) LIKE :${rawParam} ESCAPE '!' OR LOWER(d.searchable_text) LIKE :${rawParam} ESCAPE '!' OR LOWER(d.searchable_text) LIKE :${normParam} ESCAPE '!')`,
          { [rawParam]: escapedRaw, [normParam]: escapedNorm },
        );
      }
    }

    qb.take(Math.max(1, Math.min(1000, maxCandidates)));
    return qb.getMany();
  }

  /** Tìm một tài liệu tìm kiếm theo khóa của nó; không có hoặc chưa nối database thì trả null */
  public async findByDocumentKey(documentKey: string): Promise<SearchDocumentEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({ where: { documentKey: documentKey.trim() } });
  }

  /** Lưu tài liệu tìm kiếm: khóa đã có thì cập nhật, chưa có thì thêm mới; chưa nối database thì bỏ qua */
  public async upsertDocument(
    payload: Partial<SearchDocumentEntity> & { readonly documentKey: string },
  ): Promise<SearchDocumentEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    const existing = await this.findByDocumentKey(payload.documentKey);
    return this.saveEntity({
      ...(existing ? { id: existing.id } : {}),
      ...payload,
    });
  }

  /** Xóa hẳn một tài liệu tìm kiếm theo khóa, trả về có xóa được hay không */
  public async deleteByDocumentKey(documentKey: string): Promise<boolean> {
    if (!this.dataSource?.isInitialized) return false;
    const res = await this.repository.delete({ documentKey: documentKey.trim() });
    return (res.affected ?? 0) > 0;
  }

  /** Xóa tài liệu tìm kiếm của các bản ghi chỉ định; không đưa id thì xóa hết tài liệu của loại đối tượng đó */
  public async deleteByEntityAndIds(
    entityCode: string,
    entityIds?: readonly (string | number)[],
  ): Promise<number> {
    if (!this.dataSource?.isInitialized) return 0;
    const normalizedCode = entityCode.trim().toLowerCase();
    const qb = this.repository
      .createQueryBuilder()
      .delete()
      .from(SearchDocumentEntity)
      .where('LOWER(entity_code) = :entityCode', { entityCode: normalizedCode });

    if (entityIds && entityIds.length > 0) {
      qb.andWhere('entity_id IN (:...entityIds)', {
        entityIds: entityIds.map((id) => String(id).trim()),
      });
    }

    const res = await qb.execute();
    return res.affected ?? 0;
  }

  /** Xóa tài liệu tìm kiếm theo module, loại, mã đối tượng; không có bộ lọc thì xóa toàn bộ */
  public async deleteByFilter(filter?: {
    readonly module?: string | undefined;
    readonly entityType?: string | undefined;
    readonly entityCode?: string | undefined;
  }): Promise<number> {
    if (!this.dataSource?.isInitialized) return 0;
    const qb = this.repository.createQueryBuilder().delete().from(SearchDocumentEntity);
    if (filter?.module) {
      qb.andWhere('LOWER(module) = :module', { module: filter.module.trim().toLowerCase() });
    }
    if (filter?.entityType) {
      qb.andWhere('LOWER(entity_type) = :entityType', {
        entityType: filter.entityType.trim().toLowerCase(),
      });
    }
    if (filter?.entityCode) {
      qb.andWhere('LOWER(entity_code) = :entityCode', {
        entityCode: filter.entityCode.trim().toLowerCase(),
      });
    }
    const res = await qb.execute();
    return res.affected ?? 0;
  }
}
