import 'reflect-metadata';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { TransactionManager } from '@packages/database/index.js';
import { SequenceCounterRepository } from '@modules/sequences/repositories/sequence-counter.repository.js';
import { UserRepository } from '@modules/users/repositories/user.repository.js';

/**
 * Viết `transactionManager: TransactionManager | null` thì NestJS không biết phải đưa gì vào,
 * và repository âm thầm ghi ngoài transaction. Phải viết `transactionManager?: TransactionManager`.
 */
describe('Repository nhận được TransactionManager từ NestJS', () => {
  it('viết `transactionManager?: TransactionManager` thì NestJS biết phải đưa gì vào', () => {
    const paramTypes = Reflect.getMetadata('design:paramtypes', UserRepository);
    expect(paramTypes).toContain(TransactionManager);
  });

  it('không file nào trong src viết theo kiểu sai', () => {
    const wrongStyle =
      /@Optional\(\)\s+(?:private |protected |public )?(?:readonly )?transactionManager\??: TransactionManager \| null/;
    // Lớp cha không do NestJS khởi tạo, lớp con tự truyền vào qua `super(...)`
    const baseClass = join(
      'src',
      'packages',
      'database',
      'repository',
      'base-typeorm.repository.ts',
    );

    const wrongFiles = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .map((file) => join('src', file))
      .filter((file) => file.endsWith('.ts') && file !== baseClass)
      .filter((file) => wrongStyle.test(readFileSync(file, 'utf8')));

    expect(wrongFiles).toEqual([]);
  });

  it('trừ bộ đếm mã: luôn chạy ngoài transaction của nơi gọi, để không khóa bộ đếm lâu', () => {
    const paramTypes = Reflect.getMetadata('design:paramtypes', SequenceCounterRepository);
    expect(paramTypes).not.toContain(TransactionManager);
  });
});
