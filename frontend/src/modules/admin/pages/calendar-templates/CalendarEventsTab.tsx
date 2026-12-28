import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  BellRing,
  CalendarCheck,
  CalendarDays,
  Eye,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  Search,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminCalendarTemplatesApi,
  type CalendarEventItem,
} from '../../services/admin-calendar-templates.api';
import { CalTplEmptyCard } from './CalTplEmptyCard';
import { CalendarEventDetailDrawer, CalendarEventFormSheet } from './CalendarEventDialogs';
import {
  ALL_FILTER,
  CALENDAR_EVENT_TYPE_OPTIONS,
  CALENDAR_STATUS_OPTIONS,
  CALENDAR_VISIBILITY_OPTIONS,
  calendarStatusTone,
} from './cal-tpl-helpers';

export const CalendarEventsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canCreate = isSuperAdmin || hasPermission('calendar.create');
  const canManage = isSuperAdmin || hasPermission('calendar.update') || hasPermission('calendar.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [typeFilter, setTypeFilter] = useState<string>(ALL_FILTER);
  const [visibilityFilter, setVisibilityFilter] = useState<string>(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState<string>(ALL_FILTER);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEventItem | null>(null);
  const [detailEventId, setDetailEventId] = useState<number | null>(null);

  const {
    data: eventsData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'calendar', 'events'], () =>
    adminCalendarTemplatesApi.listEvents({ limit: 100 }),
  );

  const { data: providersData } = useLiveQuery(['admin', 'calendar', 'providers'], () =>
    adminCalendarTemplatesApi.listProviders(),
  );

  const events = useMemo(() => eventsData ?? [], [eventsData]);
  const providers = useMemo(() => providersData ?? [], [providersData]);

  const kpi = useMemo(() => {
    let scheduled = 0;
    let recurring = 0;
    for (const ev of events) {
      if (ev.statusName === 'SCHEDULED' || ev.statusName === 'IN_PROGRESS') scheduled += 1;
      if (ev.isRecurring) recurring += 1;
    }
    const connectedProviders = providers.filter((p) => p.enabled).length;
    return {
      total: events.length,
      scheduled,
      recurring,
      connectedProviders,
    };
  }, [events, providers]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (typeFilter !== ALL_FILTER && ev.eventType !== typeFilter) return false;
      if (visibilityFilter !== ALL_FILTER && ev.visibility !== visibilityFilter) return false;
      if (statusFilter !== ALL_FILTER && ev.statusName !== statusFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.code.toLowerCase().includes(q) ||
        (ev.location ?? '').toLowerCase().includes(q) ||
        (ev.resourceCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [events, deferredSearch, typeFilter, visibilityFilter, statusFilter]);

  const { mutate: runScanReminders, isPending: isScanning } = useAppMutation({
    mutationFn: () => adminCalendarTemplatesApi.scanReminders(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.calendarTemplates.calendar.toast.remindersScanned', {
          due: formatNumber(res.dueReminderCount, locale),
          dispatched: formatNumber(res.dispatchedCount, locale),
        }),
      );
    },
  });

  const kpiCards = [
    {
      label: t('admin.calendarTemplates.kpi.totalEvents'),
      value: kpi.total,
      icon: CalendarDays,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.calendarTemplates.kpi.scheduledEvents'),
      value: kpi.scheduled,
      icon: CalendarCheck,
      toneClass: 'text-info',
    },
    {
      label: t('admin.calendarTemplates.kpi.recurringEvents'),
      value: kpi.recurring,
      icon: Repeat,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.calendarTemplates.kpi.connectedProviders'),
      value: kpi.connectedProviders,
      icon: Link2,
      toneClass: 'text-warn',
    },
  ];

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

      {providers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs">
          <span className="font-medium text-muted">
            {t('admin.calendarTemplates.calendar.providersLabel')}
          </span>
          {providers.map((prov) => (
            <Badge
              key={prov.provider}
              tone={prov.enabled ? 'ok' : 'unknown'}
              variant="soft"
            >
              {prov.displayName} ·{' '}
              {prov.enabled
                ? t('admin.calendarTemplates.calendar.providerEnabled')
                : t('admin.calendarTemplates.calendar.providerDisabled')}
            </Badge>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-72">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.calendarTemplates.calendar.searchPlaceholder')}
              className="pl-8"
            />
          </div>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.calendarTemplates.calendar.allEventTypes')}
              </SelectItem>
              {CALENDAR_EVENT_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {t(`admin.calendarTemplates.calendar.types.${opt}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={visibilityFilter} onValueChange={setVisibilityFilter}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.calendarTemplates.calendar.allVisibilities')}
              </SelectItem>
              {CALENDAR_VISIBILITY_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {t(`admin.calendarTemplates.calendar.visibilities.${opt}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.calendarTemplates.calendar.allStatuses')}
              </SelectItem>
              {CALENDAR_STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {t(`admin.calendarTemplates.calendar.statuses.${opt}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            {t('admin.calendarTemplates.calendar.refresh')}
          </Button>

          {canManage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isScanning}
              onClick={() => runScanReminders()}
            >
              <BellRing className="mr-1.5 size-3.5" />
              {isScanning
                ? t('admin.calendarTemplates.calendar.scanning')
                : t('admin.calendarTemplates.calendar.scanReminders')}
            </Button>
          )}

          {canCreate && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingEvent(null);
                setFormOpen(true);
              }}
            >
              <Plus className="mr-1.5 size-3.5" />
              {t('admin.calendarTemplates.calendar.createEvent')}
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <CalTplEmptyCard
          bordered
          icon={<CalendarDays className="size-6 text-muted" />}
          title={t('admin.calendarTemplates.calendar.emptyTitle')}
          description={t('admin.calendarTemplates.calendar.emptyDescription')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <Table className="w-full table-fixed text-left text-xs">
            <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <TableRow>
                <TableHead className="px-4 py-2.5">
                  {t('admin.calendarTemplates.calendar.columns.event')}
                </TableHead>
                <TableHead className="w-24 px-3 py-2.5">
                  {t('admin.calendarTemplates.calendar.columns.type')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5">
                  {t('admin.calendarTemplates.calendar.columns.schedule')}
                </TableHead>
                <TableHead className="w-24 px-3 py-2.5">
                  {t('admin.calendarTemplates.calendar.columns.visibility')}
                </TableHead>
                <TableHead className="w-20 px-3 py-2.5 text-center">
                  {t('admin.calendarTemplates.calendar.columns.participants')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5">
                  {t('admin.calendarTemplates.calendar.columns.status')}
                </TableHead>
                <TableHead className="w-24 px-4 py-2.5 text-right">
                  {t('admin.calendarTemplates.calendar.columns.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((ev) => (
                <TableRow
                  key={ev.id}
                  className="transition-colors hover:bg-surface-subtle/40"
                >
                  <TableCell className="overflow-hidden px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setDetailEventId(ev.id)}
                      className="block w-full min-w-0 max-w-full overflow-hidden text-left font-medium text-fg hover:text-primary"
                    >
                      <div className="truncate font-semibold">{ev.title}</div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
                        {[ev.code, ev.location, ev.resourceCode].filter(Boolean).join(' · ')}
                      </div>
                    </button>
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="outline" tone="unknown">
                      {t(`admin.calendarTemplates.calendar.types.${ev.eventType}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 text-[11px] text-fg">
                    <div className="font-mono">{formatDateTime(ev.startAt, locale)}</div>
                    <div className="font-mono text-muted">{formatDateTime(ev.endAt, locale)}</div>
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="soft" tone="info">
                      {t(`admin.calendarTemplates.calendar.visibilities.${ev.visibility}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 text-center font-mono text-fg">
                    {formatNumber(ev.participantCount, locale)}
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="soft" tone={calendarStatusTone(ev.statusName)}>
                      {t(`admin.calendarTemplates.calendar.statuses.${ev.statusName}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        title={t('admin.calendarTemplates.calendar.actions.view')}
                        aria-label={t('admin.calendarTemplates.calendar.actions.view')}
                        onClick={() => setDetailEventId(ev.id)}
                      >
                        <Eye className="size-3.5" />
                      </Button>
                      {canManage && ev.statusName !== 'CANCELLED' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          title={t('admin.calendarTemplates.calendar.actions.edit')}
                          aria-label={t('admin.calendarTemplates.calendar.actions.edit')}
                          onClick={() => {
                            setEditingEvent(ev);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {formOpen && (
        <CalendarEventFormSheet
          key={editingEvent ? `edit-${editingEvent.id}` : 'create-event'}
          open={formOpen}
          editingEvent={editingEvent}
          onOpenChange={setFormOpen}
          onSaved={() => void refetch()}
        />
      )}

      <CalendarEventDetailDrawer
        eventId={detailEventId}
        providers={providers}
        canManage={canManage}
        onClose={() => setDetailEventId(null)}
        onUpdated={() => void refetch()}
      />
    </div>
  );
};
