import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type DeepPartial } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { SCIM_CLIENT_STATUS } from '../enum/identity-provisioning.enum.js';
import { ScimClientEntity } from '../entities/scim-client.entity.js';

@Injectable()
export class ScimClientRepository extends BaseTypeOrmRepository<ScimClientEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(ScimClientEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo đối tượng client SCIM từ dữ liệu truyền vào, chưa lưu xuống database */
  public create(data: DeepPartial<ScimClientEntity>): ScimClientEntity {
    return this.repository.create(data);
  }

  /** Xóa mềm một client SCIM */
  public async softDeleteEntity(entity: ScimClientEntity): Promise<ScimClientEntity> {
    return this.repository.softRemove(entity);
  }

  /** Tìm client SCIM theo mã, không phân biệt hoa thường; không có thì trả null */
  public async findByCode(code: string): Promise<ScimClientEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { code: code.trim().toLowerCase() },
    });
  }

  /** Tìm client SCIM theo bản băm token để xác thực request gọi vào */
  public async findByTokenHash(tokenHash: string): Promise<ScimClientEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { tokenHash },
    });
  }

  /** Tìm client SCIM theo id, chỉ lấy client đang hoạt động */
  public async findActiveById(id: number): Promise<ScimClientEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { id, status: SCIM_CLIENT_STATUS.ACTIVE },
    });
  }

  /** Lấy tất cả client SCIM chưa bị xóa, theo thứ tự id */
  public async listAll(): Promise<ScimClientEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({ order: { id: 'ASC' } });
  }

  /** Ghi lại lần cuối client SCIM gọi vào: thời điểm và IP */
  public async updateLastUsed(clientId: number, ipAddress: string | null): Promise<void> {
    if (!this.dataSource?.isInitialized) return;
    await this.repository.update(
      { id: Number(clientId) },
      {
        lastUsedAt: new Date(),
        lastUsedIp: ipAddress,
      },
    );
  }
}
