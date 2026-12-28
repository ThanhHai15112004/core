import { jest } from '@jest/globals';
import { BadRequestAppException, NotFoundAppException } from '@packages/kernel/index.js';
import { CommentsService } from '@modules/comments/services/comments.service.js';
import { createInMemoryCommentStorage } from '../../fixtures/in-memory-comments.fixture.js';

const DATABASE_DOWN = new Error('connect ECONNREFUSED 127.0.0.1:3306');
const RECORD = { entityType: 'contract', entityId: 'CT-1' };

function createService(storage = createInMemoryCommentStorage()) {
  const dispatch = jest.fn(async () => undefined);
  const syncEntityFileUsages = jest.fn(async () => undefined);
  const files = {
    ensureActiveFilesExist: async () => [],
    findByIds: async () => [],
    syncEntityFileUsages,
  };
  const service = new CommentsService(
    storage.commentRepository,
    storage.historyRepository,
    storage.transactionManager,
    null,
    { dispatch } as never,
    files as never,
  );
  return { ...storage, storage, service, dispatch, syncEntityFileUsages };
}

describe('CommentsService — không được báo thành công khi database lỗi', () => {
  it('tạo: báo lỗi và không gửi thông báo nhắc tên', async () => {
    const { service, commentRepository, dispatch } = createService();
    commentRepository.createComment = async () => Promise.reject(DATABASE_DOWN);

    await expect(
      service.createComment({ ...RECORD, content: 'Nhờ @20 xem giúp', isInternal: false }),
    ).rejects.toBe(DATABASE_DOWN);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('tạo: không ghi nhận được tệp đính kèm thì cũng không lưu bình luận', async () => {
    const { service, comments, syncEntityFileUsages } = createService();
    syncEntityFileUsages.mockRejectedValue(DATABASE_DOWN);

    await expect(
      service.createComment({
        ...RECORD,
        content: 'Có tệp',
        isInternal: false,
        attachmentFileIds: [7],
      }),
    ).rejects.toBe(DATABASE_DOWN);
    expect(comments.size).toBe(0);
  });

  it('chưa cài module files thì từ chối tệp đính kèm, bình luận không có tệp vẫn lưu được', async () => {
    const { service, comments } = createService();
    Object.assign(service, { filesPublicService: null });
    const input = { ...RECORD, content: 'Xem giúp', isInternal: false };

    await expect(service.createComment({ ...input, attachmentFileIds: [7] })).rejects.toMatchObject(
      {
        code: 'MODULE_NOT_INSTALLED',
      },
    );
    expect(comments.size).toBe(0);
    await service.createComment(input);
    expect(comments.size).toBe(1);
  });

  it('sửa: lưu nội dung mới lỗi thì giữ nguyên nội dung cũ và không ghi lịch sử thừa', async () => {
    const { service, histories, commentRepository } = createService();
    const comment = await service.createComment({ ...RECORD, content: 'Cũ', isInternal: false });
    commentRepository.saveEntity = async () => Promise.reject(DATABASE_DOWN);

    await expect(service.updateComment(comment.id, { content: 'Mới' })).rejects.toBe(DATABASE_DOWN);
    const [current] = await service.listComments(RECORD);
    expect(current?.content).toBe('Cũ');
    expect(histories.size).toBe(0);
  });

  it('sửa: không ghi nhận được tệp đính kèm thì giữ nguyên bình luận cũ', async () => {
    const { service, histories, syncEntityFileUsages } = createService();
    const comment = await service.createComment({ ...RECORD, content: 'Cũ', isInternal: false });
    syncEntityFileUsages.mockRejectedValue(DATABASE_DOWN);

    await expect(
      service.updateComment(comment.id, { content: 'Mới', attachmentFileIds: [7] }),
    ).rejects.toBe(DATABASE_DOWN);
    const [current] = await service.listComments(RECORD);
    expect(current).toMatchObject({ content: 'Cũ', attachmentFileIds: [] });
    expect(histories.size).toBe(0);
  });

  it('xóa: báo lỗi và bình luận vẫn còn', async () => {
    const { service, commentRepository } = createService();
    const comment = await service.createComment({ ...RECORD, content: 'Còn', isInternal: false });
    commentRepository.saveEntity = async () => Promise.reject(DATABASE_DOWN);

    await expect(service.deleteComment(comment.id)).rejects.toBe(DATABASE_DOWN);
    expect(await service.listComments(RECORD)).toHaveLength(1);
  });

  it('đọc danh sách và dòng thời gian: báo lỗi thay vì trả dữ liệu cũ', async () => {
    const { service, commentRepository } = createService();
    await service.createComment({ ...RECORD, content: 'Cũ', isInternal: false });
    commentRepository.findByRecordOrInstance = async () => Promise.reject(DATABASE_DOWN);

    await expect(service.listComments(RECORD)).rejects.toBe(DATABASE_DOWN);
    await expect(service.getRecordTimeline(RECORD)).rejects.toBe(DATABASE_DOWN);
  });
});

describe('CommentsService — sửa và xóa', () => {
  it('sửa: trả nội dung mới kèm nội dung cũ trong lịch sử', async () => {
    const { service } = createService();
    const comment = await service.createComment({ ...RECORD, content: 'Cũ', isInternal: false });

    const updated = await service.updateComment(comment.id, { content: 'Mới' });
    expect(updated.content).toBe('Mới');
    expect(updated.editHistories.map((h) => h.previousContent)).toEqual(['Cũ']);
  });

  it('bình luận đã xóa chỉ hiện khi yêu cầu includeDeleted, kể cả sau khi khởi động lại', async () => {
    const { service, storage } = createService();
    const comment = await service.createComment({ ...RECORD, content: 'Xóa', isInternal: false });
    await service.deleteComment(comment.id);

    const restarted = createService(storage).service;
    expect(await restarted.listComments(RECORD)).toHaveLength(0);
    const [deleted] = await restarted.listComments({ ...RECORD, includeDeleted: true });
    expect(deleted?.isDeleted).toBe(true);
  });

  it('bình luận đã xóa không để lộ nội dung cũ, kể cả trong lịch sử chỉnh sửa', async () => {
    const { service } = createService();
    const comment = await service.createComment({ ...RECORD, content: 'Mật 1', isInternal: false });
    await service.updateComment(comment.id, { content: 'Mật 2' });
    await service.deleteComment(comment.id);

    const listed = await service.listComments({ ...RECORD, includeDeleted: true });
    expect(listed).toHaveLength(1);
    expect(JSON.stringify(listed)).not.toContain('Mật');
  });

  it('đang sửa thì người khác xóa: bình luận vẫn bị xóa, không hiện lại', async () => {
    const { service, historyRepository } = createService();
    const comment = await service.createComment({ ...RECORD, content: 'Cũ', isInternal: false });
    const createHistory = historyRepository.createHistory;
    historyRepository.createHistory = async (history) => {
      await service.deleteComment(comment.id);
      return createHistory(history);
    };

    await service.updateComment(comment.id, { content: 'Mới' });
    expect(await service.listComments(RECORD)).toEqual([]);
  });

  it('không cho sửa bình luận đã xóa và báo không tìm thấy khi xóa lần hai', async () => {
    const { service } = createService();
    const comment = await service.createComment({ ...RECORD, content: 'Xóa', isInternal: false });
    await service.deleteComment(comment.id);

    await expect(service.updateComment(comment.id, { content: 'Sửa' })).rejects.toBeInstanceOf(
      BadRequestAppException,
    );
    await expect(service.deleteComment(comment.id)).rejects.toBeInstanceOf(NotFoundAppException);
  });
});

describe('CommentsService — dữ liệu kiểm toán trên dòng thời gian', () => {
  const auditLog = {
    listPaginated: async () => ({
      data: [
        {
          id: 1,
          action: 'user.update',
          createdAt: '2026-01-01T00:00:00.000Z',
          beforeData: { email: 'a@x.vn' },
          afterData: { email: 'b@x.vn' },
        },
      ],
    }),
  };
  const readAuditEntry = async (permissions: string[]) => {
    const storage = createInMemoryCommentStorage();
    const service = new CommentsService(
      storage.commentRepository,
      storage.historyRepository,
      storage.transactionManager,
      null,
      null,
      null,
      auditLog as never,
    );
    const actor = { id: 5, username: 'u5', roles: ['employee'], permissions };
    const { items } = await service.getRecordTimeline(RECORD, actor);
    return items[0];
  };

  it('người chỉ đọc bình luận thấy dòng nhật ký nhưng không thấy dữ liệu trước và sau', async () => {
    const entry = await readAuditEntry(['comments.read']);
    expect(entry?.actionType).toBe('user.update');
    expect(entry?.metadata).toMatchObject({ beforeData: null, afterData: null });
  });

  it('người có audit.read thấy đủ dữ liệu', async () => {
    const entry = await readAuditEntry(['audit.read']);
    expect(entry?.metadata).toMatchObject({ afterData: { email: 'b@x.vn' } });
  });
});
