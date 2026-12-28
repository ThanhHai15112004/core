import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { CopyButton } from '@core/ui/blocks';
import {
  Badge,
  Button,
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
  adminCalendarTemplatesApi,
  type CalendarConflictCheckResult,
  type CalendarEventDetail,
  type CalendarEventItem,
  type CalendarProviderStatus,
} from '../../services/admin-calendar-templates.api';
import {
  CALENDAR_EVENT_TYPE_OPTIONS,
  CALENDAR_RECURRENCE_OPTIONS,
  CALENDAR_RSVP_OPTIONS,
  CALENDAR_VISIBILITY_OPTIONS,
  calendarStatusTone,
  defaultEventWindow,
  fromDateTimeLocal,
  toDateTimeLocal,
} from './cal-tpl-helpers';

/** Sheet tạo mới hoặc cập nhật sự kiện lịch kèm kiểm tra trùng lịch. */
export const CalendarEventFormSheet: React.FC<{
  open: boolean;
  editingEvent: CalendarEventItem | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ open, editingEvent, onOpenChange, onSaved }) => {
  const { t, locale } = useLocale();
  const initialWindow = defaultEventWindow();

  const [title, setTitle] = useState(editingEvent?.title ?? '');
  const [eventType, setEventType] = useState(editingEvent?.eventType ?? 'MEETING');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'INTERNAL' | 'PRIVATE'>(
    (editingEvent?.visibility as 'PUBLIC' | 'INTERNAL' | 'PRIVATE') ?? 'PUBLIC',
  );
  const [startAt, setStartAt] = useState(
    editingEvent ? toDateTimeLocal(editingEvent.startAt) : initialWindow.startAt,
  );
  const [endAt, setEndAt] = useState(
    editingEvent ? toDateTimeLocal(editingEvent.endAt) : initialWindow.endAt,
  );
  const [location, setLocation] = useState(editingEvent?.location ?? '');
  const [resourceCode, setResourceCode] = useState(editingEvent?.resourceCode ?? '');
  const [description, setDescription] = useState(editingEvent?.description ?? '');
  const [frequency, setFrequency] = useState<'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY'>(
    editingEvent?.recurrenceRule?.frequency ?? 'NONE',
  );
  const [interval, setInterval] = useState(String(editingEvent?.recurrenceRule?.interval ?? 1));
  const [conflictResult, setConflictResult] = useState<CalendarConflictCheckResult | null>(null);

  const buildRecurrence = () =>
    frequency === 'NONE'
      ? { frequency: 'NONE' as const, interval: 1 }
      : {
          frequency,
          interval: Math.max(1, Number(interval) || 1),
        };

  const { mutate: runConflictCheck, isPending: isChecking } = useAppMutation({
    mutationFn: async () => {
      const startIso = fromDateTimeLocal(startAt);
      const endIso = fromDateTimeLocal(endAt);
      if (!startIso || !endIso) {
        throw new Error('Invalid date window');
      }
      return adminCalendarTemplatesApi.checkConflicts({
        startAt: startIso,
        endAt: endIso,
        resourceCode: resourceCode.trim() || null,
        excludeEventId: editingEvent?.id ?? null,
        recurrenceRule: buildRecurrence(),
      });
    },
    success: false,
    onSuccess: (res) => {
      setConflictResult(res);
    },
  });

  const { mutate: runSave, isPending: isSaving } = useAppMutation({
    mutationFn: async () => {
      const startIso = fromDateTimeLocal(startAt);
      const endIso = fromDateTimeLocal(endAt);
      if (!startIso || !endIso) {
        throw new Error('Invalid date window');
      }
      const recurrenceRule = buildRecurrence();
      if (editingEvent) {
        return adminCalendarTemplatesApi.updateEvent(editingEvent.id, {
          title: title.trim(),
          eventType,
          visibility,
          startAt: startIso,
          endAt: endIso,
          location: location.trim() || null,
          resourceCode: resourceCode.trim() || null,
          description: description.trim() || null,
          recurrenceRule,
          allowConflictOverride: true,
        });
      }
      return adminCalendarTemplatesApi.createEvent({
        title: title.trim(),
        eventType,
        visibility,
        startAt: startIso,
        endAt: endIso,
        location: location.trim() || null,
        resourceCode: resourceCode.trim() || null,
        description: description.trim() || null,
        recurrenceRule,
        allowConflictOverride: true,
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(
        editingEvent
          ? t('admin.calendarTemplates.calendar.toast.updated')
          : t('admin.calendarTemplates.calendar.toast.created'),
      );
      onOpenChange(false);
      onSaved();
    },
  });

  const canSubmit = title.trim().length > 0 && Boolean(fromDateTimeLocal(startAt)) && Boolean(fromDateTimeLocal(endAt));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full max-w-xl overflow-y-auto p-6">
        <div className="space-y-1 border-b border-border pb-4">
          <SheetTitle>
            {editingEvent
              ? t('admin.calendarTemplates.calendar.editEvent')
              : t('admin.calendarTemplates.calendar.createEvent')}
          </SheetTitle>
          <SheetDescription>{t('admin.calendarTemplates.calendar.drawer.subtitle')}</SheetDescription>
        </div>

        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit && !isSaving) runSave();
          }}
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-fg">
              {t('admin.calendarTemplates.calendar.fields.title')}
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('admin.calendarTemplates.calendar.fields.titlePlaceholder')}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.calendar.fields.eventType')}
              </label>
              <Select value={eventType} onValueChange={setEventType}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CALENDAR_EVENT_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {t(`admin.calendarTemplates.calendar.types.${opt}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.calendar.fields.visibility')}
              </label>
              <Select
                value={visibility}
                onValueChange={(val) => setVisibility(val as 'PUBLIC' | 'INTERNAL' | 'PRIVATE')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CALENDAR_VISIBILITY_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {t(`admin.calendarTemplates.calendar.visibilities.${opt}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.calendar.fields.startAt')}
              </label>
              <Input
                type="datetime-local"
                value={startAt}
                onChange={(e) => {
                  setStartAt(e.target.value);
                  setConflictResult(null);
                }}
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.calendar.fields.endAt')}
              </label>
              <Input
                type="datetime-local"
                value={endAt}
                onChange={(e) => {
                  setEndAt(e.target.value);
                  setConflictResult(null);
                }}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.calendar.fields.location')}
              </label>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={t('admin.calendarTemplates.calendar.fields.locationPlaceholder')}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.calendar.fields.resourceCode')}
              </label>
              <Input
                value={resourceCode}
                onChange={(e) => {
                  setResourceCode(e.target.value);
                  setConflictResult(null);
                }}
                placeholder={t('admin.calendarTemplates.calendar.fields.resourcePlaceholder')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.calendar.fields.recurrenceFrequency')}
              </label>
              <Select
                value={frequency}
                onValueChange={(val) => setFrequency(val as 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CALENDAR_RECURRENCE_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {t(`admin.calendarTemplates.calendar.recurrence.${opt}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {frequency !== 'NONE' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.calendar.fields.recurrenceInterval')}
                </label>
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={interval}
                  onChange={(e) => setInterval(e.target.value)}
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-fg">
              {t('admin.calendarTemplates.calendar.fields.description')}
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('admin.calendarTemplates.calendar.fields.descriptionPlaceholder')}
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg focus:border-primary focus:outline-none"
            />
          </div>

          <div className="rounded-lg border border-border bg-surface-subtle/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isChecking || !fromDateTimeLocal(startAt) || !fromDateTimeLocal(endAt)}
                onClick={() => runConflictCheck()}
              >
                <ShieldAlert className="mr-1.5 size-3.5" />
                {isChecking
                  ? t('admin.calendarTemplates.calendar.actions.checkingConflicts')
                  : t('admin.calendarTemplates.calendar.actions.checkConflicts')}
              </Button>

              {conflictResult && !conflictResult.hasConflict && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ok">
                  <CheckCircle2 className="size-3.5" />
                  {t('admin.calendarTemplates.calendar.conflictClear')}
                </span>
              )}
              {conflictResult && conflictResult.hasConflict && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-warn">
                  <AlertTriangle className="size-3.5" />
                  {t('admin.calendarTemplates.calendar.conflictFound', {
                    count: formatNumber(conflictResult.conflicts.length, locale),
                  })}
                </span>
              )}
            </div>

            {conflictResult && conflictResult.conflicts.length > 0 && (
              <ul className="mt-2.5 space-y-1.5 border-t border-border pt-2 text-xs text-muted">
                {conflictResult.conflicts.slice(0, 3).map((c, idx) => (
                  <li key={`${c.conflictingEventId}-${idx}`} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 size-3 shrink-0 text-warn" />
                    <span>
                      <strong className="text-fg">{c.conflictingEventTitle}</strong> ({c.conflictingEventCode}) —{' '}
                      {formatDateTime(c.overlapStartAt, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.calendarTemplates.calendar.actions.close')}
            </Button>
            <Button type="submit" disabled={!canSubmit || isSaving}>
              {isSaving
                ? t('admin.calendarTemplates.calendar.actions.saving')
                : t('admin.calendarTemplates.calendar.actions.save')}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
};

/** Drawer xem chi tiết sự kiện, RSVP, đồng bộ lịch ngoài, hủy lịch và lịch sử thay đổi. */
export const CalendarEventDetailDrawer: React.FC<{
  eventId: number | null;
  providers: readonly CalendarProviderStatus[];
  canManage: boolean;
  onClose: () => void;
  onUpdated: () => void;
}> = ({ eventId, providers, canManage, onClose, onUpdated }) => {
  const { t, locale } = useLocale();
  const [cancelReason, setCancelReason] = useState('');

  const {
    data: detail,
    isLoading,
    refetch,
  } = useLiveQuery(
    ['admin', 'calendar', 'detail', eventId],
    () => adminCalendarTemplatesApi.getEventById(eventId ?? 0),
    { enabled: eventId !== null },
  );

  const { mutate: runRsvp, isPending: isRsvping } = useAppMutation({
    mutationFn: (rsvpStatus: 'ACCEPTED' | 'TENTATIVE' | 'DECLINED') =>
      adminCalendarTemplatesApi.updateRsvp(eventId ?? 0, { rsvpStatus }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.calendarTemplates.calendar.toast.rsvpUpdated'));
      void refetch();
      onUpdated();
    },
  });

  const { mutate: runSync, isPending: isSyncing } = useAppMutation({
    mutationFn: (provider: 'GOOGLE' | 'MICROSOFT') =>
      adminCalendarTemplatesApi.syncExternal(eventId ?? 0, { providers: [provider] }),
    success: false,
    onSuccess: (res, provider) => {
      const failed = Object.values(res.bindings).find(
        (binding) => binding.provider === provider && binding.syncStatus === 'FAILED',
      );
      if (failed) {
        toast.error(t('admin.calendarTemplates.calendar.toast.syncFailed', { provider }), {
          description: failed.lastError ?? undefined,
        });
      } else {
        toast.success(t('admin.calendarTemplates.calendar.toast.synced', { provider }));
      }
      void refetch();
      onUpdated();
    },
  });

  const { mutate: runCancel, isPending: isCancelling } = useAppMutation({
    mutationFn: () =>
      adminCalendarTemplatesApi.cancelEvent(eventId ?? 0, { reason: cancelReason.trim() }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.calendarTemplates.calendar.toast.cancelled'));
      setCancelReason('');
      void refetch();
      onUpdated();
    },
  });

  const enabledProviders = providers.filter((p) => p.enabled);

  return (
    <Sheet open={eventId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full max-w-2xl overflow-y-auto p-6">
        <div className="space-y-1 border-b border-border pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle>{detail?.title ?? t('admin.calendarTemplates.calendar.actions.view')}</SheetTitle>
            {detail && (
              <Badge tone={calendarStatusTone(detail.statusName)} variant="soft">
                {t(`admin.calendarTemplates.calendar.statuses.${detail.statusName}`)}
              </Badge>
            )}
          </div>
          <SheetDescription>{t('admin.calendarTemplates.calendar.drawer.subtitle')}</SheetDescription>
        </div>

        {isLoading || !detail ? (
          <div className="flex min-h-[200px] items-center justify-center text-xs text-muted">
            {t('admin.calendarTemplates.calendar.drawer.loading')}
          </div>
        ) : (
          <DrawerDetailBody
            detail={detail}
            enabledProviders={enabledProviders}
            canManage={canManage}
            cancelReason={cancelReason}
            onCancelReasonChange={setCancelReason}
            onRsvp={runRsvp}
            isRsvping={isRsvping}
            onSync={runSync}
            isSyncing={isSyncing}
            onCancel={runCancel}
            isCancelling={isCancelling}
            locale={locale}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};

const DrawerDetailBody: React.FC<{
  detail: CalendarEventDetail;
  enabledProviders: readonly CalendarProviderStatus[];
  canManage: boolean;
  cancelReason: string;
  onCancelReasonChange: (v: string) => void;
  onRsvp: (status: 'ACCEPTED' | 'TENTATIVE' | 'DECLINED') => void;
  isRsvping: boolean;
  onSync: (provider: 'GOOGLE' | 'MICROSOFT') => void;
  isSyncing: boolean;
  onCancel: () => void;
  isCancelling: boolean;
  locale: 'vi' | 'en';
}> = ({
  detail,
  enabledProviders,
  canManage,
  cancelReason,
  onCancelReasonChange,
  onRsvp,
  isRsvping,
  onSync,
  isSyncing,
  onCancel,
  isCancelling,
  locale,
}) => {
  const { t } = useLocale();
  const isCancelled = detail.statusName === 'CANCELLED';

  return (
    <div className="mt-5 space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface-subtle/50 p-3">
          <div className="text-[11px] font-medium text-muted">
            {t('admin.calendarTemplates.calendar.fields.code')}
          </div>
          <div className="mt-1 flex items-center gap-1.5 font-mono text-xs font-semibold text-fg">
            <span>{detail.code}</span>
            <CopyButton value={detail.code} />
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-subtle/50 p-3">
          <div className="text-[11px] font-medium text-muted">
            {t('admin.calendarTemplates.calendar.fields.owner')}
          </div>
          <div className="mt-1 text-xs font-medium text-fg">
            {detail.ownerFullName ?? `#${detail.ownerUserId}`}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-subtle/50 p-3">
          <div className="text-[11px] font-medium text-muted">
            {t('admin.calendarTemplates.calendar.columns.schedule')}
          </div>
          <div className="mt-1 text-xs text-fg">
            {formatDateTime(detail.startAt, locale)} → {formatDateTime(detail.endAt, locale)}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-subtle/50 p-3">
          <div className="text-[11px] font-medium text-muted">
            {t('admin.calendarTemplates.calendar.recurrenceRuleLabel')}
          </div>
          <div className="mt-1 text-xs text-fg">
            {detail.recurrenceRule && detail.recurrenceRule.frequency !== 'NONE'
              ? `${t(`admin.calendarTemplates.calendar.recurrence.${detail.recurrenceRule.frequency}`)} (${t(
                  'admin.calendarTemplates.calendar.everyInterval',
                  { interval: detail.recurrenceRule.interval },
                )})`
              : t('admin.calendarTemplates.calendar.recurrence.NONE')}
          </div>
        </div>
      </div>

      {detail.description && (
        <div className="rounded-lg border border-border bg-surface p-3 text-xs text-fg">
          {detail.description}
        </div>
      )}

      {!isCancelled && (
        <div className="space-y-2 rounded-lg border border-border bg-surface p-3.5">
          <div className="text-xs font-semibold text-fg">
            {t('admin.calendarTemplates.calendar.drawer.rsvpTitle')}
          </div>
          <div className="flex flex-wrap gap-2">
            {CALENDAR_RSVP_OPTIONS.map((status) => (
              <Button
                key={status}
                type="button"
                size="sm"
                variant="outline"
                disabled={isRsvping}
                onClick={() => onRsvp(status)}
              >
                {t(`admin.calendarTemplates.calendar.rsvp.${status}`)}
              </Button>
            ))}
          </div>
        </div>
      )}

      {!isCancelled && enabledProviders.length > 0 && (
        <div className="space-y-2 rounded-lg border border-border bg-surface p-3.5">
          <div className="text-xs font-semibold text-fg">
            {t('admin.calendarTemplates.calendar.drawer.syncTitle')}
          </div>
          <div className="flex flex-wrap gap-2">
            {enabledProviders.map((prov) => (
              <Button
                key={prov.provider}
                type="button"
                size="sm"
                variant="outline"
                disabled={isSyncing}
                onClick={() => onSync(prov.provider)}
              >
                <RefreshCw className="mr-1.5 size-3.5" />
                {t('admin.calendarTemplates.calendar.actions.syncProvider', {
                  provider: prov.displayName,
                })}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2 rounded-lg border border-border bg-surface p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
          <Users className="size-3.5 text-primary" />
          <span>
            {t('admin.calendarTemplates.calendar.drawer.participantsTitle', {
              count: formatNumber(detail.participants.length, locale),
            })}
          </span>
        </div>
        {detail.participants.length === 0 ? (
          <p className="text-xs text-muted">{t('admin.calendarTemplates.calendar.drawer.noParticipants')}</p>
        ) : (
          <ul className="divide-y divide-border text-xs">
            {detail.participants.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-1.5">
                <span className="font-medium text-fg">
                  {p.userFullName ?? p.organizationUnitName ?? `#${p.id}`}
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" tone="unknown">
                    {p.role}
                  </Badge>
                  <Badge variant="soft" tone={p.rsvpStatus === 'ACCEPTED' ? 'ok' : p.rsvpStatus === 'DECLINED' ? 'crit' : 'info'}>
                    {t(`admin.calendarTemplates.calendar.rsvp.${p.rsvpStatus}`)}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-surface p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
          <CalendarDays className="size-3.5 text-primary" />
          <span>
            {t('admin.calendarTemplates.calendar.drawer.occurrencesTitle', {
              count: formatNumber(detail.upcomingOccurrences.length, locale),
            })}
          </span>
        </div>
        {detail.upcomingOccurrences.length === 0 ? (
          <p className="text-xs text-muted">{t('admin.calendarTemplates.calendar.drawer.noOccurrences')}</p>
        ) : (
          <ul className="space-y-1 text-xs text-muted">
            {detail.upcomingOccurrences.slice(0, 5).map((occ) => (
              <li key={occ.occurrenceIndex} className="flex items-center justify-between">
                <span className="text-fg">{occ.title}</span>
                <span className="font-mono">{formatDateTime(occ.startAt, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-surface p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
          <Clock className="size-3.5 text-primary" />
          <span>
            {t('admin.calendarTemplates.calendar.drawer.historiesTitle', {
              count: formatNumber(detail.histories.length, locale),
            })}
          </span>
        </div>
        {detail.histories.length === 0 ? (
          <p className="text-xs text-muted">{t('admin.calendarTemplates.calendar.drawer.noHistories')}</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {detail.histories.slice(0, 6).map((h) => (
              <li key={h.id} className="flex items-start justify-between gap-2 border-l-2 border-border pl-2.5">
                <div>
                  <div className="font-medium text-fg">
                    {h.actionType} · {h.changeSource}
                  </div>
                  {h.reason && <div className="text-muted">{h.reason}</div>}
                </div>
                <span className="shrink-0 text-[11px] text-muted">
                  {formatDateTime(h.createdAt, locale)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {canManage && !isCancelled && (
        <div className="space-y-2 rounded-lg border border-crit/30 bg-crit/5 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-crit">
            <XCircle className="size-3.5" />
            <span>{t('admin.calendarTemplates.calendar.drawer.cancelTitle')}</span>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={cancelReason}
              onChange={(e) => onCancelReasonChange(e.target.value)}
              placeholder={t('admin.calendarTemplates.calendar.fields.cancelReasonPlaceholder')}
              className="flex-1"
            />
            <Button
              type="button"
              size="sm"
              disabled={!cancelReason.trim() || isCancelling}
              onClick={onCancel}
            >
              {t('admin.calendarTemplates.calendar.actions.confirmCancel')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
