import React, { useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, Search, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { TONE_CLASS, type Tone } from '../../theme/tone';
import { Hint } from '../primitives/tooltip';
import { StatusDot } from '../blocks/StatusDot';
import { useShell } from './shell-context';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Từ khóa hỗ trợ lọc nhanh trong menu. */
  keywords?: readonly string[];
  /** Chấm trạng thái (chỉ hiện khi warn / crit). */
  tone?: Tone;
  /** Số đếm nhỏ bên phải (vd. số package lỗi). */
  count?: number;
  countLabel?: string;
  /** Badge chữ ngắn trực quan (vd. "3 slow", "84%"). Ưu tiên hiển thị thay cho `count`. */
  badgeText?: string;
  badgeTone?: Tone;
}

export interface NavGroup {
  id: string;
  label?: string;
  /** Cho phép thu gọn nhóm trên sidebar mở rộng. */
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  items: NavItem[];
}

interface SidebarProps {
  brand: { icon: LucideIcon; title: string; subtitle?: string };
  groups: NavGroup[];
  activeId: string;
  onSelect: (id: string) => void;
  rail: boolean;
  onNavigate?: () => void;
  /** Bật ô lọc nhanh menu ngay đầu sidebar. */
  searchable?: boolean;
  searchPlaceholder?: string;
  footer?: (rail: boolean) => React.ReactNode;
}

const ALERT_TONES: Tone[] = ['warn', 'crit'];

