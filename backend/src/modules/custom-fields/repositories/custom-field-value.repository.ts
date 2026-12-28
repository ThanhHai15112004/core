import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import {
  CUSTOM_FIELD_DATA_TYPE,
  type CustomFieldDataType,
  type CustomFieldFilterOperator,
} from '@packages/kernel/index.js';
import { CustomFieldValueEntity } from '../entities/custom-field-value.entity.js';

/** Thêm dấu ! trước các ký tự ! % _ để tìm bằng LIKE hiểu đúng nguyên văn, không coi là ký tự đại diện */
function escapeSqlLike(value: string): string {
  return value.replace(/[!%_]/g, (ch) => `!${ch}`);
}

export interface IndexedCustomFieldSqlCondition {
  readonly fieldKey: string;
  readonly dataType: CustomFieldDataType;
  readonly operator: CustomFieldFilterOperator;
  readonly value: unknown;
}

@Injectable()
export class CustomFieldValueRepository extends BaseTypeOrmRepository<CustomFieldValueEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(CustomFieldValueEntity, dataSource as DataSource, transactionManager);
  }

  /** Kiểm tra kết nối DB đã sẵn sàng chưa */
  public isDbAvailable(): boolean {
    return Boolean(this.dataSource?.isInitialized);
  }

  /** Lấy toàn bộ giá trị trường tùy chỉnh của mọi bản ghi; chưa nối DB thì trả về rỗng */
  public async findAllValues(): Promise<CustomFieldValueEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      order: { entityCode: 'ASC', recordId: 'ASC', fieldKey: 'ASC' },
    });
  }

  /** Lấy các giá trị trường tùy chỉnh của một bản ghi */
  public async findByEntityAndRecord(
    entityCode: string,
    recordId: string,
  ): Promise<CustomFieldValueEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: {
        entityCode: entityCode.trim().toLowerCase(),
        recordId: String(recordId).trim(),
      },
    });
  }

  /** Lấy các giá trị trường tùy chỉnh của nhiều bản ghi cùng loại trong một lần truy vấn */
  public async findByEntityAndRecords(
    entityCode: string,
    recordIds: readonly string[],
  ): Promise<CustomFieldValueEntity[]> {
    if (!this.dataSource?.isInitialized || recordIds.length === 0) return [];
    const normalizedIds = [...new Set(recordIds.map((id) => String(id).trim()).filter(Boolean))];
    if (normalizedIds.length === 0) return [];
    return this.repository.find({
      where: {
        entityCode: entityCode.trim().toLowerCase(),
        recordId: In(normalizedIds),
      },
    });
  }

  /**
   * 9.8.7 — Lọc danh sách `record_id` trực tiếp bằng SQL tận dụng 5 composite index trên bảng `custom_field_values`
   * (`value_text`, `value_number`, `value_date`, `value_boolean`, `option_code`).
   */
  public async filterRecordIdsByIndexedConditions(
    entityCode: string,
    conditions: readonly IndexedCustomFieldSqlCondition[],
  ): Promise<string[] | null> {
    if (!this.dataSource?.isInitialized) return null;
    if (conditions.length === 0) return [];

    const cleanEntity = entityCode.trim().toLowerCase();
    let matchedRecordIds: string[] | null = null;

    for (const cond of conditions) {
      const cleanFieldKey = cond.fieldKey.trim().toLowerCase();
      const qb = this.repository
        .createQueryBuilder('v')
        .select('DISTINCT v.record_id', 'recordId')
        .where('v.entity_code = :entityCode', { entityCode: cleanEntity })
        .andWhere('v.field_key = :fieldKey', { fieldKey: cleanFieldKey });

      if (matchedRecordIds !== null) {
        if (matchedRecordIds.length === 0) {
          return [];
        }
        qb.andWhere('v.record_id IN (:...candidateRecordIds)', {
          candidateRecordIds: matchedRecordIds,
        });
      }

      const applied = this.applyIndexedConditionToQueryBuilder(qb, cond);
      if (!applied) {
        return [];
      }

      const rows = await qb.getRawMany<{ recordId: string }>();
      matchedRecordIds = rows
        .map((row) => String(row.recordId ?? '').trim())
        .filter((id) => id.length > 0);
      if (matchedRecordIds.length === 0) {
        return [];
      }
    }

    return matchedRecordIds ?? [];
  }

  /** Thêm một điều kiện lọc theo kiểu dữ liệu của trường vào câu SQL; điều kiện không hợp lệ thì trả về false */
  private applyIndexedConditionToQueryBuilder(
    qb: ReturnType<CustomFieldValueRepository['repository']['createQueryBuilder']>,
    cond: IndexedCustomFieldSqlCondition,
  ): boolean {
    const op = cond.operator ?? 'eq';

    switch (cond.dataType) {
      case CUSTOM_FIELD_DATA_TYPE.NUMBER: {
        if (op === 'in') {
          const list = (
            Array.isArray(cond.value) ? cond.value : String(cond.value ?? '').split(',')
          )
            .map((v) => Number(String(v).trim()))
            .filter((n) => Number.isFinite(n));
          if (list.length === 0) return false;
          qb.andWhere('v.value_number IN (:...numList)', { numList: list });
          return true;
        }
        const num = Number(cond.value);
        if (!Number.isFinite(num)) return false;
        const sqlOp =
          op === 'eq'
            ? '='
            : op === 'ne'
              ? '!='
              : op === 'gt'
                ? '>'
                : op === 'gte'
                  ? '>='
                  : op === 'lt'
                    ? '<'
                    : op === 'lte'
                      ? '<='
                      : null;
        if (!sqlOp) return false;
        qb.andWhere(`v.value_number ${sqlOp} :numVal`, { numVal: num });
        return true;
      }

      case CUSTOM_FIELD_DATA_TYPE.BOOLEAN: {
        const targetBool =
          typeof cond.value === 'boolean'
            ? cond.value
            : String(cond.value ?? '')
                .trim()
                .toLowerCase() === 'true' || String(cond.value ?? '').trim() === '1';
        if (op === 'eq') {
          qb.andWhere('v.value_boolean = :boolVal', { boolVal: targetBool });
          return true;
        }
        if (op === 'ne') {
          qb.andWhere('v.value_boolean != :boolVal', { boolVal: targetBool });
          return true;
        }
        return false;
      }

      case CUSTOM_FIELD_DATA_TYPE.DATE: {
        if (op === 'in') {
          const list = (
            Array.isArray(cond.value) ? cond.value : String(cond.value ?? '').split(',')
          )
            .map((v) => String(v).trim())
            .filter((s) => s.length > 0);
          if (list.length === 0) return false;
          qb.andWhere('v.value_date IN (:...dateList)', { dateList: list });
          return true;
        }
        const strVal = String(cond.value ?? '').trim();
        if (!strVal) return false;
        if (op === 'contains') {
          qb.andWhere("v.value_date LIKE :dateLike ESCAPE '!'", {
            dateLike: `%${escapeSqlLike(strVal)}%`,
          });
          return true;
        }
        const sqlOp =
          op === 'eq'
            ? '='
            : op === 'ne'
              ? '!='
              : op === 'gt'
                ? '>'
                : op === 'gte'
                  ? '>='
                  : op === 'lt'
                    ? '<'
                    : op === 'lte'
                      ? '<='
                      : null;
        if (!sqlOp) return false;
        qb.andWhere(`v.value_date ${sqlOp} :dateVal`, { dateVal: strVal });
        return true;
      }

      case CUSTOM_FIELD_DATA_TYPE.SELECT: {
        if (op === 'in') {
          const list = (
            Array.isArray(cond.value) ? cond.value : String(cond.value ?? '').split(',')
          )
            .map((v) => String(v).trim().toLowerCase())
            .filter((s) => s.length > 0);
          if (list.length === 0) return false;
          qb.andWhere('LOWER(v.option_code) IN (:...optList)', { optList: list });
          return true;
        }
        const optVal = String(cond.value ?? '')
          .trim()
          .toLowerCase();
        if (op === 'contains') {
          qb.andWhere("LOWER(v.option_code) LIKE :optLike ESCAPE '!'", {
            optLike: `%${escapeSqlLike(optVal)}%`,
          });
          return true;
        }
        if (op === 'eq') {
          qb.andWhere('LOWER(v.option_code) = :optVal', { optVal });
          return true;
        }
        if (op === 'ne') {
          qb.andWhere('LOWER(v.option_code) != :optVal', { optVal });
          return true;
        }
        return false;
      }

      case CUSTOM_FIELD_DATA_TYPE.TEXT:
      default: {
        if (op === 'in') {
          const list = (
            Array.isArray(cond.value) ? cond.value : String(cond.value ?? '').split(',')
          )
            .map((v) => String(v).trim().toLowerCase())
            .filter((s) => s.length > 0);
          if (list.length === 0) return false;
          qb.andWhere('LOWER(v.value_text) IN (:...textList)', { textList: list });
          return true;
        }
        const strVal = String(cond.value ?? '').trim();
        if (op === 'contains') {
          qb.andWhere("LOWER(v.value_text) LIKE :textLike ESCAPE '!'", {
            textLike: `%${escapeSqlLike(strVal.toLowerCase())}%`,
          });
          return true;
        }
        if (op === 'eq') {
          qb.andWhere('LOWER(v.value_text) = :textVal', { textVal: strVal.toLowerCase() });
          return true;
        }
        if (op === 'ne') {
          qb.andWhere('LOWER(v.value_text) != :textVal', { textVal: strVal.toLowerCase() });
          return true;
        }
        const sqlOp =
          op === 'gt' ? '>' : op === 'gte' ? '>=' : op === 'lt' ? '<' : op === 'lte' ? '<=' : null;
        if (!sqlOp) return false;
        qb.andWhere(`v.value_text ${sqlOp} :textComp`, { textComp: strVal });
        return true;
      }
    }
  }

  /** Xóa hẳn mọi giá trị trường tùy chỉnh của một bản ghi, trả về số dòng đã xóa */
  public async deleteByEntityAndRecord(entityCode: string, recordId: string): Promise<number> {
    if (!this.dataSource?.isInitialized) return 0;
    const result = await this.repository.delete({
      entityCode: entityCode.trim().toLowerCase(),
      recordId: recordId.trim(),
    });
    return result.affected ?? 0;
  }

  /** Lưu giá trị một trường tùy chỉnh của bản ghi: đã có thì cập nhật, chưa có thì thêm */
  public async upsertValue(
    payload: Partial<CustomFieldValueEntity> & {
      readonly entityCode: string;
      readonly recordId: string;
      readonly fieldKey: string;
    },
  ): Promise<CustomFieldValueEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    const existing = await this.repository.findOne({
      where: {
        entityCode: payload.entityCode.trim().toLowerCase(),
        recordId: String(payload.recordId).trim(),
        fieldKey: payload.fieldKey.trim().toLowerCase(),
      },
    });
    return this.saveEntity({
      ...(existing ? { id: existing.id } : {}),
      ...payload,
    });
  }
}
