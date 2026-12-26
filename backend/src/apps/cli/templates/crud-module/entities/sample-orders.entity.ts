import { Column, Entity } from 'typeorm';
import { TypeOrmBaseEntity } from '@packages/database/index.js';

/** Bảng `sample_orders`. Các cột id, created_at, updated_at, deleted_at có sẵn ở lớp cha. */
@Entity({ name: 'sample_orders' })
export class SampleOrdersEntity extends TypeOrmBaseEntity {
  @Column({ name: 'title', type: 'varchar', length: 255 })
  public title!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  public description!: string | null;
}
