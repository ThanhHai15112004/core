import { Column, Entity, Index } from 'typeorm';
import { TypeOrmBaseEntity } from '@packages/database/index.js';
import type { ModuleTargetType } from '@packages/kernel/index.js';

@Entity('system_module_states')
@Index('uq_system_module_states_type_key', ['targetType', 'targetKey'], { unique: true })
export class SystemModuleStateEntity extends TypeOrmBaseEntity {
  /** Loại mục tiêu cấu hình: `module` hoặc `infra`. */
  @Index()
  @Column({ name: 'target_type', type: 'varchar', length: 16, default: 'module' })
  public targetType!: ModuleTargetType;

  /** Tên module (vd: `payments`, `workflows`) hoặc khóa hạ tầng (`redis`, `queue`, `metrics`, `tracing`, `cache`). */
  @Column({ name: 'target_key', type: 'varchar', length: 64 })
  public targetKey!: string;

  /** Trạng thái bật/tắt cấu hình trong cơ sở dữ liệu. */
  @Column({ name: 'is_enabled', type: 'boolean', default: true })
  public isEnabled!: boolean;

  /** Khóa không cho phép tắt (áp dụng với nhóm module lõi như `auth`, `users`, `roles`, `permissions`, `settings`, `health`). */
  @Column({ name: 'is_locked', type: 'boolean', default: false })
  public isLocked!: boolean;

  /** Lý do tắt module/hạ tầng (tùy chọn). */
  @Column({ name: 'disabled_reason', type: 'varchar', length: 255, nullable: true })
  public disabledReason?: string | null;

  /** ID người dùng thực hiện cập nhật gần nhất. */
  @Column({ name: 'updated_by', type: 'int', nullable: true })
  public updatedBy?: number | null;
}
