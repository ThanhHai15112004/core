import { Injectable, Optional } from '@nestjs/common';
import { DataSource, Not } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { FederatedIdentityEntity } from '../entities/federated-identity.entity.js';

@Injectable()
export class FederatedIdentityRepository extends BaseTypeOrmRepository<FederatedIdentityEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(FederatedIdentityEntity, dataSource as DataSource, transactionManager);
  }

  /** Tìm một tài khoản ngoài đã liên kết, chỉ khi nó thuộc đúng người dùng này */
  public async findByIdAndUserId(
    id: number,
    userId: number,
  ): Promise<FederatedIdentityEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { id: Number(id), userId: Number(userId) },
    });
  }

  /** Tìm tài khoản ngoài đã liên kết theo mã người dùng bên nhà cung cấp */
  public async findByProviderSubject(
    providerCode: string,
    issuerUrl: string,
    providerSubject: string,
  ): Promise<FederatedIdentityEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: {
        providerCode: providerCode.trim().toLowerCase(),
        issuerUrl: issuerUrl.trim(),
        providerSubject: providerSubject.trim(),
      },
    });
  }

  /** Lấy các tài khoản ngoài mà người dùng đã liên kết, mới nhất trước */
  public async findByUserId(userId: number): Promise<FederatedIdentityEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { userId: Number(userId) },
      order: { linkedAt: 'DESC', id: 'DESC' },
    });
  }

  /** Đếm số tài khoản ngoài còn lại của người dùng, không tính cái sắp gỡ */
  public async countByUserIdExcluding(userId: number, excludeId: number): Promise<number> {
    if (!this.dataSource?.isInitialized) return 0;
    return this.repository.count({
      where: {
        userId: Number(userId),
        id: Not(Number(excludeId)),
      },
    });
  }

  /** Xóa hẳn một liên kết tài khoản ngoài */
  public async hardDeleteById(id: number): Promise<void> {
    if (!this.dataSource?.isInitialized) return;
    await this.repository.delete({ id: Number(id) });
  }

  /** Xóa hẳn mọi liên kết tài khoản ngoài của một người dùng, trả về số liên kết đã xóa */
  public async hardDeleteByUserId(userId: number): Promise<number> {
    const result = await this.repository.delete({ userId: Number(userId) });
    return Number(result.affected ?? 0);
  }
}