export function Sidebar({
  brand,
  groups,
  activeId,
  onSelect,
  rail,
  onNavigate,
  searchable,
  searchPlaceholder,
  footer,
}: SidebarProps) {
  const { t } = useLocale();
  const { collapsed, toggleCollapsed } = useShell();
  const [query, setQuery] = useState('');
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of groups) {
      if (g.defaultCollapsed) initial[g.id] = true;
    }
    return initial;
  });
  const BrandIcon = brand.icon;

  const toggleGroup = (id: string) => {
    setClosedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const normalizedQuery = query.trim().toLowerCase();

  const visibleGroups = useMemo(() => {
    if (!normalizedQuery || rail) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => {
          if (item.label.toLowerCase().includes(normalizedQuery)) return true;
          if (item.id.toLowerCase().includes(normalizedQuery)) return true;
          return item.keywords?.some((kw) => kw.toLowerCase().includes(normalizedQuery)) ?? false;
        }),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, normalizedQuery, rail]);

  const renderItem = (item: NavItem) => {
    const active = item.id === activeId;
    const Icon = item.icon;
    const showTone = item.tone && ALERT_TONES.includes(item.tone);
    const hasTextBadge = Boolean(item.badgeText);
    const badgeClasses = TONE_CLASS[item.badgeTone ?? item.tone ?? 'unknown'];

    const button = (
      <button
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => {
          onSelect(item.id);
          onNavigate?.();
        }}
        className={cn(
          'group relative flex h-8 w-full items-center gap-2.5 rounded-md text-sm transition-colors',
          rail ? 'justify-center px-0' : 'px-2.5',
          active
            ? 'bg-primary-subtle font-medium text-fg'
            : 'text-fg-2 hover:bg-panel-2 hover:text-fg',
        )}
      >
        {active && (
          <span
            className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-primary"
            aria-hidden="true"
          />
        )}
        <span className="relative flex">
          <Icon
            className={cn(
              'size-4 shrink-0 transition-colors',
              active ? 'text-primary-hover' : 'text-muted group-hover:text-fg-2',
            )}
          />
          {rail && showTone && <StatusDot tone={item.tone!} size="xs" className="absolute -right-1 -top-1" />}
        </span>
        {!rail && <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>}
        {!rail && hasTextBadge && (
          <span
            className={cn(
              'shrink-0 rounded-sm border px-1.5 py-px font-mono text-2xs font-medium tabular-nums',
              badgeClasses.soft,
            )}
            title={item.countLabel}
          >
            {item.badgeText}
          </span>
        )}
        {!rail && !hasTextBadge && item.count !== undefined && item.count > 0 && (
          <span className="shrink-0 rounded-sm bg-crit-bg px-1.5 font-mono text-2xs text-crit-fg tabular-nums" title={item.countLabel}>
            {item.count}
          </span>
        )}
        {!rail && !hasTextBadge && showTone && <StatusDot tone={item.tone!} size="sm" aria-label={t(`ui.status.${item.tone}`)} />}
      </button>
    );
    return (
      <li key={item.id}>
        {rail ? (
          <Hint content={item.badgeText ? `${item.label} (${item.badgeText})` : item.label} side="right">
            {button}
          </Hint>
        ) : (
          button
        )}
      </li>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Brand header + nút thu gọn đặt gọn góc phải */}
      <div className={cn('flex h-14 shrink-0 items-center gap-2 border-b border-border', rail ? 'justify-center px-0' : 'px-3')}>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-fg">
          <BrandIcon className="size-4" />
        </span>
        {!rail && (
          <span className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="truncate text-sm font-semibold text-fg">{brand.title}</span>
            {brand.subtitle && <span className="truncate text-2xs text-muted">{brand.subtitle}</span>}
          </span>
        )}
        {!rail && (
          <Hint content={t('ui.sidebar.collapse')} side="right">
            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden size-7 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-panel-2 hover:text-fg md:inline-flex"
              aria-label={t('ui.sidebar.collapse')}
            >
              <PanelLeftClose className="size-4" />
            </button>
          </Hint>
        )}
      </div>

      {/* Ô lọc nhanh menu khi mở rộng */}
      {searchable && !rail && (
        <div className="shrink-0 px-2.5 pt-2.5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 size-3.5 text-faint" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder ?? t('ui.action.search')}
              aria-label={searchPlaceholder ?? t('ui.action.search')}
              className="h-8 w-full rounded-md border border-border bg-bg pl-8 pr-7 text-xs text-fg placeholder:text-faint transition-colors focus:border-focus focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-1.5 flex size-5 items-center justify-center rounded text-faint hover:text-fg"
                aria-label={t('ui.action.close')}
              >
                <X className="size-3" />
              </button>
            )}
          </div>
        </div>
      )}

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2.5" aria-label={brand.title}>
        {visibleGroups.map((group, i) => {
          const containsActive = group.items.some((item) => item.id === activeId);
          const isGroupClosed = Boolean(
            group.collapsible && !rail && !normalizedQuery && !containsActive && closedGroups[group.id],
          );
          const groupAlertTone = group.items.some((it) => it.tone === 'crit')
            ? 'crit'
            : group.items.some((it) => it.tone === 'warn')
              ? 'warn'
              : null;

          return (
            <div key={group.id} className={cn(i > 0 && 'mt-3')}>
              {group.label && !rail && (
                group.collapsible ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={!isGroupClosed}
                    className="mb-1 flex w-full items-center justify-between gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-panel-2/60 hover:text-fg"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {isGroupClosed ? (
                        <ChevronRight className="size-3.5 shrink-0 text-faint" />
                      ) : (
                        <ChevronDown className="size-3.5 shrink-0 text-faint" />
                      )}
                      <span className="truncate">{group.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {isGroupClosed && groupAlertTone && <StatusDot tone={groupAlertTone} size="xs" />}
                      {isGroupClosed && (
                        <span className="font-mono text-2xs tabular-nums text-faint">{group.items.length}</span>
                      )}
                    </span>
                  </button>
                ) : (
                  <div className="mb-1 px-2.5 text-xs font-medium text-muted">{group.label}</div>
                )
              )}
              {group.label && rail && i > 0 && <div className="mx-2 mb-2 h-px bg-border" aria-hidden="true" />}
              {!isGroupClosed && <ul className="flex flex-col gap-0.5">{group.items.map(renderItem)}</ul>}
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-border p-2">
        {footer?.(rail)}
        {rail && (
          <Hint content={t('ui.sidebar.expand')} side="right">
            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden h-8 w-full items-center justify-center rounded-md text-muted transition-colors hover:bg-panel-2 hover:text-fg md:flex"
              aria-label={collapsed ? t('ui.sidebar.expand') : t('ui.sidebar.collapse')}
            >
              <PanelLeftOpen className="size-4" />
            </button>
          </Hint>
        )}
      </div>
    </div>
  );
}
