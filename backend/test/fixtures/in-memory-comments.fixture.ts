import type { RecordCommentHistoryEntity } from '@modules/comments/entities/record-comment-history.entity.js';
import type { RecordCommentEntity } from '@modules/comments/entities/record-comment.entity.js';
import type { RecordCommentHistoryRepository } from '@modules/comments/repositories/record-comment-history.repository.js';
import type { RecordCommentRepository } from '@modules/comments/repositories/record-comment.repository.js';
import { createInMemoryTransactionManager } from './in-memory-transaction.fixture.js';

/** Bộ repository bình luận giả lập, chỉ dùng cho test không có database. */
export function createInMemoryCommentStorage() {
  const comments = new Map<number, RecordCommentEntity>();
  const histories = new Map<number, RecordCommentHistoryEntity>();

  // Trả bản sao như database thật, để sửa object chưa lưu không làm đổi dữ liệu đã lưu
  const copy = (comment: RecordCommentEntity | undefined) => (comment ? { ...comment } : null);

  const commentRepository = {
    createComment: async (data: Partial<RecordCommentEntity>) => {
      const now = new Date();
      const comment = {
        ...data,
        id: comments.size + 1,
        isEdited: false,
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      } as RecordCommentEntity;
      comments.set(comment.id, comment);
      return { ...comment };
    },
    findById: async (id: number) => {
      const comment = comments.get(id);
      return comment?.deletedAt ? null : copy(comment);
    },
    findByIdWithDeleted: async (id: number) => copy(comments.get(id)),
    findByRecordOrInstance: async (filter: {
      entityType?: string;
      entityId?: string;
      workflowInstanceId?: number;
      includeDeleted?: boolean;
    }) =>
      [...comments.values()]
        .filter((c) => !filter.entityType || c.entityType === filter.entityType)
        .filter((c) => !filter.entityId || c.entityId === filter.entityId)
        .filter(
          (c) =>
            filter.workflowInstanceId === undefined ||
            c.workflowInstanceId === filter.workflowInstanceId,
        )
        .filter((c) => filter.includeDeleted || !c.deletedAt)
        .map((c) => ({ ...c })),
    saveEntity: async (comment: RecordCommentEntity) => {
      const saved = { ...comments.get(comment.id), ...comment, updatedAt: new Date() };
      comments.set(saved.id, saved);
      return { ...saved };
    },
  } as unknown as RecordCommentRepository;

  const historyRepository = {
    createHistory: async (data: Partial<RecordCommentHistoryEntity>) => {
      const history = { ...data, id: histories.size + 1 } as RecordCommentHistoryEntity;
      histories.set(history.id, history);
      return history;
    },
    findByCommentIds: async (commentIds: readonly number[]) =>
      [...histories.values()].filter((h) => commentIds.includes(h.commentId)),
  } as unknown as RecordCommentHistoryRepository;

  return {
    comments,
    histories,
    commentRepository,
    historyRepository,
    transactionManager: createInMemoryTransactionManager(comments, histories),
  };
}
