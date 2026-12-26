import { attachFileUsageSchema } from '@modules/files/requests/files.requests.js';

describe('Dữ liệu gửi lên khi gắn file vào bản ghi', () => {
  const attachTo = (entityId: string) =>
    attachFileUsageSchema.safeParse({ moduleName: 'orders', entityType: 'order', entityId });

  it('nhận mã bản ghi dài tối đa 128 ký tự, bằng cột entity_id trong database', () => {
    expect(attachTo('x'.repeat(128)).success).toBe(true);
    expect(attachTo('x'.repeat(129)).success).toBe(false);
  });
});
