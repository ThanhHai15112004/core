import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { CoreProjectVersionEntity } from '../entities/core-project-version.entity.js';

@Injectable()
export class CoreProjectVersionRepository extends BaseTypeOrmRepository<CoreProjectVersionEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(CoreProjectVersionEntity, dataSource as DataSource, transactionManager);
  }

  public isDatabaseReady(): boolean {
    return Boolean(this.dataSource?.isInitialized || this.transactionManager?.isInTransaction());
  }

  public async findByProjectCodeSafe(
    projectCode: string,
  ): Promise<CoreProjectVersionEntity | null> {
    if (!this.isDatabaseReady()) return null;
    try {
      return await this.repository.findOne({ where: { projectCode } });
    } catch {
      return null;
    }
  }

  public async saveSafe(
    data: Partial<CoreProjectVersionEntity>,
  ): Promise<CoreProjectVersionEntity | null> {
    if (!this.isDatabaseReady()) return null;
    try {
      return await this.saveEntity(data);
    } catch {
      return null;
    }
  }

  public async listAllSafe(): Promise<CoreProjectVersionEntity[]> {
    if (!this.isDatabaseReady()) return [];
    try {
      return await this.repository.find({
        order: { lastReportedAt: 'DESC', id: 'DESC' },
      });
    } catch {
      return [];
    }
  }
}
