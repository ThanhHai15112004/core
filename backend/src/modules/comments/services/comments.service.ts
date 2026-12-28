import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  BadRequestAppException,
  ForbiddenAppException,
  NotFoundAppException,
  defaultSettingRegistry,
  safeJsonParse,
} from '@packages/kernel/index.js';
import { TransactionManager } from '@packages/database/index.js';
import { AuditLogService, type UserIdentity } from '@packages/security/index.js';
import {
  FILES_PUBLIC_SERVICE,
  type IFilesPublicService,
  ensureAttachedFilesExist,
} from '@modules/files/contracts/index.js';
import {
  type INotificationsPublicService,
  NOTIFICATIONS_PUBLIC_SERVICE,
} from '@modules/notifications/contracts/index.js';
import { type IUsersPublicService, USERS_PUBLIC_SERVICE } from '@modules/users/index.js';
import type {
  CreateRecordCommentInput,
  GetRecordActivityTimelineQueryInput,
  ICommentsPublicService,
  ListRecordCommentsQueryInput,
  RecordActivityTimelineEntryView,
  RecordActivityTimelineView,
  RecordCommentAttachmentItemView,
  RecordCommentEditHistoryItemView,
  RecordCommentItemView,
  RecordCommentMentionItemView,
  UpdateRecordCommentInput,
} from '../contracts/index.js';
import type { RecordCommentHistoryEntity } from '../entities/record-comment-history.entity.js';
import type { RecordCommentEntity } from '../entities/record-comment.entity.js';
import { RecordCommentHistoryRepository } from '../repositories/record-comment-history.repository.js';
import { RecordCommentRepository } from '../repositories/record-comment.repository.js';

