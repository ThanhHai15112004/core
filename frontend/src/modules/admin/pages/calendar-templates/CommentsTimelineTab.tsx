import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  Activity,
  CornerDownRight,
  Lock,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminCalendarTemplatesApi,
  type RecordCommentItem,
} from '../../services/admin-calendar-templates.api';
import { CalTplEmptyCard } from './CalTplEmptyCard';
import { CreateCommentDialog, EditCommentDialog } from './CommentDialogs';
import { TIMELINE_SOURCE_OPTIONS, timelineSourceTone } from './cal-tpl-helpers';

function countTreeMetrics(comments: readonly RecordCommentItem[]): {
  roots: number;
  internal: number;
  replies: number;
  withAttachments: number;
} {
  let internal = 0;
  let replies = 0;
  let withAttachments = 0;

  const visit = (item: RecordCommentItem, isReply: boolean) => {
    if (isReply) replies += 1;
    if (item.isInternal) internal += 1;
    if (item.attachments.length > 0 || item.attachmentFileIds.length > 0) withAttachments += 1;
    for (const child of item.replies) visit(child, true);
  };

  for (const root of comments) visit(root, false);
  return { roots: comments.length, internal, replies, withAttachments };
}

export const CommentsTimelineTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canCreate = isSuperAdmin || hasPermission('comments.create') || hasPermission('workflows.execute');
  const canUpdate = isSuperAdmin || hasPermission('comments.update') || hasPermission('workflows.manage');
  const canDelete = isSuperAdmin || hasPermission('comments.delete') || hasPermission('workflows.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [entityTypeFilter, setEntityTypeFilter] = useState('');
  const [entityIdFilter, setEntityIdFilter] = useState('');
  const [internalOnly, setInternalOnly] = useState(false);

  const [timelineEntityType, setTimelineEntityType] = useState('');
  const [timelineEntityId, setTimelineEntityId] = useState('');
  const [timelineSource, setTimelineSource] = useState<'ALL' | 'COMMENT' | 'WORKFLOW' | 'AUDIT'>(
    'ALL',
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [replyParentId, setReplyParentId] = useState<number | null>(null);
  const [replyEntity, setReplyEntity] = useState<{ entityType: string; entityId: string } | null>(
    null,
  );
  const [editingComment, setEditingComment] = useState<RecordCommentItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecordCommentItem | null>(null);

  const {
    data: commentsData,
    isFetching,
    refetch,
  } = useLiveQuery(
    ['admin', 'comments', 'list', entityTypeFilter.trim(), entityIdFilter.trim()],
    () =>
      adminCalendarTemplatesApi.listComments({
        ...(entityTypeFilter.trim() ? { entityType: entityTypeFilter.trim() } : {}),
        ...(entityIdFilter.trim() ? { entityId: entityIdFilter.trim() } : {}),
        includeInternal: true,
      }),
  );

  const comments = useMemo(() => commentsData ?? [], [commentsData]);

  const activeTarget = useMemo(() => {
    const et = timelineEntityType.trim();
    const eid = timelineEntityId.trim();
    if (et.length >= 2 && eid.length >= 1) {
      return { entityType: et, entityId: eid };
    }
    if (comments[0]) {
      return { entityType: comments[0].entityType, entityId: comments[0].entityId };
    }
    return null;
  }, [timelineEntityType, timelineEntityId, comments]);

  const { data: timelineData, isFetching: isFetchingTimeline } = useLiveQuery(
    [
      'admin',
      'comments',
      'timeline',
      activeTarget?.entityType ?? '',
      activeTarget?.entityId ?? '',
      timelineSource,
    ],
    () =>
      adminCalendarTemplatesApi.getTimeline({
        entityType: activeTarget?.entityType ?? '',
        entityId: activeTarget?.entityId ?? '',
        source: timelineSource,
        includeInternal: true,
      }),
    { enabled: activeTarget !== null },
  );

  const kpi = useMemo(() => countTreeMetrics(comments), [comments]);

  const filteredComments = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return comments.filter((c) => {
      if (internalOnly && !c.isInternal) return false;
      if (!q) return true;
      return (
        c.content.toLowerCase().includes(q) ||
        c.entityType.toLowerCase().includes(q) ||
        c.entityId.toLowerCase().includes(q) ||
        (c.authorFullName ?? '').toLowerCase().includes(q)
      );
    });
  }, [comments, deferredSearch, internalOnly]);

  const { mutate: runDelete, isPending: isDeleting } = useAppMutation({
    mutationFn: (id: number) => adminCalendarTemplatesApi.deleteComment(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.calendarTemplates.comments.toast.deleted'));
      setDeleteTarget(null);
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.calendarTemplates.kpi.totalComments'),
      value: kpi.roots,
      icon: MessageSquare,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.calendarTemplates.kpi.internalNotes'),
      value: kpi.internal,
      icon: Lock,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.calendarTemplates.kpi.threadReplies'),
      value: kpi.replies,
      icon: CornerDownRight,
      toneClass: 'text-info',
    },
    {
      label: t('admin.calendarTemplates.kpi.withAttachments'),
      value: kpi.withAttachments,
      icon: Paperclip,
      toneClass: 'text-ok',
    },
  ];

  const renderCommentNode = (comment: RecordCommentItem, isReply = false) => (
    <div
      key={comment.id}
      className={
        isReply
          ? 'mt-2 ml-5 rounded-lg border border-border bg-surface-subtle/40 p-3'
          : 'rounded-lg border border-border bg-surface p-3.5'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-fg">
            {comment.authorFullName ?? comment.authorUsername ?? `#${comment.authorUserId ?? 0}`}
          </span>

          <button
            type="button"
            onClick={() => {
              setTimelineEntityType(comment.entityType);
              setTimelineEntityId(comment.entityId);
            }}
            className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-primary hover:border-primary"
          >
            {`${comment.entityType} #${comment.entityId}`}
          </button>

          <Badge variant="soft" tone={comment.isInternal ? 'warn' : 'info'}>
            {comment.isInternal
              ? t('admin.calendarTemplates.comments.internalBadge')
              : t('admin.calendarTemplates.comments.publicBadge')}
          </Badge>

          {comment.isEdited && (
            <Badge variant="outline" tone="unknown">
              {t('admin.calendarTemplates.comments.editedBadge')}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1">
          <span className="mr-1 text-[11px] text-muted">
            {formatDateTime(comment.createdAt, locale)}
          </span>
          {canCreate && !isReply && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              title={t('admin.calendarTemplates.comments.reply')}
              aria-label={t('admin.calendarTemplates.comments.reply')}
              onClick={() => {
                setReplyParentId(comment.id);
                setReplyEntity({ entityType: comment.entityType, entityId: comment.entityId });
                setCreateOpen(true);
              }}
            >
              <Reply className="size-3.5" />
            </Button>
          )}
          {canUpdate && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              title={t('admin.calendarTemplates.comments.edit')}
              aria-label={t('admin.calendarTemplates.comments.edit')}
              onClick={() => setEditingComment(comment)}
            >
              <Pencil className="size-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              title={t('admin.calendarTemplates.comments.delete')}
              aria-label={t('admin.calendarTemplates.comments.delete')}
              onClick={() => setDeleteTarget(comment)}
            >
              <Trash2 className="size-3.5 text-crit" />
            </Button>
          )}
        </div>
      </div>

      <p className="mt-2 whitespace-pre-wrap text-xs text-fg">{comment.content}</p>

      {(comment.attachments.length > 0 || comment.mentions.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
          {comment.attachments.length > 0 && (
            <span>
              {t('admin.calendarTemplates.comments.attachmentsCount', {
                count: formatNumber(comment.attachments.length, locale),
              })}
            </span>
          )}
          {comment.mentions.length > 0 && (
            <span>
              {t('admin.calendarTemplates.comments.mentionsCount', {
                count: formatNumber(comment.mentions.length, locale),
              })}
            </span>
          )}
        </div>
      )}

      {comment.replies.length > 0 && (
        <div className="mt-2 space-y-2">
          {comment.replies.map((reply) => renderCommentNode(reply, true))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-border bg-surface p-3.5 shadow-xs"
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{card.label}</span>
                <Icon className={`size-4 ${card.toneClass}`} />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">
                {formatNumber(card.value, locale)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-fg">
              {t('admin.calendarTemplates.comments.listTitle')}
            </h2>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant={internalOnly ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setInternalOnly((v) => !v)}
              >
                <Lock className="mr-1.5 size-3.5" />
                {internalOnly
                  ? t('admin.calendarTemplates.comments.internalOnly')
                  : t('admin.calendarTemplates.comments.allVisibility')}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isFetching}
                onClick={() => void refetch()}
              >
                <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              </Button>

              {canCreate && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setReplyParentId(null);
                    setReplyEntity(null);
                    setCreateOpen(true);
                  }}
                >
                  <Plus className="mr-1.5 size-3.5" />
                  {t('admin.calendarTemplates.comments.create')}
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('admin.calendarTemplates.comments.searchPlaceholder')}
                className="pl-8"
              />
            </div>

            <Input
              value={entityTypeFilter}
              onChange={(e) => setEntityTypeFilter(e.target.value)}
              placeholder={t('admin.calendarTemplates.comments.entityTypePlaceholder')}
            />

            <Input
              value={entityIdFilter}
              onChange={(e) => setEntityIdFilter(e.target.value)}
              placeholder={t('admin.calendarTemplates.comments.entityIdPlaceholder')}
            />
          </div>

          {filteredComments.length === 0 ? (
            <CalTplEmptyCard
              icon={<MessageSquare className="size-6 text-muted" />}
              title={t('admin.calendarTemplates.comments.emptyComments')}
              description={t('admin.calendarTemplates.comments.emptyTimelinePrompt')}
            />
          ) : (
            <div className="max-h-[560px] space-y-2.5 overflow-y-auto pr-1">
              {filteredComments.map((c) => renderCommentNode(c))}
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Activity className="size-4 text-primary" />
              <h2 className="text-sm font-semibold text-fg">
                {t('admin.calendarTemplates.comments.timelineTitle')}
              </h2>
            </div>

            {activeTarget && (
              <Badge variant="outline" tone="info">
                {`${activeTarget.entityType} #${activeTarget.entityId}`}
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Input
              value={timelineEntityType}
              onChange={(e) => setTimelineEntityType(e.target.value)}
              placeholder={t('admin.calendarTemplates.comments.fields.entityTypePlaceholder')}
            />
            <Input
              value={timelineEntityId}
              onChange={(e) => setTimelineEntityId(e.target.value)}
              placeholder={t('admin.calendarTemplates.comments.fields.entityIdPlaceholder')}
            />
            <Select
              value={timelineSource}
              onValueChange={(v) =>
                setTimelineSource(v as 'ALL' | 'COMMENT' | 'WORKFLOW' | 'AUDIT')
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIMELINE_SOURCE_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={opt}>
                    {t(`admin.calendarTemplates.comments.sources.${opt}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {!activeTarget ? (
            <CalTplEmptyCard
              icon={<Activity className="size-6 text-muted" />}
              title={t('admin.calendarTemplates.comments.timelineTitle')}
              description={t('admin.calendarTemplates.comments.emptyTimelinePrompt')}
            />
          ) : (timelineData?.items ?? []).length === 0 && !isFetchingTimeline ? (
            <CalTplEmptyCard
              icon={<Activity className="size-6 text-muted" />}
              title={t('admin.calendarTemplates.comments.timelineTitle')}
              description={t('admin.calendarTemplates.comments.emptyTimeline')}
            />
          ) : (
            <div className="max-h-[560px] space-y-2.5 overflow-y-auto pr-1">
              {(timelineData?.items ?? []).map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg border border-border bg-surface-subtle/40 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="soft" tone={timelineSourceTone(entry.source)}>
                        {t(`admin.calendarTemplates.comments.sources.${entry.source}`)}
                      </Badge>
                      <span className="font-mono text-[11px] text-muted">{entry.actionType}</span>
                    </div>
                    <span className="text-[11px] text-muted">
                      {formatDateTime(entry.occurredAt, locale)}
                    </span>
                  </div>

                  <div className="mt-1.5 font-medium text-fg">{entry.title}</div>
                  {entry.summary && <div className="mt-0.5 text-muted">{entry.summary}</div>}
                  {entry.actorFullName && (
                    <div className="mt-1 text-[11px] text-muted">{entry.actorFullName}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {createOpen && (
        <CreateCommentDialog
          key={`create-${replyParentId ?? 'root'}`}
          open={createOpen}
          defaultEntityType={
            replyEntity?.entityType ?? activeTarget?.entityType ?? 'workflow_instance'
          }
          defaultEntityId={replyEntity?.entityId ?? activeTarget?.entityId ?? '1'}
          parentCommentId={replyParentId}
          onOpenChange={setCreateOpen}
          onCreated={(created) => {
            setTimelineEntityType(created.entityType);
            setTimelineEntityId(created.entityId);
            void refetch();
          }}
        />
      )}

      {editingComment && (
        <EditCommentDialog
          key={`edit-comment-${editingComment.id}`}
          comment={editingComment}
          onOpenChange={(open) => !open && setEditingComment(null)}
          onUpdated={() => void refetch()}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('admin.calendarTemplates.comments.confirmDelete.title')}
        description={t('admin.calendarTemplates.comments.confirmDelete.description', {
          id: deleteTarget?.id ?? 0,
        })}
        confirmLabel={t('admin.calendarTemplates.comments.confirmDelete.confirm')}
        tone="danger"
        loading={isDeleting}
        onConfirm={() => {
          if (deleteTarget) runDelete(deleteTarget.id);
        }}
      />
    </div>
  );
};
