import { useContext, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Filter,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { Badge } from '../badge';
import { Button } from '../button';
import {
  addDays,
  CALENDAR_EVENT_TONES,
  CALENDAR_TONE_LIST,
  eventOccursOnDay,
  formatClock12h,
  getMonthGridDays,
  getWeekDays,
  isSameCalendarDay,
  parseDateKey,
  parseHourIndex,
  toDateKey,
  type CalendarEventItem,
  type CalendarEventTone,
  type CalendarViewMode,
} from './helpers';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../dialog';
import { Input } from '../input';
import { Label } from '../label';
import { Popover, PopoverContent, PopoverTrigger } from '../popover';
import { Textarea } from '../textarea';

export interface EventCalendarProps {
  /** Danh sách sự kiện (hỗ trợ controlled hoặc khởi tạo bằng `defaultEvents`). */
  events?: readonly CalendarEventItem[];
  defaultEvents?: readonly CalendarEventItem[];
  onEventsChange?: (next: CalendarEventItem[]) => void;
  /** Ngày neo ban đầu (mặc định hôm nay). */
  defaultDate?: Date;
  defaultView?: CalendarViewMode;
  /** Cho phép tạo sự kiện mới bằng nút `+ New Event` (mặc định `true`). */
  allowCreate?: boolean;
  /** Cho phép xoá sự kiện trong cửa sổ chi tiết (mặc định `true`). */
  allowDelete?: boolean;
  /** Cho phép hiển thị thanh tìm kiếm và bộ lọc Colors/Tags/Categories (mặc định `true`). */
  showFilters?: boolean;
  onEventClick?: (event: CalendarEventItem) => void;
  className?: string;
}

const WEEK_HOURS = Array.from({ length: 11 }, (_, i) => i + 8); // 08:00..18:00
const DAY_HOURS = Array.from({ length: 24 }, (_, i) => i); // 00:00..23:00

const ASSIGNEE_TONE_CLS = {
  sky: 'bg-info text-inverse',
  violet: 'bg-swatch-violet text-inverse',
  mint: 'bg-ok text-inverse',
  rose: 'bg-crit text-inverse',
  amber: 'bg-warn text-inverse',
} as const;

/**
 * Lịch sự kiện tương tác đầy đủ 4 góc nhìn (`Month` · `Week` · `Day` · `List`):
 * - Điều hướng `<` · `Today` · `>`, chuyển view mượt, tìm kiếm trực tiếp và lọc theo `Colors / Tags / Categories`.
 * - Hỗ trợ tạo sự kiện mới (`+ New Event`), xem chi tiết sự kiện, sự kiện nhiều ngày, assignee initials và xoá sự kiện.
 */
export function EventCalendar({
  events: controlledEvents,
  defaultEvents = [],
  onEventsChange,
  defaultDate,
  defaultView = 'month',
  allowCreate = true,
  allowDelete = true,
  showFilters = true,
  onEventClick,
  className,
}: EventCalendarProps) {
  const localeCtx = useContext(LocaleContext);
  const locale = localeCtx?.locale ?? 'en';
  const intlLocale = locale === 'vi' ? 'vi-VN' : 'en-US';

  const today = useMemo(() => defaultDate ?? new Date(), [defaultDate]);
  const [uncontrolledEvents, setUncontrolledEvents] = useState<CalendarEventItem[]>(() => [...defaultEvents]);
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date(today));
  const [view, setView] = useState<CalendarViewMode>(defaultView);

  // Search & filter state
  const [search, setSearch] = useState('');
  const [selectedTones, setSelectedTones] = useState<CalendarEventTone[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  // Detail & Create Dialog state
  const [inspectedEvent, setInspectedEvent] = useState<CalendarEventItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDate, setDraftDate] = useState(() => toDateKey(today));
  const [draftStart, setDraftStart] = useState('09:00');
  const [draftEnd, setDraftEnd] = useState('10:00');
  const [draftTone, setDraftTone] = useState<CalendarEventTone>('sky');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftTags, setDraftTags] = useState('');
  const [draftDescription, setDraftDescription] = useState('');

  const events = controlledEvents ?? uncontrolledEvents;
  const commitEvents = (next: CalendarEventItem[]) => {
    if (controlledEvents === undefined) setUncontrolledEvents(next);
    onEventsChange?.(next);
  };

  // Discover dynamic filter options
  const allTags = useMemo(
    () => Array.from(new Set(events.flatMap((e) => e.tags ?? []))).sort(),
    [events],
  );
  const allCategories = useMemo(
    () => Array.from(new Set(events.map((e) => e.category).filter((c): c is string => Boolean(c)))).sort(),
    [events],
  );

  const hasActiveFilters =
    search.trim().length > 0 ||
    selectedTones.length > 0 ||
    selectedTags.length > 0 ||
    selectedCategories.length > 0;

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (q) {
        const hay = `${ev.title} ${ev.description ?? ''} ${ev.category ?? ''} ${(ev.tags ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (selectedTones.length > 0 && !selectedTones.includes(ev.tone ?? 'neutral')) return false;
      if (selectedCategories.length > 0 && (!ev.category || !selectedCategories.includes(ev.category))) return false;
      if (selectedTags.length > 0 && !(ev.tags ?? []).some((tag) => selectedTags.includes(tag))) return false;
      return true;
    });
  }, [events, search, selectedTones, selectedCategories, selectedTags]);

  // Weekday short headers (Sun..Sat)
  const weekdayLabels = useMemo(() => {
    const baseSunday = new Date(2026, 10, 29); // Sunday
    return Array.from({ length: 7 }, (_, i) =>
      new Intl.DateTimeFormat(intlLocale, { weekday: 'short' }).format(addDays(baseSunday, i)),
    );
  }, [intlLocale]);

  const headerTitle = useMemo(() => {
    if (view === 'list') return localeCtx?.t('ui.calendar.allEvents') ?? 'All Events';
    if (view === 'day') {
      const formatted = new Intl.DateTimeFormat(intlLocale, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(anchorDate);
      return formatted.charAt(0).toUpperCase() + formatted.slice(1);
    }
    if (view === 'week') {
      const days = getWeekDays(anchorDate);
      const fmt = new Intl.DateTimeFormat(intlLocale, { month: 'short', day: 'numeric' });
      return `${fmt.format(days[0]!)} – ${fmt.format(days[6]!)}, ${days[6]!.getFullYear()}`;
    }
    const monthYear = new Intl.DateTimeFormat(intlLocale, { month: 'long', year: 'numeric' }).format(anchorDate);
    return monthYear.charAt(0).toUpperCase() + monthYear.slice(1);
  }, [view, anchorDate, intlLocale, localeCtx]);

  const navigateStep = (direction: -1 | 1) => {
    setAnchorDate((prev) => {
      const next = new Date(prev);
      if (view === 'month') next.setMonth(next.getMonth() + direction);
      else if (view === 'week') next.setDate(next.getDate() + direction * 7);
      else next.setDate(next.getDate() + direction);
      return next;
    });
  };

  const openCreateForDate = (dateKey?: string) => {
    if (!allowCreate) return;
    setDraftTitle('');
    setDraftDate(dateKey ?? toDateKey(anchorDate));
    setDraftStart('09:00');
    setDraftEnd('10:00');
    setDraftTone('sky');
    setDraftCategory(allCategories[0] ?? '');
    setDraftTags('');
    setDraftDescription('');
    setCreateOpen(true);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftTitle.trim();
    if (!trimmed) return;
    const parsedTags = draftTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const created: CalendarEventItem = {
      id: `evt-${Date.now()}`,
      title: trimmed,
      description: draftDescription.trim() || undefined,
      date: draftDate,
      startTime: draftStart || undefined,
      endTime: draftEnd || undefined,
      tone: draftTone,
      category: draftCategory.trim() || undefined,
      tags: parsedTags.length > 0 ? parsedTags : undefined,
    };
    commitEvents([...events, created]);
    setCreateOpen(false);
  };

  const handleSelectEvent = (ev: CalendarEventItem) => {
    onEventClick?.(ev);
    setInspectedEvent(ev);
  };

  const handleDeleteEvent = (id: string) => {
    commitEvents(events.filter((e) => e.id !== id));
    setInspectedEvent(null);
  };

  const toggleItem = <T,>(list: T[], value: T, setter: (next: T[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const monthDays = useMemo(() => getMonthGridDays(anchorDate), [anchorDate]);
  const weekDays = useMemo(() => getWeekDays(anchorDate), [anchorDate]);

  const groupedListEvents = useMemo(() => {
    const sorted = [...filteredEvents].sort((a, b) =>
      `${a.date} ${a.startTime ?? ''}`.localeCompare(`${b.date} ${b.startTime ?? ''}`),
    );
    const groups: { dateKey: string; label: string; items: CalendarEventItem[] }[] = [];
    for (const ev of sorted) {
      let group = groups.find((g) => g.dateKey === ev.date);
      if (!group) {
        const d = parseDateKey(ev.date);
        const label = new Intl.DateTimeFormat(intlLocale, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        }).format(d);
        group = { dateKey: ev.date, label: label.charAt(0).toUpperCase() + label.slice(1), items: [] };
        groups.push(group);
      }
      group.items.push(ev);
    }
    return groups;
  }, [filteredEvents, intlLocale]);

  const viewTabs: { id: CalendarViewMode; label: string; icon: typeof CalendarDays }[] = [
    { id: 'month', label: localeCtx?.t('ui.calendar.month') ?? 'Month', icon: CalendarDays },
    { id: 'week', label: localeCtx?.t('ui.calendar.week') ?? 'Week', icon: Columns3 },
    { id: 'day', label: localeCtx?.t('ui.calendar.day') ?? 'Day', icon: Clock },
    { id: 'list', label: localeCtx?.t('ui.calendar.list') ?? 'List', icon: List },
  ];

  const dayKeyAnchor = toDateKey(anchorDate);
  const dayViewEvents = useMemo(
    () => filteredEvents.filter((ev) => eventOccursOnDay(ev, dayKeyAnchor)),
    [filteredEvents, dayKeyAnchor],
  );

  return (
    <div data-slot="event-calendar" className={cn('space-y-3', className)}>
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-base font-semibold tracking-tight text-fg sm:text-lg">{headerTitle}</h3>
          <div className="inline-flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => navigateStep(-1)}
              aria-label={localeCtx?.t('ui.datePicker.previousMonth')}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAnchorDate(new Date(today))}
            >
              {localeCtx?.t('ui.calendar.today')}
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => navigateStep(1)}
              aria-label={localeCtx?.t('ui.datePicker.nextMonth')}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented View Switcher */}
          <div
            role="tablist"
            className="inline-flex items-center gap-0.5 rounded-xl border border-border bg-panel-2/60 p-1"
          >
            {viewTabs.map((tab) => {
              const Icon = tab.icon;
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setView(tab.id)}
                  className={cn(
                    'inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-[background-color,color,box-shadow] duration-[var(--duration-fast)]',
                    active
                      ? 'bg-panel text-fg shadow-sm'
                      : 'text-muted hover:text-fg',
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {allowCreate && (
            <Button size="sm" onClick={() => openCreateForDate()} className="h-9 rounded-xl px-3.5">
              <Plus />
              <span>{localeCtx?.t('ui.calendar.newEvent')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Search & Filter Row */}
      {showFilters && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={localeCtx?.t('ui.calendar.searchPlaceholder')}
              className="rounded-xl bg-panel pl-9 pr-8"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={localeCtx?.t('ui.calendar.clearFilters')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-muted hover:bg-panel-2 hover:text-fg"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Colors Filter */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="rounded-lg bg-panel">
                  <Filter />
                  <span>{localeCtx?.t('ui.calendar.colors')}</span>
                  {selectedTones.length > 0 && (
                    <Badge variant="default" size="xs" className="ml-0.5 font-mono">
                      {selectedTones.length}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-52 p-2.5">
                <div className="flex flex-wrap gap-2">
                  {CALENDAR_TONE_LIST.map((tone) => {
                    const active = selectedTones.includes(tone);
                    return (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => toggleItem(selectedTones, tone, setSelectedTones)}
                        aria-pressed={active}
                        aria-label={tone}
                        className={cn(
                          'flex size-7 items-center justify-center rounded-full border transition-transform hover:scale-110',
                          CALENDAR_EVENT_TONES[tone].swatch,
                          active ? 'border-fg ring-2 ring-fg/25' : 'border-transparent',
                        )}
                      >
                        {active && <Check className="size-3.5 text-inverse" strokeWidth={2.5} />}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>

            {/* Tags Filter */}
            {allTags.length > 0 && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="rounded-lg bg-panel">
                    <Filter />
                    <span>{localeCtx?.t('ui.calendar.tags')}</span>
                    {selectedTags.length > 0 && (
                      <Badge variant="default" size="xs" className="ml-0.5 font-mono">
                        {selectedTags.length}
                      </Badge>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-52 p-2">
                  <div className="space-y-0.5">
                    {allTags.map((tag) => {
                      const active = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleItem(selectedTags, tag, setSelectedTags)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-panel-2',
                            active && 'bg-accent-soft font-medium text-accent-soft-fg',
                          )}
                        >
                          <span>{tag}</span>
                          {active && <Check className="size-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            )}

            {/* Categories Filter */}
            {allCategories.length > 0 && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="rounded-lg bg-panel">
                    <Filter />
                    <span>{localeCtx?.t('ui.calendar.categories')}</span>
                    {selectedCategories.length > 0 && (
                      <Badge variant="default" size="xs" className="ml-0.5 font-mono">
                        {selectedCategories.length}
                      </Badge>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-52 p-2">
                  <div className="space-y-0.5">
                    {allCategories.map((cat) => {
                      const active = selectedCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleItem(selectedCategories, cat, setSelectedCategories)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-panel-2',
                            active && 'bg-accent-soft font-medium text-accent-soft-fg',
                          )}
                        >
                          <span>{cat}</span>
                          {active && <Check className="size-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            )}

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setSelectedTones([]);
                  setSelectedTags([]);
                  setSelectedCategories([]);
                }}
                className="text-xs text-muted hover:text-fg"
              >
                <X />
                <span>{localeCtx?.t('ui.calendar.clearFilters')}</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* VIEW 1: MONTH GRID */}
      {view === 'month' && (
        <div
          key={`month-${anchorDate.getFullYear()}-${anchorDate.getMonth()}`}
          className="overflow-x-auto rounded-2xl border border-border bg-panel shadow-sm animate-enter-up"
        >
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 border-b border-border bg-panel-2/40">
              {weekdayLabels.map((wd, idx) => (
                <div key={idx} className="px-3 py-2 text-xs font-medium text-muted">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-border">
              {monthDays.map((day, idx) => {
                const key = toDateKey(day);
                const isCurrentMonth = day.getMonth() === anchorDate.getMonth();
                const isToday = isSameCalendarDay(day, today);
                const dayEvents = filteredEvents.filter((ev) => eventOccursOnDay(ev, key));
                const visible = dayEvents.slice(0, 3);
                const overflow = dayEvents.length - visible.length;

                return (
                  <div
                    key={idx}
                    onClick={() => openCreateForDate(key)}
                    className={cn(
                      'group/cell flex min-h-[104px] flex-col justify-between p-1.5 transition-colors',
                      allowCreate && 'cursor-pointer hover:bg-panel-2/35',
                      !isCurrentMonth && 'bg-panel-2/20',
                    )}
                  >
                    <div className="space-y-1">
                      {visible.map((ev) => {
                        const toneStyle = CALENDAR_EVENT_TONES[ev.tone ?? 'neutral'];
                        const isMultiStart = ev.endDate && ev.endDate > ev.date && key === ev.date;
                        const isMultiEnd = ev.endDate && ev.endDate > ev.date && key === ev.endDate;
                        const isMultiMid = ev.endDate && key > ev.date && key < ev.endDate;

                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectEvent(ev);
                            }}
                            className={cn(
                              'flex w-full items-center gap-1.5 border px-1.5 py-1 text-left text-[11px] leading-tight transition-[transform,filter] duration-150 hover:brightness-95 active:scale-[0.98]',
                              toneStyle.chip,
                              toneStyle.border,
                              isMultiStart
                                ? 'rounded-l-md rounded-r-none border-r-0'
                                : isMultiEnd
                                  ? 'rounded-r-md rounded-l-none border-l-0'
                                  : isMultiMid
                                    ? 'rounded-none border-x-0'
                                    : 'rounded-md',
                            )}
                          >
                            {ev.assignees && ev.assignees.length > 0 ? (
                              <span className="inline-flex shrink-0 -space-x-1">
                                {ev.assignees.slice(0, 2).map((a, aIdx) => (
                                  <span
                                    key={aIdx}
                                    className={cn(
                                      'inline-flex size-4 items-center justify-center rounded-full text-[8px] font-bold ring-1 ring-panel',
                                      ASSIGNEE_TONE_CLS[a.tone ?? 'sky'],
                                    )}
                                  >
                                    {a.initials}
                                  </span>
                                ))}
                              </span>
                            ) : (
                              <span className={cn('size-1.5 shrink-0 rounded-full', toneStyle.dot)} />
                            )}
                            <span className="min-w-0 flex-1 truncate font-medium">
                              {isMultiEnd || isMultiMid ? '\u00A0' : ev.title}
                            </span>
                            {ev.durationLabel && !isMultiEnd && !isMultiMid ? (
                              <span className="shrink-0 rounded bg-panel/75 px-1 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-fg">
                                {ev.durationLabel}
                              </span>
                            ) : ev.startTime && !isMultiEnd && !isMultiMid ? (
                              <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-70">
                                {formatClock12h(ev.startTime)}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                      {overflow > 0 && (
                        <div className="px-1 text-[10px] font-medium text-muted">
                          {localeCtx?.t('ui.calendar.moreEvents', { count: overflow })}
                        </div>
                      )}
                    </div>

                    <div className="mt-1 flex justify-end">
                      <span
                        className={cn(
                          'inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums',
                          isToday
                            ? 'bg-primary font-semibold text-primary-fg shadow-sm'
                            : isCurrentMonth
                              ? 'font-medium text-fg-2'
                              : 'text-faint',
                        )}
                      >
                        {day.getDate()}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: WEEK TIMELINE */}
      {view === 'week' && (
        <div
          key={`week-${toDateKey(weekDays[0]!)}`}
          className="overflow-x-auto rounded-2xl border border-border bg-panel shadow-sm animate-enter-up"
        >
          <div className="min-w-[680px]">
            <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-border bg-panel-2/40">
              <div className="p-2" />
              {weekDays.map((day, idx) => {
                const isToday = isSameCalendarDay(day, today);
                return (
                  <div key={idx} className="flex flex-col items-center gap-0.5 border-l border-border py-2">
                    <span className="text-2xs font-medium text-muted">{weekdayLabels[idx]}</span>
                    <span
                      className={cn(
                        'inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                        isToday ? 'bg-primary text-primary-fg' : 'text-fg',
                      )}
                    >
                      {day.getDate()}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-border">
              {WEEK_HOURS.map((hour) => (
                <div key={hour} className="grid min-h-12 grid-cols-[64px_repeat(7,1fr)]">
                  <div className="px-2.5 py-2 text-right font-mono text-2xs tabular-nums text-muted">
                    {`${String(hour).padStart(2, '0')}:00`}
                  </div>
                  {weekDays.map((day, dIdx) => {
                    const key = toDateKey(day);
                    const slotEvents = filteredEvents.filter(
                      (ev) => eventOccursOnDay(ev, key) && parseHourIndex(ev.startTime) === hour,
                    );
                    return (
                      <div
                        key={dIdx}
                        onClick={() => openCreateForDate(key)}
                        className="space-y-1 border-l border-border p-1 transition-colors hover:bg-panel-2/35"
                      >
                        {slotEvents.map((ev) => {
                          const toneStyle = CALENDAR_EVENT_TONES[ev.tone ?? 'neutral'];
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectEvent(ev);
                              }}
                              className={cn(
                                'block w-full truncate rounded-md border px-1.5 py-1 text-left text-[11px] font-medium transition-opacity hover:opacity-90',
                                toneStyle.chip,
                                toneStyle.border,
                              )}
                            >
                              {ev.title}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: DAY HOURLY TIMELINE */}
      {view === 'day' && (
        <div
          key={`day-${dayKeyAnchor}`}
          className="max-h-[440px] overflow-y-auto rounded-2xl border border-border bg-panel shadow-sm divide-y divide-border animate-enter-up"
        >
          {DAY_HOURS.map((hour) => {
            const slotEvents = dayViewEvents.filter((ev) => parseHourIndex(ev.startTime) === hour);
            return (
              <div key={hour} className="grid min-h-14 grid-cols-[72px_1fr]">
                <div className="border-r border-border px-3 py-2.5 font-mono text-xs tabular-nums text-muted">
                  {`${String(hour).padStart(2, '0')}:00`}
                </div>
                <div
                  onClick={() => openCreateForDate(dayKeyAnchor)}
                  className={cn(
                    'flex flex-col gap-1.5 p-2 transition-colors',
                    allowCreate && 'cursor-pointer hover:bg-panel-2/35',
                  )}
                >
                  {slotEvents.map((ev) => {
                    const toneStyle = CALENDAR_EVENT_TONES[ev.tone ?? 'neutral'];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectEvent(ev);
                        }}
                        className={cn(
                          'flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-[transform,filter] hover:brightness-97 active:scale-[0.99]',
                          toneStyle.chip,
                          toneStyle.border,
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-semibold">
                            <span className={cn('size-2 shrink-0 rounded-full', toneStyle.dot)} />
                            <span className="truncate">{ev.title}</span>
                          </div>
                          {ev.description && (
                            <p className="mt-0.5 truncate text-2xs opacity-80">{ev.description}</p>
                          )}
                        </div>
                        {ev.startTime && (
                          <span className="shrink-0 font-mono text-2xs tabular-nums opacity-80">
                            {ev.endTime
                              ? `${formatClock12h(ev.startTime)} – ${formatClock12h(ev.endTime)}`
                              : formatClock12h(ev.startTime)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 4: LIST / AGENDA VIEW */}
      {view === 'list' && (
        <div
          key="list-view"
          className="space-y-5 rounded-2xl border border-border bg-panel p-4 shadow-sm animate-enter-up sm:p-5"
        >
          {groupedListEvents.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted">
              {localeCtx?.t('ui.calendar.noEvents')}
            </div>
          ) : (
            groupedListEvents.map((group) => (
              <div key={group.dateKey} className="space-y-2.5">
                <div className="text-xs font-medium text-muted">{group.label}</div>
                <div className="space-y-2.5">
                  {group.items.map((ev) => {
                    const toneStyle = CALENDAR_EVENT_TONES[ev.tone ?? 'neutral'];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => handleSelectEvent(ev)}
                        className="group/card block w-full rounded-xl border border-border bg-panel p-4 text-left transition-[border-color,box-shadow,transform] duration-[var(--duration-fast)] hover:-translate-y-[1px] hover:border-border-strong hover:shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className={cn('size-2.5 shrink-0 rounded-full', toneStyle.dot)} />
                            <span className="truncate text-sm font-semibold text-fg group-hover/card:text-primary">
                              {ev.title}
                            </span>
                          </div>
                          {ev.category && (
                            <Badge variant="secondary" size="sm" className="shrink-0 rounded-full border-transparent">
                              {ev.category}
                            </Badge>
                          )}
                        </div>

                        {ev.description && (
                          <p className="mt-1.5 pl-5 text-xs leading-relaxed text-muted">{ev.description}</p>
                        )}

                        <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-5">
                          <span className="inline-flex items-center gap-1 font-mono text-2xs tabular-nums text-muted">
                            <Clock className="size-3.5" />
                            <span>
                              {ev.startTime
                                ? ev.endTime
                                  ? `${formatClock12h(ev.startTime)} - ${formatClock12h(ev.endTime)}`
                                  : formatClock12h(ev.startTime)
                                : localeCtx?.t('ui.calendar.allDay')}
                            </span>
                          </span>
                          {(ev.tags ?? []).map((tag) => (
                            <Badge key={tag} variant="outline" size="xs" className="rounded-full font-normal text-fg-2">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Event Detail Inspector Dialog */}
      <Dialog open={Boolean(inspectedEvent)} onOpenChange={(open) => !open && setInspectedEvent(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2.5 pr-6">
              {inspectedEvent && (
                <span
                  className={cn(
                    'size-3 shrink-0 rounded-full',
                    CALENDAR_EVENT_TONES[inspectedEvent.tone ?? 'neutral'].dot,
                  )}
                />
              )}
              <DialogTitle className="truncate">{inspectedEvent?.title}</DialogTitle>
            </div>
            <DialogDescription className="mt-1 flex flex-wrap items-center gap-2 font-mono text-2xs tabular-nums">
              <span>{inspectedEvent?.date}</span>
              {inspectedEvent?.startTime && (
                <span>
                  {inspectedEvent.endTime
                    ? `${formatClock12h(inspectedEvent.startTime)} – ${formatClock12h(inspectedEvent.endTime)}`
                    : formatClock12h(inspectedEvent.startTime)}
                </span>
              )}
              {inspectedEvent?.category && (
                <Badge variant="secondary" size="xs">
                  {inspectedEvent.category}
                </Badge>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {inspectedEvent?.description && (
              <p className="text-sm leading-relaxed text-fg-2">{inspectedEvent.description}</p>
            )}
            {inspectedEvent?.tags && inspectedEvent.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {inspectedEvent.tags.map((tag) => (
                  <Badge key={tag} variant="outline" size="sm">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            {allowDelete && inspectedEvent && (
              <Button
                variant="destructive-soft"
                size="sm"
                onClick={() => handleDeleteEvent(inspectedEvent.id)}
                className="mr-auto"
              >
                <Trash2 />
                <span>{localeCtx?.t('ui.calendar.deleteEvent')}</span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setInspectedEvent(null)}>
              {localeCtx?.t('ui.action.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Event Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{localeCtx?.t('ui.calendar.createTitle')}</DialogTitle>
            <DialogDescription>{localeCtx?.t('ui.calendar.createDescription')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEvent}>
            <DialogBody className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="evt-title">{localeCtx?.t('ui.calendar.titleLabel')}</Label>
                <Input
                  id="evt-title"
                  required
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder={localeCtx?.t('ui.calendar.titlePlaceholder')}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="evt-date">{localeCtx?.t('ui.calendar.dateLabel')}</Label>
                  <Input
                    id="evt-date"
                    type="date"
                    value={draftDate}
                    onChange={(e) => setDraftDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="evt-start">{localeCtx?.t('ui.calendar.startTimeLabel')}</Label>
                  <Input
                    id="evt-start"
                    type="time"
                    value={draftStart}
                    onChange={(e) => setDraftStart(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="evt-end">{localeCtx?.t('ui.calendar.endTimeLabel')}</Label>
                  <Input
                    id="evt-end"
                    type="time"
                    value={draftEnd}
                    onChange={(e) => setDraftEnd(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="evt-cat">{localeCtx?.t('ui.calendar.categoryLabel')}</Label>
                  <Input
                    id="evt-cat"
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="evt-tags">{localeCtx?.t('ui.calendar.tagsLabel')}</Label>
                  <Input
                    id="evt-tags"
                    value={draftTags}
                    onChange={(e) => setDraftTags(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>{localeCtx?.t('ui.calendar.colorLabel')}</Label>
                <div className="flex flex-wrap gap-2">
                  {CALENDAR_TONE_LIST.map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => setDraftTone(tone)}
                      aria-pressed={draftTone === tone}
                      aria-label={tone}
                      className={cn(
                        'flex size-7 items-center justify-center rounded-full border transition-transform hover:scale-110',
                        CALENDAR_EVENT_TONES[tone].swatch,
                        draftTone === tone ? 'border-fg ring-2 ring-fg/25' : 'border-transparent',
                      )}
                    >
                      {draftTone === tone && <Check className="size-3.5 text-inverse" strokeWidth={2.5} />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="evt-desc">{localeCtx?.t('ui.calendar.descriptionLabel')}</Label>
                <Textarea
                  id="evt-desc"
                  rows={2}
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  placeholder={localeCtx?.t('ui.calendar.descriptionPlaceholder')}
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                {localeCtx?.t('ui.action.cancel')}
              </Button>
              <Button type="submit" size="sm">
                {localeCtx?.t('ui.calendar.saveEvent')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
