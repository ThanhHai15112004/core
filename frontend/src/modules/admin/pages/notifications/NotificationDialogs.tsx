import React, { useState } from 'react';
import { Ban, CheckCircle2, Send, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { CopyButton } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@core/ui/primitives';
import {
  adminNotificationsApi,
  type NotificationChannelName,
  type NotificationTargetTypeName,
} from '../../services/admin-notifications.api';
import {
  CATEGORY_OPTIONS,
  CHANNEL_OPTIONS,
  EXTERNAL_CHANNEL_OPTIONS,
  PRIORITY_OPTIONS,
  SUPPRESSION_REASON_OPTIONS,
  TARGET_TYPE_OPTIONS,
  priorityTone,
} from './notification-helpers';

/** Dialog phát thông báo mới tới người dùng, nhóm, vai trò hoặc đơn vị. */
export const SendNotificationDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent: () => void;
}> = ({ open, onOpenChange, onSent }) => {
  const { t, locale } = useLocale();
  const [targetType, setTargetType] = useState<NotificationTargetTypeName>('SINGLE_USER');
  const [targetValue, setTargetValue] = useState('1');
  const [category, setCategory] = useState('SYSTEM');
  const [priority, setPriority] = useState('NORMAL');
  const [channels, setChannels] = useState<NotificationChannelName[]>(['IN_APP']);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [actionUrl, setActionUrl] = useState('');

  const toggleChannel = (ch: NotificationChannelName) => {
    setChannels((prev) =>
      prev.includes(ch) ? (prev.length > 1 ? prev.filter((item) => item !== ch) : prev) : [...prev, ch],
    );
  };

  const { mutate: runSend, isPending } = useAppMutation({
    mutationFn: () => {
      const tokens = targetValue
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const numericTokens = tokens.map((s) => Number(s)).filter((n) => Number.isFinite(n) && n > 0);
      return adminNotificationsApi.sendNotification({
        targetType,
        ...(targetType === 'SINGLE_USER' ? { userId: numericTokens[0] ?? 1 } : {}),
        ...(targetType === 'USER_GROUP' ? { userIds: numericTokens } : {}),
        ...(targetType === 'ROLE' ? { roleCodes: tokens } : {}),
        ...(targetType === 'ORG_UNIT' ? { organizationUnitIds: numericTokens } : {}),
        category,
        priority,
        channels,
        title: title.trim(),
        content: content.trim(),
        ...(actionUrl.trim() ? { actionUrl: actionUrl.trim() } : {}),
      });
    },
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.notifications.toast.sent', {
          count: formatNumber(res.totalDelivered, locale),
        }),
      );
      onOpenChange(false);
      onSent();
    },
  });

  const targetLabelKey =
    targetType === 'SINGLE_USER'
      ? 'userIdLabel'
      : targetType === 'USER_GROUP'
        ? 'userIdsLabel'
        : targetType === 'ROLE'
          ? 'roleCodesLabel'
          : 'orgUnitIdsLabel';

  const targetPlaceholderKey =
    targetType === 'SINGLE_USER'
      ? 'userIdPlaceholder'
      : targetType === 'USER_GROUP'
        ? 'userIdsPlaceholder'
        : targetType === 'ROLE'
          ? 'roleCodesPlaceholder'
          : 'orgUnitIdsPlaceholder';

  const canSubmit = targetValue.trim().length > 0 && title.trim().length > 0 && content.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="size-4 text-primary" />
            <span>{t('admin.notifications.dispatches.sendDialog.title')}</span>
          </DialogTitle>
          <DialogDescription>
            {t('admin.notifications.dispatches.sendDialog.description')}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit && !isPending) runSend();
          }}
        >
          <DialogBody className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.notifications.dispatches.sendDialog.targetTypeLabel')}
                </label>
                <Select
                  value={targetType}
                  onValueChange={(v) => setTargetType(v as NotificationTargetTypeName)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TARGET_TYPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {t(`admin.notifications.targets.${opt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t(`admin.notifications.dispatches.sendDialog.${targetLabelKey}`)}
                </label>
                <Input
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  placeholder={t(`admin.notifications.dispatches.sendDialog.${targetPlaceholderKey}`)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.notifications.dispatches.sendDialog.categoryLabel')}
                </label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {t(`admin.notifications.categories.${opt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.notifications.dispatches.sendDialog.priorityLabel')}
                </label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {t(`admin.notifications.priorities.${opt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-fg">
                {t('admin.notifications.dispatches.sendDialog.channelsLabel')}
              </div>
              <div className="flex flex-wrap gap-3 rounded-lg border border-border bg-surface-subtle/40 p-2.5 text-xs">
                {CHANNEL_OPTIONS.map((ch) => (
                  <label key={ch} className="flex items-center gap-1.5 text-fg">
                    <input
                      type="checkbox"
                      checked={channels.includes(ch)}
                      onChange={() => toggleChannel(ch)}
                      className="size-3.5 rounded border-border accent-primary"
                    />
                    <span>{t(`admin.notifications.channels.${ch}`)}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.notifications.dispatches.sendDialog.titleLabel')}
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('admin.notifications.dispatches.sendDialog.titlePlaceholder')}
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.notifications.dispatches.sendDialog.contentLabel')}
              </label>
              <textarea
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={t('admin.notifications.dispatches.sendDialog.contentPlaceholder')}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg focus:border-primary focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.notifications.dispatches.sendDialog.actionUrlLabel')}
              </label>
              <Input
                value={actionUrl}
                onChange={(e) => setActionUrl(e.target.value)}
                placeholder={t('admin.notifications.dispatches.sendDialog.actionUrlPlaceholder')}
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.notifications.common.close')}
            </Button>
            <Button type="submit" disabled={!canSubmit || isPending}>
              {isPending
                ? t('admin.notifications.dispatches.sendDialog.sending')
                : t('admin.notifications.dispatches.sendDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

/** Drawer chi tiết một lượt phát thông báo và trạng thái người nhận. */
export const DispatchDetailDrawer: React.FC<{
  dispatchId: number | null;
  onClose: () => void;
}> = ({ dispatchId, onClose }) => {
  const { t, locale } = useLocale();

  const { data: detail, isLoading } = useLiveQuery(
    ['admin', 'notifications', 'dispatch-detail', dispatchId],
    () => adminNotificationsApi.getDispatchDetail(dispatchId ?? 0),
    { enabled: dispatchId !== null },
  );

  return (
    <Sheet open={dispatchId !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full max-w-2xl overflow-y-auto p-6">
        <div className="space-y-1 border-b border-border pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle>
              {detail?.title ?? t('admin.notifications.dispatches.viewDetail')}
            </SheetTitle>
            {detail && (
              <Badge variant="soft" tone={priorityTone(detail.priorityName)}>
                {t(`admin.notifications.priorities.${detail.priorityName}`)}
              </Badge>
            )}
          </div>
          <SheetDescription>
            {t('admin.notifications.dispatches.detailDrawer.subtitle')}
          </SheetDescription>
        </div>

        {isLoading || !detail ? (
          <div className="flex min-h-[200px] items-center justify-center text-xs text-muted">
            {t('admin.notifications.dispatches.detailDrawer.loading')}
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{t('admin.notifications.dispatches.detailDrawer.codeLabel')}</span>
              <span className="font-mono font-semibold text-fg">{detail.code}</span>
              <CopyButton value={detail.code} />
              <Badge variant="outline" tone="unknown">
                {t(`admin.notifications.categories.${detail.categoryName}`)}
              </Badge>
              {detail.channels.map((ch) => (
                <Badge key={ch} variant="soft" tone="info">
                  {t(`admin.notifications.channels.${ch}`)}
                </Badge>
              ))}
            </div>

            <div className="rounded-lg border border-border bg-surface-subtle/50 p-3.5 text-xs">
              <div className="mb-1 text-[11px] font-medium text-muted">
                {t('admin.notifications.dispatches.detailDrawer.contentLabel')}
              </div>
              <p className="whitespace-pre-wrap text-fg">{detail.content}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                {
                  label: t('admin.notifications.dispatches.detailDrawer.targetedCount'),
                  val: detail.totalTargeted,
                },
                {
                  label: t('admin.notifications.dispatches.detailDrawer.deliveredCount'),
                  val: detail.totalDelivered,
                },
                {
                  label: t('admin.notifications.dispatches.detailDrawer.readCount'),
                  val: detail.readCount,
                },
                {
                  label: t('admin.notifications.dispatches.detailDrawer.skippedCount'),
                  val: detail.totalSkippedByPref,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-border bg-surface-subtle/40 p-3"
                >
                  <div className="text-[11px] text-muted">{stat.label}</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-fg">
                    {formatNumber(stat.val, locale)}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2 rounded-lg border border-border bg-surface p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                <Users className="size-3.5 text-primary" />
                <span>
                  {t('admin.notifications.dispatches.detailDrawer.recipientsTitle', {
                    count: formatNumber(detail.recipients.length, locale),
                  })}
                </span>
              </div>

              {detail.recipients.length === 0 ? (
                <p className="text-xs text-muted">
                  {t('admin.notifications.dispatches.detailDrawer.noRecipients')}
                </p>
              ) : (
                <ul className="divide-y divide-border text-xs">
                  {detail.recipients.map((rec) => (
                    <li
                      key={rec.recipientEntryId}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium text-fg">
                          {`#${rec.recipientUserId}`}
                        </span>
                        <Badge variant="outline" tone="unknown">
                          {t(`admin.notifications.channels.${rec.channelName}`)}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-muted">
                          {formatDateTime(rec.deliveredAt, locale)}
                        </span>
                        <Badge variant="soft" tone={rec.isRead ? 'ok' : 'info'}>
                          {rec.isRead ? (
                            <CheckCircle2 className="mr-1 inline size-3" />
                          ) : null}
                          {rec.isRead
                            ? t('admin.notifications.dispatches.detailDrawer.readBadge')
                            : t('admin.notifications.dispatches.detailDrawer.unreadBadge')}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

/** Dialog thêm địa chỉ hoặc token vào Suppression List. */
export const AddSuppressionDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: () => void;
}> = ({ open, onOpenChange, onAdded }) => {
  const { t } = useLocale();
  const [channel, setChannel] = useState<'EMAIL' | 'SMS' | 'PUSH'>('EMAIL');
  const [destination, setDestination] = useState('');
  const [reason, setReason] = useState('MANUAL_BLOCK');
  const [note, setNote] = useState('');

  const { mutate: runAdd, isPending } = useAppMutation({
    mutationFn: () =>
      adminNotificationsApi.addSuppression({
        channel,
        destination: destination.trim(),
        reason,
        ...(note.trim() ? { errorMessage: note.trim() } : {}),
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.notifications.toast.suppressionAdded'));
      onOpenChange(false);
      onAdded();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Ban className="size-4 text-crit" />
            <span>{t('admin.notifications.suppressions.addDialog.title')}</span>
          </DialogTitle>
          <DialogDescription>
            {t('admin.notifications.suppressions.addDialog.description')}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (destination.trim().length >= 2 && !isPending) runAdd();
          }}
        >
          <DialogBody className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.notifications.suppressions.addDialog.channelLabel')}
              </label>
              <Select
                value={channel}
                onValueChange={(v) => setChannel(v as 'EMAIL' | 'SMS' | 'PUSH')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXTERNAL_CHANNEL_OPTIONS.map((ch) => (
                    <SelectItem key={ch} value={ch}>
                      {t(`admin.notifications.channels.${ch}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.notifications.suppressions.addDialog.destinationLabel')}
              </label>
              <Input
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={t('admin.notifications.suppressions.addDialog.destinationPlaceholder')}
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.notifications.suppressions.addDialog.reasonLabel')}
              </label>
              <Select value={reason} onValueChange={setReason}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUPPRESSION_REASON_OPTIONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(`admin.notifications.suppressionReasons.${r}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.notifications.suppressions.addDialog.noteLabel')}
              </label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('admin.notifications.suppressions.addDialog.notePlaceholder')}
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.notifications.common.close')}
            </Button>
            <Button type="submit" disabled={destination.trim().length < 2 || isPending}>
              {isPending
                ? t('admin.notifications.suppressions.addDialog.submitting')
                : t('admin.notifications.suppressions.addDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
