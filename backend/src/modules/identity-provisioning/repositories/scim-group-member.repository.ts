import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { ScimGroupMemberEntity } from '../entities/scim-group-member.entity.js';

@Injectable()
export class ScimGroupMemberRepository extends BaseTypeOrmRepository<ScimGroupMemberEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(ScimGroupMemberEntity, dataSource as DataSource, transactionManager);
  }

  /** Lấy danh sách thành viên của một nhóm SCIM */
  public async findByGroupId(scimGroupId: number): Promise<ScimGroupMemberEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { scimGroupId },
      order: { userId: 'ASC' },
    });
  }

  /** Lấy thành viên của nhiều nhóm SCIM trong một lần truy vấn */
  public async findByGroupIds(scimGroupIds: readonly number[]): Promise<ScimGroupMemberEntity[]> {
    if (!this.dataSource?.isInitialized || scimGroupIds.length === 0) return [];
    return this.repository.find({
      where: { scimGroupId: In([...scimGroupIds]) },
      order: { userId: 'ASC' },
    });
  }

  /** Tìm các nhóm mà một người dùng đang tham gia trong một client SCIM */
  public async findByClientAndUserId(
    clientId: number,
    userId: number,
  ): Promise<ScimGroupMemberEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { clientId, userId },
      order: { scimGroupId: 'ASC' },
    });
  }

  /** Lấy nhóm đang tham gia của nhiều người dùng trong một lần truy vấn */
  public async findByClientAndUserIds(
    clientId: number,
    userIds: readonly number[],
  ): Promise<ScimGroupMemberEntity[]> {
    if (!this.dataSource?.isInitialized || userIds.length === 0) return [];
    return this.repository.find({
      where: { clientId, userId: In([...userIds]) },
    });
  }

  /** Lấy toàn bộ thành viên nhóm của một client SCIM */
  public async findByClient(clientId: number): Promise<ScimGroupMemberEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { clientId },
      order: { scimGroupId: 'ASC', userId: 'ASC' },
    });
  }

  /** Thay toàn bộ thành viên nhóm bằng danh sách mới; trả về các id đã lưu, bỏ id sai và trùng */
  public async replaceGroupMembers(
    clientId: number,
    scimGroupId: number,
    userIds: readonly number[],
  ): Promise<number[]> {
    if (!this.dataSource?.isInitialized) return [];
    const normalized = Array.from(
      new Set(userIds.filter((id) => Number.isInteger(id) && id > 0)),
    ).sort((a, b) => a - b);

    await this.repository.delete({ scimGroupId });
    if (normalized.length > 0) {
      const entities = normalized.map((userId) =>
        this.repository.create({
          clientId,
          scimGroupId,
          userId,
        }),
      );
      await this.repository.save(entities);
    }
    return normalized;
  }

  /** Gỡ người dùng khỏi mọi nhóm của một client SCIM, trả về id các nhóm bị ảnh hưởng */
  public async removeUserFromClientGroups(clientId: number, userId: number): Promise<number[]> {
    if (!this.dataSource?.isInitialized) return [];
    const existing = await this.findByClientAndUserId(clientId, userId);
    if (existing.length === 0) return [];
    const affectedGroupIds = existing.map((m) => m.scimGroupId);
    await this.repository.delete({ clientId, userId });
    return affectedGroupIds;
  }

  /** Gỡ người dùng khỏi mọi nhóm của mọi client SCIM */
  public async deleteByUserId(userId: number): Promise<void> {
    await this.repository.delete({ userId });
  }

  /** Xóa hẳn mọi thành viên của một nhóm SCIM */
  public async deleteByGroupId(scimGroupId: number): Promise<void> {
    if (!this.dataSource?.isInitialized) return;
    await this.repository.delete({ scimGroupId });
  }
}
