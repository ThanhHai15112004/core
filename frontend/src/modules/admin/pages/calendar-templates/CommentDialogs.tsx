import React, { useState } from 'react';
import { MessageSquarePlus, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from '@core/ui/primitives';
import {
  adminCalendarTemplatesApi,
  type RecordCommentItem,
} from '../../services/admin-calendar-templates.api';

/** Dialog thêm bình luận / ghi chú nội bộ mới hoặc trả lời bình luận. */
export const CreateCommentDialog: React.FC<{
  open: boolean;
  defaultEntityType: string;
  defaultEntityId: string;
  parentCommentId: number | null;
  onOpenChange: (open: boolean) => void;
  onCreated: (comment: RecordCommentItem) => void;
}> = ({
  open,
  defaultEntityType,
  defaultEntityId,
  parentCommentId,
  onOpenChange,
  onCreated,
}) => {
  const { t } = useLocale();
  const [entityType, setEntityType] = useState(defaultEntityType || 'workflow_instance');
  const [entityId, setEntityId] = useState(defaultEntityId || '1');
  const [content, setContent] = useState('');
  const [isInternal, setIsInternal] = useState(false);

  const { mutate: runCreate, isPending } = useAppMutation({
    mutationFn: () =>
      adminCalendarTemplatesApi.createComment({
        entityType: entityType.trim(),
        entityId: entityId.trim(),
        parentCommentId,
        content: content.trim(),
        isInternal,
      }),
    success: false,
    onSuccess: (created) => {
      toast.success(t('admin.calendarTemplates.comments.toast.created'));
      onOpenChange(false);
      onCreated(created);
    },
  });

  const canSubmit =
    entityType.trim().length >= 2 && entityId.trim().length >= 1 && content.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquarePlus className="size-4 text-primary" />
            <span>
              {parentCommentId
                ? t('admin.calendarTemplates.comments.createDialog.replyTitle', {
                    id: parentCommentId,
                  })
                : t('admin.calendarTemplates.comments.createDialog.title')}
            </span>
          </DialogTitle>
          <DialogDescription>
            {t('admin.calendarTemplates.comments.createDialog.description')}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit && !isPending) runCreate();
          }}
        >
          <DialogBody className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.comments.fields.entityType')}
                </label>
                <Input
                  value={entityType}
                  onChange={(e) => setEntityType(e.target.value)}
                  placeholder={t('admin.calendarTemplates.comments.fields.entityTypePlaceholder')}
                  disabled={parentCommentId !== null}
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.comments.fields.entityId')}
                </label>
                <Input
                  value={entityId}
                  onChange={(e) => setEntityId(e.target.value)}
                  placeholder={t('admin.calendarTemplates.comments.fields.entityIdPlaceholder')}
                  disabled={parentCommentId !== null}
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.comments.fields.content')}
              </label>
              <textarea
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={t('admin.calendarTemplates.comments.fields.contentPlaceholder')}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg focus:border-primary focus:outline-none"
                required
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-fg">
              <input
                type="checkbox"
                checked={isInternal}
                onChange={(e) => setIsInternal(e.target.checked)}
                className="size-3.5 rounded border-border accent-primary"
              />
              <span>{t('admin.calendarTemplates.comments.fields.isInternal')}</span>
            </label>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.calendarTemplates.calendar.actions.close')}
            </Button>
            <Button type="submit" disabled={!canSubmit || isPending}>
              {isPending
                ? t('admin.calendarTemplates.comments.createDialog.submitting')
                : t('admin.calendarTemplates.comments.createDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog chỉnh sửa nội dung bình luận. */
export const EditCommentDialog: React.FC<{
  comment: RecordCommentItem | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}> = ({ comment, onOpenChange, onUpdated }) => {
  const { t } = useLocale();
  const [content, setContent] = useState(comment?.content ?? '');
  const [editReason, setEditReason] = useState('');

  const { mutate: runUpdate, isPending } = useAppMutation({
    mutationFn: () =>
      adminCalendarTemplatesApi.updateComment(comment?.id ?? 0, {
        content: content.trim(),
        editReason: editReason.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.calendarTemplates.comments.toast.updated'));
      onOpenChange(false);
      onUpdated();
    },
  });

  if (!comment) return null;

  return (
    <Dialog open={true} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="size-4 text-primary" />
            <span>
              {t('admin.calendarTemplates.comments.editDialog.title', { id: comment.id })}
            </span>
          </DialogTitle>
          <DialogDescription>
            {t('admin.calendarTemplates.comments.editDialog.description')}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (content.trim().length > 0 && !isPending) runUpdate();
          }}
        >
          <DialogBody className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.comments.fields.content')}
              </label>
              <textarea
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg focus:border-primary focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.comments.fields.editReason')}
              </label>
              <Input
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder={t('admin.calendarTemplates.comments.fields.editReasonPlaceholder')}
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.calendarTemplates.calendar.actions.close')}
            </Button>
            <Button type="submit" disabled={!content.trim() || isPending}>
              {isPending
                ? t('admin.calendarTemplates.comments.editDialog.submitting')
                : t('admin.calendarTemplates.comments.editDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
