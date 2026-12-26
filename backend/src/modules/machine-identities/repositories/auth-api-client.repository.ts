import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { AuthApiClientEntity } from '../entities/auth-api-client.entity.js';

@Injectable()
export class AuthApiClientRepository extends BaseTypeOrmRepository<AuthApiClientEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(AuthApiClientEntity, dataSource, transactionManager);
  }

  /** Tìm API client theo client ID */
  public async findByClientId(clientId: string): Promise<AuthApiClientEntity | null> {
    return this.repository.findOne({
      where: { clientId: clientId.trim() },
    });
  }

  /** Lấy tất cả API client thuộc một tài khoản dịch vụ, xếp theo id */
  public async findByServiceAccountId(serviceAccountId: number): Promise<AuthApiClientEntity[]> {
    return this.repository.find({
      where: { serviceAccountId: Number(serviceAccountId) },
      order: { id: 'ASC' },
    });
  }

  /** Lấy tất cả API client, xếp theo id */
  public async findAllOrdered(): Promise<AuthApiClientEntity[]> {
    return this.repository.find({
      order: { id: 'ASC' },
    });
  }
}
