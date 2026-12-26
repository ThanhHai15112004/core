import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type DeepPartial } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { ComplianceVendorDataAssessmentEntity } from '../entities/compliance-vendor-data-assessment.entity.js';

@Injectable()
export class ComplianceVendorDataAssessmentRepository extends BaseTypeOrmRepository<ComplianceVendorDataAssessmentEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(ComplianceVendorDataAssessmentEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo đối tượng đánh giá dữ liệu của nhà cung cấp trên RAM, chưa lưu vào DB */
  public create(
    data: DeepPartial<ComplianceVendorDataAssessmentEntity>,
  ): ComplianceVendorDataAssessmentEntity {
    return this.repository.create(data);
  }

  /** Xóa mềm một bản đánh giá dữ liệu của nhà cung cấp */
  public async softDeleteEntity(
    entity: ComplianceVendorDataAssessmentEntity,
  ): Promise<ComplianceVendorDataAssessmentEntity> {
    return this.repository.softRemove(entity);
  }

  /** Lấy toàn bộ bản đánh giá dữ liệu của các nhà cung cấp; chưa kết nối DB thì trả rỗng */
  public async findAll(): Promise<ComplianceVendorDataAssessmentEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({ order: { id: 'DESC' } });
  }

  /** Lấy các bản đánh giá dữ liệu của một nhà cung cấp, mới nhất trước */
  public async findByVendorId(vendorId: number): Promise<ComplianceVendorDataAssessmentEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { vendorId },
      order: { id: 'DESC' },
    });
  }
}