interface StoredRecordCommentItem {
  id: number;
  entityType: string;
  entityId: string;
  workflowInstanceId: number | null;
  parentCommentId: number | null;
  content: string;
  isInternal: boolean;
  authorUserId: number | null;
  mentionedUserIds: number[];
  attachmentFileIds: number[];
  editHistories: Array<{
    previousContent: string;
    previousAttachmentFileIds: number[];
    editedByUserId: number | null;
    editedAt: string;
    editReason: string | null;
  }>;
  isEdited: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedByUserId: number | null;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class CommentsService implements ICommentsPublicService {
  private workflowTimelineProvider:
    | ((params: {
        readonly entityType: string;
        readonly entityId: string;
        readonly workflowInstanceId?: number | undefined;
      }) => Promise<readonly RecordActivityTimelineEntryView[]>)
    | null = null;

  constructor(
    private readonly commentRepository: RecordCommentRepository,
    private readonly commentHistoryRepository: RecordCommentHistoryRepository,
    private readonly transactionManager: TransactionManager,
    @Optional()
    @Inject(USERS_PUBLIC_SERVICE)
    private readonly usersPublicService: IUsersPublicService | null = null,
    @Optional()
    @Inject(NOTIFICATIONS_PUBLIC_SERVICE)
    private readonly notificationsPublicService: INotificationsPublicService | null = null,
    @Optional()
    @Inject(FILES_PUBLIC_SERVICE)
    private readonly filesPublicService: IFilesPublicService | null = null,
    @Optional()
    @Inject(AuditLogService)
    private readonly auditLogService: AuditLogService | null = null,
  ) {}

  /** Nhận hàm từ module workflows để lấy thêm các bước quy trình cho dòng thời gian của bản ghi */
  public registerWorkflowTimelineEntriesProvider(
    provider: (params: {
      readonly entityType: string;
      readonly entityId: string;
      readonly workflowInstanceId?: number | undefined;
    }) => Promise<readonly RecordActivityTimelineEntryView[]>,
  ): void {
    this.workflowTimelineProvider = provider;
  }

  /** Kiểm tra người dùng có được xem ghi chú nội bộ không; không có người dùng thì coi là được xem */
  private canViewInternalNotes(actor?: UserIdentity): boolean {
    if (!actor) return true;
    if (actor.roles?.includes('super_admin')) return true;
    const perms = actor.permissions ?? [];
    return (
      perms.includes('comments.internal_notes') ||
      perms.includes('comments.manage') ||
      perms.includes('workflows.internal_notes') ||
      perms.includes('workflows.manage')
    );
  }

  /** Chỉ người được đọc nhật ký kiểm toán mới thấy dữ liệu trước và sau khi đổi */
  private canReadAuditData(actor?: UserIdentity): boolean {
    if (!actor) return true;
    if (actor.roles?.includes('super_admin')) return true;
    const perms = actor.permissions ?? [];
    return perms.includes('audit.read') || perms.includes('roles.read');
  }

  /** Đọc danh sách ID dạng JSON đã lưu, bỏ các giá trị không phải số dương */
  private parseNumberList(raw?: string | null): number[] {
    const parsed = safeJsonParse<unknown[]>(raw, []);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(Number).filter((n) => Number.isFinite(n) && n >= 1);
  }

  /** Đổi bình luận trong DB cùng lịch sử sửa sang dạng dùng trong service */
  private entityToStoredItem(
    entity: RecordCommentEntity,
    histories: readonly RecordCommentHistoryEntity[] = [],
  ): StoredRecordCommentItem {
    return {
      id: Number(entity.id),
      entityType: entity.entityType,
      entityId: String(entity.entityId),
      workflowInstanceId:
        entity.workflowInstanceId !== undefined && entity.workflowInstanceId !== null
          ? Number(entity.workflowInstanceId)
          : null,
      parentCommentId:
        entity.parentCommentId !== undefined && entity.parentCommentId !== null
          ? Number(entity.parentCommentId)
          : null,
      content: entity.content,
      isInternal: Boolean(entity.isInternal),
      authorUserId: Number(entity.authorUserId),
      mentionedUserIds: this.parseNumberList(entity.mentionedUserIdsJson),
      attachmentFileIds: this.parseNumberList(entity.attachmentFileIdsJson),
      editHistories: histories.map((h) => ({
        previousContent: h.previousContent,
        previousAttachmentFileIds: this.parseNumberList(h.previousAttachmentFileIdsJson),
        editedByUserId: Number(h.editedByUserId),
        editedAt: (h.editedAt ? new Date(h.editedAt) : new Date()).toISOString(),
        editReason: h.editReason ?? null,
      })),
      isEdited: Boolean(entity.isEdited),
      isDeleted: Boolean(entity.isDeleted),
      deletedAt: entity.deletedAt ? new Date(entity.deletedAt).toISOString() : null,
      deletedByUserId:
        entity.deletedByUserId !== undefined && entity.deletedByUserId !== null
          ? Number(entity.deletedByUserId)
          : null,
      createdAt: (entity.createdAt ? new Date(entity.createdAt) : new Date()).toISOString(),
      updatedAt: (entity.updatedAt ? new Date(entity.updatedAt) : new Date()).toISOString(),
    };
  }

  /** Bỏ id trùng và id không hợp lệ trong danh sách tệp đính kèm. */
  private normalizeFileIds(fileIds: readonly number[]): number[] {
    return [...new Set(fileIds.map(Number).filter((n) => Number.isFinite(n) && n >= 1))];
  }

  /** Ghi nhận các tệp bình luận đang dùng, để tác vụ dọn tệp không xóa nhầm. */
  private async saveFileUsages(
    comment: RecordCommentEntity,
    fileIds: readonly number[],
    actor?: UserIdentity,
  ): Promise<void> {
    await this.filesPublicService?.syncEntityFileUsages({
      moduleName: 'comments',
      entityType: comment.entityType,
      entityId: comment.entityId,
      fieldName: `comment_${comment.id}`,
      fileIds,
      actorId: actor?.id ?? null,
    });
  }

  /** Tìm những người được nhắc tên (@) trong bình luận và gộp với danh sách chọn sẵn, bỏ trùng */
  private async resolveMentionUserIds(
    content: string,
    explicitUserIds: readonly number[],
  ): Promise<number[]> {
    const ids = new Set<number>();
    for (const uid of explicitUserIds) {
      if (Number.isFinite(Number(uid)) && Number(uid) >= 1) {
        ids.add(Number(uid));
      }
    }

    const tokenMatches = content.match(/@([a-zA-Z0-9._-]{2,64})/g) ?? [];
    for (const rawToken of tokenMatches) {
      const token = rawToken.slice(1).trim();
      if (!token) continue;
      if (/^\d+$/.test(token)) {
        const numericId = Number(token);
        if (numericId >= 1) ids.add(numericId);
        continue;
      }
      const userPrefixMatch = token.match(/^user_(\d+)$/i);
      if (userPrefixMatch?.[1]) {
        const numericId = Number(userPrefixMatch[1]);
        if (numericId >= 1) ids.add(numericId);
        continue;
      }
      if (this.usersPublicService?.findAuthUserByIdentifier) {
        const found = await this.usersPublicService
          .findAuthUserByIdentifier(token)
          .catch(() => null);
        if (found) ids.add(Number(found.id));
      }
    }

    return [...ids];
  }

  /** Ghép tên người viết, file đính kèm và xếp câu trả lời dưới bình luận gốc; ẩn nội dung đã xóa */
  private async hydrateCommentTree(
    items: readonly StoredRecordCommentItem[],
  ): Promise<RecordCommentItemView[]> {
    if (items.length === 0) return [];

    const userIds = new Set<number>();
    const fileIds = new Set<number>();

    for (const item of items) {
      if (item.authorUserId) userIds.add(Number(item.authorUserId));
      for (const uid of item.mentionedUserIds) userIds.add(Number(uid));
      for (const h of item.editHistories) {
        if (h.editedByUserId) userIds.add(Number(h.editedByUserId));
      }
      for (const fid of item.attachmentFileIds) fileIds.add(Number(fid));
    }

    const findContactsFn =
      this.usersPublicService?.findUserContactsByIds?.bind(this.usersPublicService) ??
      (
        this.usersPublicService as unknown as {
          findUsersByIds?: (
            ids: readonly number[],
          ) => Promise<Array<{ id: number; username: string; fullName: string }>>;
        } | null
      )?.findUsersByIds?.bind(this.usersPublicService);
    const contacts =
      userIds.size > 0 && findContactsFn ? await findContactsFn([...userIds]).catch(() => []) : [];
    const userMap = new Map(contacts.map((c) => [Number(c.id), c]));

    const files =
      fileIds.size > 0 && this.filesPublicService?.findByIds
        ? await this.filesPublicService.findByIds([...fileIds]).catch(() => [])
        : [];
    const fileMap = new Map(files.map((f) => [Number(f.id), f]));

    const viewById = new Map<
      number,
      RecordCommentItemView & { replies: RecordCommentItemView[] }
    >();
    const roots: Array<RecordCommentItemView & { replies: RecordCommentItemView[] }> = [];

    const sorted = [...items].sort((a, b) => a.id - b.id);
    for (const item of sorted) {
      const author = item.authorUserId ? userMap.get(Number(item.authorUserId)) : undefined;
      const mentions: RecordCommentMentionItemView[] = item.mentionedUserIds.map((uid) => {
        const contact = userMap.get(Number(uid));
        return {
          userId: Number(uid),
          username: contact?.username ?? null,
          fullName: contact?.fullName ?? null,
        };
      });

      const attachments: RecordCommentAttachmentItemView[] = item.attachmentFileIds.map((fid) => {
        const f = fileMap.get(Number(fid));
        return {
          fileId: Number(fid),
          code: f?.code ?? `FILE_${fid}`,
          displayName: f?.displayName ?? f?.originalName ?? `File #${fid}`,
          originalName: f?.originalName ?? `file-${fid}`,
          mimeType: f?.mimeType ?? 'application/octet-stream',
          sizeBytes: f?.sizeBytes ?? 0,
          sizeFormatted: f?.sizeFormatted ?? '0 B',
        };
      });

      const editHistories: RecordCommentEditHistoryItemView[] = item.editHistories.map((h) => {
        const editor = h.editedByUserId ? userMap.get(Number(h.editedByUserId)) : undefined;
        return {
          previousContent: h.previousContent,
          previousAttachmentFileIds: h.previousAttachmentFileIds,
          editedByUserId: h.editedByUserId,
          editedByFullName: editor?.fullName ?? null,
          editedAt: h.editedAt,
          editReason: h.editReason,
        };
      });

      const node: RecordCommentItemView & { replies: RecordCommentItemView[] } = {
        id: item.id,
        entityType: item.entityType,
        entityId: item.entityId,
        workflowInstanceId: item.workflowInstanceId,
        parentCommentId: item.parentCommentId,
        content: item.isDeleted ? '[Bình luận đã bị xóa]' : item.content,
        isInternal: item.isInternal,
        authorUserId: item.authorUserId,
        authorFullName: author?.fullName ?? null,
        authorUsername: author?.username ?? null,
        mentions,
        attachmentFileIds: item.attachmentFileIds,
        attachments: item.isDeleted ? [] : attachments,
        editHistories: item.isDeleted ? [] : editHistories,
        replies: [],
        isEdited: item.isEdited,
        isDeleted: item.isDeleted,
        deletedAt: item.deletedAt,
        deletedByUserId: item.deletedByUserId,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      };

      viewById.set(item.id, node);
    }

    for (const item of sorted) {
      const node = viewById.get(item.id)!;
      if (item.parentCommentId && viewById.has(item.parentCommentId)) {
        viewById.get(item.parentCommentId)!.replies.push(node);
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  /** Thêm bình luận hoặc ghi chú nội bộ, báo cho người được nhắc tên và ghi nhật ký kiểm toán */
  public async createComment(
    input: CreateRecordCommentInput,
    actor?: UserIdentity,
  ): Promise<RecordCommentItemView> {
    if (input.isInternal && !this.canViewInternalNotes(actor)) {
      throw new ForbiddenAppException('comments.internalNoteForbidden');
    }

    const normalizedEntityType = input.entityType.trim().toLowerCase();
    const normalizedEntityId = String(input.entityId).trim();

    if (input.parentCommentId) {
      const parent = await this.commentRepository.findById(Number(input.parentCommentId));
      if (!parent) {
        throw new NotFoundAppException('comments.parentCommentNotFound', {
          parentCommentId: input.parentCommentId,
        });
      }
      if (parent.entityType !== normalizedEntityType || parent.entityId !== normalizedEntityId) {
        throw new BadRequestAppException('comments.parentCommentEntityMismatch');
      }
    }

    const mentionedUserIds = await this.resolveMentionUserIds(
      input.content,
      input.mentionedUserIds ?? [],
    );
    const attachmentFileIds = this.normalizeFileIds(input.attachmentFileIds ?? []);

    await ensureAttachedFilesExist(this.filesPublicService, attachmentFileIds);

    // Lưu bình luận và tệp đính kèm cùng lúc: hoặc lưu được cả hai, hoặc không lưu gì
    const createdEntity = await this.transactionManager.runInTransaction(async () => {
      const comment = await this.commentRepository.createComment({
        entityType: normalizedEntityType,
        entityId: normalizedEntityId,
        workflowInstanceId: input.workflowInstanceId ?? null,
        parentCommentId: input.parentCommentId ?? null,
        content: input.content.trim(),
        isInternal: Boolean(input.isInternal),
        authorUserId: actor?.id ?? 1,
        mentionedUserIdsJson: JSON.stringify(mentionedUserIds),
        attachmentFileIdsJson: JSON.stringify(attachmentFileIds),
      });
      if (attachmentFileIds.length > 0) {
        await this.saveFileUsages(comment, attachmentFileIds, actor);
      }
      return comment;
    });
    const stored = this.entityToStoredItem(createdEntity);

    if (mentionedUserIds.length > 0 && this.notificationsPublicService) {
      const recipientIds = mentionedUserIds.filter((uid) => Number(uid) !== Number(actor?.id ?? 0));
      if (recipientIds.length > 0) {
        await this.notificationsPublicService
          .dispatch({
            title: input.isInternal
              ? `Bạn được nhắc tên trong ghi chú nội bộ (${normalizedEntityType} #${normalizedEntityId})`
              : `Bạn được nhắc tên trong bình luận (${normalizedEntityType} #${normalizedEntityId})`,
            content: stored.content.slice(0, 300),
            category: 'SYSTEM',
            priority: 'NORMAL',
            targetType: 'SINGLE_USER',
            userIds: recipientIds,
            referenceModule: 'comments',
            referenceType: normalizedEntityType,
            referenceId: normalizedEntityId,
            senderUserId: actor?.id ?? null,
            metadata: {
              commentId: stored.id,
              entityType: normalizedEntityType,
              entityId: normalizedEntityId,
              workflowInstanceId: stored.workflowInstanceId,
              isInternal: stored.isInternal,
            },
          })
          .catch(() => undefined);
      }
    }

    if (this.auditLogService) {
      await this.auditLogService
        .record({
          actor,
          actorUserId: actor?.id ?? null,
          module: 'comments',
          feature: 'comment',
          action: stored.isInternal ? 'ADD_INTERNAL_NOTE' : 'ADD_COMMENT',
          resourceType: normalizedEntityType,
          resourceId: normalizedEntityId,
          afterData: {
            commentId: stored.id,
            parentCommentId: stored.parentCommentId,
            isInternal: stored.isInternal,
            mentionedUserIds,
            attachmentFileIds,
          },
        })
        .catch(() => undefined);
    }

    const [hydrated] = await this.hydrateCommentTree([stored]);
    return hydrated!;
  }

  /** Đọc bình luận kèm lịch sử chỉnh sửa từ database, bỏ ghi chú nội bộ nếu không được xem. */
  private async findComments(
    query: ListRecordCommentsQueryInput,
    includeInternal: boolean,
  ): Promise<StoredRecordCommentItem[]> {
    const comments = await this.commentRepository.findByRecordOrInstance({
      entityType: query.entityType,
      entityId: query.entityId,
      workflowInstanceId: query.workflowInstanceId,
      includeDeleted: query.includeDeleted,
    });
    const visibleComments = comments.filter((c) => includeInternal || !c.isInternal);
    const histories = await this.commentHistoryRepository.findByCommentIds(
      visibleComments.map((c) => Number(c.id)),
    );
    return visibleComments.map((comment) =>
      this.entityToStoredItem(
        comment,
        histories.filter((h) => Number(h.commentId) === Number(comment.id)),
      ),
    );
  }

  /** Liệt kê bình luận của bản ghi; ghi chú nội bộ chỉ hiện với người có quyền xem */
  public async listComments(
    query: ListRecordCommentsQueryInput,
    actor?: UserIdentity,
  ): Promise<RecordCommentItemView[]> {
    const canSeeInternal = this.canViewInternalNotes(actor);
    const includeInternal =
      query.includeInternal !== undefined
        ? query.includeInternal && canSeeInternal
        : canSeeInternal;

    return this.hydrateCommentTree(await this.findComments(query, includeInternal));
  }

  /** Chỉ cho người viết sửa hoặc xóa trong thời hạn cài đặt (mặc định 60 phút); quản trị viên không bị chặn */
  private assertCanModifyOrDeleteComment(
    target: RecordCommentEntity,
    actor?: UserIdentity,
    now?: Date,
  ): void {
    const isAdmin =
      actor?.roles?.includes('super_admin') ||
      actor?.permissions?.includes('comments.manage') ||
      actor?.permissions?.includes('workflows.manage');

    if (actor && !isAdmin) {
      if (Number(target.authorUserId) !== Number(actor.id)) {
        throw new ForbiddenAppException('comments.commentEditForbidden');
      }
      const maxEditMinutes = defaultSettingRegistry.getNumber(
        'comments.edit_window_minutes',
        undefined,
        15,
      );
      const refNowMs = (now ?? new Date()).getTime();
      const ageMinutes = (refNowMs - new Date(target.createdAt).getTime()) / (60 * 1000);
      if (ageMinutes > maxEditMinutes) {
        throw new BadRequestAppException('comments.commentEditWindowExpired', [
          {
            maxEditMinutes,
          },
        ]);
      }
    }
  }

  /** Sửa bình luận và giữ lại nội dung cũ trong lịch sử; bình luận đã xóa thì báo lỗi */
  public async updateComment(
    id: number,
    input: UpdateRecordCommentInput,
    actor?: UserIdentity,
    now?: Date,
  ): Promise<RecordCommentItemView> {
    const comment = await this.commentRepository.findByIdWithDeleted(Number(id));
    if (!comment) {
      throw new NotFoundAppException('comments.commentNotFound', { id });
    }
    if (comment.isDeleted) {
      throw new BadRequestAppException('comments.commentDeletedCannotEdit', [{ id }]);
    }
    if (comment.isInternal && !this.canViewInternalNotes(actor)) {
      throw new ForbiddenAppException('comments.internalNoteForbidden');
    }

    this.assertCanModifyOrDeleteComment(comment, actor, now);

    const content = input.content.trim();
    const mentionedUserIds = await this.resolveMentionUserIds(
      content,
      input.mentionedUserIds ?? this.parseNumberList(comment.mentionedUserIdsJson),
    );
    const newFileIds = input.attachmentFileIds && this.normalizeFileIds(input.attachmentFileIds);
    await ensureAttachedFilesExist(this.filesPublicService, newFileIds ?? []);

    // Lưu nội dung cũ, tệp đính kèm và nội dung mới cùng lúc: hoặc lưu được hết, hoặc không lưu gì
    const saved = await this.transactionManager.runInTransaction(async () => {
      await this.commentHistoryRepository.createHistory({
        commentId: comment.id,
        previousContent: comment.content,
        previousAttachmentFileIdsJson: comment.attachmentFileIdsJson,
        editedByUserId: actor?.id ?? comment.authorUserId,
        editReason: input.editReason ?? null,
        editedAt: now ?? new Date(),
      });
      if (newFileIds) {
        await this.saveFileUsages(comment, newFileIds, actor);
      }
      // Chỉ lưu các cột vừa sửa: nếu người khác vừa xóa bình luận này thì nó vẫn bị xóa
      const changes = {
        content,
        mentionedUserIdsJson: JSON.stringify(mentionedUserIds),
        ...(newFileIds ? { attachmentFileIdsJson: JSON.stringify(newFileIds) } : {}),
        isEdited: true,
      };
      const { updatedAt } = await this.commentRepository.saveEntity({ id: comment.id, ...changes });
      return { ...comment, ...changes, updatedAt: updatedAt ?? comment.updatedAt };
    });

    const histories = await this.commentHistoryRepository.findByCommentIds([Number(id)]);
    const [hydrated] = await this.hydrateCommentTree([this.entityToStoredItem(saved, histories)]);
    return hydrated!;
  }

  /** Xóa mềm bình luận: đánh dấu đã xóa và ghi người xóa, dữ liệu vẫn còn trong DB */
  public async deleteComment(
    id: number,
    actor?: UserIdentity,
    now?: Date,
  ): Promise<RecordCommentItemView & { readonly id: number; readonly deleted: true }> {
    const comment = await this.commentRepository.findById(Number(id));
    if (!comment) {
      throw new NotFoundAppException('comments.commentNotFound', { id });
    }

    this.assertCanModifyOrDeleteComment(comment, actor, now);

    const saved = await this.commentRepository.saveEntity({
      ...comment,
      isDeleted: true,
      deletedAt: now ?? new Date(),
      deletedByUserId: actor?.id ?? null,
    });

    const [hydrated] = await this.hydrateCommentTree([this.entityToStoredItem(saved)]);
    return {
      ...hydrated!,
      id: Number(id),
      deleted: true,
    };
  }

  /** Gộp bình luận, bước quy trình và nhật ký kiểm toán của bản ghi thành một dòng thời gian */
  public async getRecordTimeline(
    query: GetRecordActivityTimelineQueryInput,
    actor?: UserIdentity,
  ): Promise<RecordActivityTimelineView> {
    const normalizedEntityType = query.entityType.trim().toLowerCase();
    const normalizedEntityId = String(query.entityId).trim();
    const canSeeInternal = this.canViewInternalNotes(actor);
    const includeInternal =
      query.includeInternal !== undefined
        ? query.includeInternal && canSeeInternal
        : canSeeInternal;
    const limit = query.limit ?? 100;

    const commentRecords = await this.findComments(
      {
        entityType: normalizedEntityType,
        entityId: normalizedEntityId,
        workflowInstanceId: query.workflowInstanceId,
      },
      includeInternal,
    );

    const workflowEntries = this.workflowTimelineProvider
      ? await this.workflowTimelineProvider({
          entityType: normalizedEntityType,
          entityId: normalizedEntityId,
          workflowInstanceId: query.workflowInstanceId,
        }).catch(() => [])
      : [];

    const auditItems = this.auditLogService
      ? await this.auditLogService
          .listPaginated({
            resourceType: normalizedEntityType,
            resourceId: normalizedEntityId,
            limit: 100,
          })
          .then((res) => res.data)
          .catch(() => [])
      : [];

    const userIds = new Set<number>();
    for (const c of commentRecords) {
      if (c.authorUserId) userIds.add(Number(c.authorUserId));
    }
    for (const a of auditItems) {
      if (a.actorUserId) userIds.add(Number(a.actorUserId));
    }

    const findContactsFn =
      this.usersPublicService?.findUserContactsByIds?.bind(this.usersPublicService) ??
      (
        this.usersPublicService as unknown as {
          findUsersByIds?: (
            ids: readonly number[],
          ) => Promise<Array<{ id: number; username: string; fullName: string }>>;
        } | null
      )?.findUsersByIds?.bind(this.usersPublicService);
    const contacts =
      userIds.size > 0 && findContactsFn ? await findContactsFn([...userIds]).catch(() => []) : [];
    const userMap = new Map(contacts.map((u) => [Number(u.id), u]));

    const entries: RecordActivityTimelineEntryView[] = [...workflowEntries];

    for (const c of commentRecords) {
      const actorInfo = c.authorUserId ? userMap.get(Number(c.authorUserId)) : undefined;
      entries.push({
        id: `comment_${c.id}`,
        source: 'COMMENT',
        actionType: c.isInternal ? 'INTERNAL_NOTE' : c.parentCommentId ? 'REPLY' : 'COMMENT',
        title: c.isInternal
          ? 'Đã thêm ghi chú nội bộ'
          : c.parentCommentId
            ? `Đã trả lời bình luận #${c.parentCommentId}`
            : 'Đã thêm bình luận',
        summary: c.content,
        isInternal: c.isInternal,
        actorUserId: c.authorUserId,
        actorFullName: actorInfo?.fullName ?? null,
        actorUsername: actorInfo?.username ?? null,
        occurredAt: c.createdAt,
        metadata: {
          commentId: c.id,
          parentCommentId: c.parentCommentId,
          isEdited: c.isEdited,
          editCount: c.editHistories.length,
          attachmentCount: c.attachmentFileIds.length,
          mentionedUserIds: c.mentionedUserIds,
        },
      });
    }

    const showAuditData = this.canReadAuditData(actor);
    for (const a of auditItems) {
      const actorInfo = a.actorUserId ? userMap.get(Number(a.actorUserId)) : undefined;
      entries.push({
        id: `audit_${a.id}`,
        source: 'AUDIT',
        actionType: a.action,
        title: `Audit: ${a.action}`,
        summary: a.reason ?? (a.module ? `Module: ${a.module}` : null),
        isInternal: false,
        actorUserId: a.actorUserId ? Number(a.actorUserId) : null,
        actorFullName: actorInfo?.fullName ?? null,
        actorUsername: actorInfo?.username ?? a.actorIdentifier ?? null,
        occurredAt: a.createdAt,
        metadata: {
          auditId: a.id,
          module: a.module,
          feature: a.feature,
          beforeData: showAuditData ? (a.beforeData ?? null) : null,
          afterData: showAuditData ? (a.afterData ?? null) : null,
        },
      });
    }

    const sourceFilter = query.source && query.source !== 'ALL' ? query.source : null;
    const filteredEntries = sourceFilter
      ? entries.filter((item) => item.source === sourceFilter)
      : entries;

    const sortAsc = query.sortOrder === 'ASC';
    filteredEntries.sort((x, y) => {
      const diff = new Date(x.occurredAt).getTime() - new Date(y.occurredAt).getTime();
      return sortAsc ? diff : -diff;
    });
    const sliced = filteredEntries.slice(0, limit);

    return {
      entityType: normalizedEntityType,
      entityId: normalizedEntityId,
      totalItems: filteredEntries.length,
      items: sliced,
    };
  }
}
