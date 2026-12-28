import type React from 'react';
import { useContext, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CornerDownLeft, Search, Sparkles } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { COMMAND_TONE_STYLES, type SpotlightCommandItem } from './types';
import { Dialog, DialogContent, DialogTitle } from '../dialog';
import { Kbd } from '../kbd';

const KEY_TAB = 'Tab';
const KEY_ESC = 'Esc';
const KEY_K = 'K';

export interface CommandSpotlightProps {
  items: readonly SpotlightCommandItem[];
  /** Kiểu hiển thị: `'split'` (2 cột có khung Preview động bên phải) hoặc `'categorized'` (lọc Category + Favorites + Ask AI). */
  layout?: 'split' | 'categorized';
  /** Render trực tiếp trên trang (`inline={true}`) hoặc bọc trong Dialog nổi (`inline={false}`). */
  inline?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  placeholder?: string;
  /** Bật nút `Ask AI [Tab]` cho chế độ `categorized`. */
  onAskAi?: (query: string) => void;
  onExecute?: (item: SpotlightCommandItem) => void;
  className?: string;
}

function CommandSpotlightBody({
  items,
  layout = 'split',
  placeholder,
  onAskAi,
  onExecute,
  onClose,
  className,
}: Omit<CommandSpotlightProps, 'inline' | 'open' | 'onOpenChange'> & { onClose?: () => void }) {
  const localeCtx = useContext(LocaleContext);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('__all__');
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [askAiMode, setAskAiMode] = useState(false);

  const categories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category).filter((c): c is string => Boolean(c)))),
    [items],
  );

  const filtered = useMemo(() => {
    const raw = query.trim().toLowerCase();
    const isSlashFilter = raw.startsWith('/');
    const q = isSlashFilter ? raw.slice(1).trim() : raw;

    return items.filter((item) => {
      if (layout === 'categorized' && selectedCategory !== '__all__' && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const hay = `${item.title} ${item.subtitle ?? ''} ${item.description ?? ''} ${item.category ?? ''} ${item.group} ${(item.keywords ?? []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, query, layout, selectedCategory]);

  // Thứ tự hiển thị phẳng để mũi tên ↑ / ↓ đi đúng theo màn hình
  const orderedFlat = useMemo(() => {
    if (layout === 'categorized') {
      const favs = filtered.filter((i) => i.favorite);
      const rest = filtered.filter((i) => !i.favorite);
      return [...favs, ...rest];
    }
    return filtered;
  }, [filtered, layout]);

  const activeItem =
    orderedFlat.find((i) => i.id === activeId) ?? orderedFlat[0] ?? null;

  const activeTone = COMMAND_TONE_STYLES[activeItem?.tone ?? 'orange'];

  const splitGroups = useMemo(() => {
    const map = new Map<string, SpotlightCommandItem[]>();
    for (const item of orderedFlat) {
      const arr = map.get(item.group) ?? [];
      arr.push(item);
      map.set(item.group, arr);
    }
    return Array.from(map.entries());
  }, [orderedFlat]);

  const favorites = useMemo(() => orderedFlat.filter((i) => i.favorite), [orderedFlat]);
  const nonFavorites = useMemo(() => orderedFlat.filter((i) => !i.favorite), [orderedFlat]);

  const runItem = (item: SpotlightCommandItem) => {
    item.onSelect?.();
    onExecute?.(item);
    onClose?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (askAiMode) {
        e.preventDefault();
        setAskAiMode(false);
        return;
      }
      onClose?.();
      return;
    }
    if (e.key === 'Tab' && layout === 'categorized' && onAskAi) {
      e.preventDefault();
      setAskAiMode((v) => !v);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (orderedFlat.length === 0) return;
      const idx = orderedFlat.findIndex((i) => i.id === activeItem?.id);
      const next = orderedFlat[(idx + 1) % orderedFlat.length];
      if (next) setActiveId(next.id);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (orderedFlat.length === 0) return;
      const idx = orderedFlat.findIndex((i) => i.id === activeItem?.id);
      const prev = orderedFlat[(idx - 1 + orderedFlat.length) % orderedFlat.length];
      if (prev) setActiveId(prev.id);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (askAiMode && onAskAi && query.trim()) {
        onAskAi(query.trim());
        setAskAiMode(false);
        onClose?.();
        return;
      }
      if (activeItem) runItem(activeItem);
    }
  };

  const searchPlaceholder =
    placeholder ??
    (layout === 'categorized'
      ? localeCtx?.t('ui.command.searchOrFilter')
      : localeCtx?.t('ui.command.typeCommand'));

  return (
    <div
      data-slot="command-spotlight"
      data-layout={layout}
      className={cn(
        'relative flex w-full flex-col overflow-hidden rounded-2xl border border-border bg-panel text-fg shadow-lg',
        className,
      )}
    >
      {/* Top Search Header */}
      <div
        className={cn(
          'relative flex items-center gap-3 border-b border-border px-4 py-3 transition-colors duration-300',
          layout === 'split' && cn('bg-gradient-to-r', activeTone.headerTint),
        )}
      >
        {askAiMode ? (
          <Sparkles className="size-4.5 shrink-0 text-primary animate-icon-pop" />
        ) : (
          <Search className="size-4.5 shrink-0 text-muted" />
        )}
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="h-7 min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-faint"
        />

        {layout === 'categorized' && onAskAi ? (
          <button
            type="button"
            onClick={() => setAskAiMode((v) => !v)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
              askAiMode
                ? 'border-primary bg-primary text-primary-fg'
                : 'border-border bg-panel-2/70 text-muted hover:text-fg',
            )}
          >
            <span>{localeCtx?.t('ui.command.askAi')}</span>
            <Kbd className="bg-panel text-[10px]">{KEY_TAB}</Kbd>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-border bg-panel/80 px-2 py-1 font-mono text-2xs text-muted transition-colors hover:bg-panel-2 hover:text-fg"
          >
            {KEY_ESC}
          </button>
        )}
      </div>

      {/* Category Pills Row (layout="categorized") */}
      {layout === 'categorized' && categories.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border/70 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('__all__')}
            className={cn(
              'shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors',
              selectedCategory === '__all__'
                ? 'bg-primary text-primary-fg shadow-xs'
                : 'bg-panel-2 text-muted hover:bg-panel-3 hover:text-fg',
            )}
          >
            {localeCtx?.t('ui.command.all')}
          </button>
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-fg shadow-xs'
                    : 'bg-panel-2 text-muted hover:bg-panel-3 hover:text-fg',
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}

      {/* Body: Split 2-Pane vs Categorized List */}
      {layout === 'split' ? (
        <div className="grid min-h-[340px] grid-cols-1 divide-y divide-border md:grid-cols-12 md:divide-x md:divide-y-0">
          {/* Left Command List */}
          <div className="max-h-[360px] overflow-y-auto p-2 md:col-span-6">
            {orderedFlat.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted">
                {localeCtx?.t('ui.command.empty')}
              </div>
            ) : (
              <div className="space-y-3">
                {splitGroups.map(([groupName, groupItems]) => (
                  <div key={groupName} className="space-y-1">
                    <div className="px-2.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {groupName}
                    </div>
                    {groupItems.map((item) => {
                      const isActive = activeItem?.id === item.id;
                      const toneStyle = COMMAND_TONE_STYLES[item.tone ?? 'neutral'];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveId(item.id)}
                          onFocus={() => setActiveId(item.id)}
                          onClick={() => runItem(item)}
                          className={cn(
                            'relative flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition-[background-color,border-color] duration-150',
                            isActive
                              ? 'border-border-strong bg-panel-2/80 shadow-xs'
                              : 'border-transparent hover:bg-panel-2/45',
                          )}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className={cn(
                                'absolute top-2 bottom-2 left-0 w-1 rounded-r-full',
                                toneStyle.stripe,
                              )}
                            />
                          )}
                          <span
                            className={cn(
                              'flex size-9 shrink-0 items-center justify-center rounded-xl border transition-colors [&_svg]:size-4',
                              isActive
                                ? toneStyle.iconActive
                                : 'border-border bg-panel text-fg-2',
                            )}
                          >
                            {item.icon}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium leading-snug text-fg">
                              {item.title}
                            </div>
                            {item.subtitle && (
                              <div className="truncate text-xs leading-snug text-muted">
                                {item.subtitle}
                              </div>
                            )}
                          </div>
                          {item.shortcut && (
                            <span className="shrink-0 rounded-full border border-border bg-panel px-2 py-0.5 font-mono text-[10px] font-medium text-muted">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Live Dynamic Preview Pane */}
          <div className="hidden flex-col justify-between p-5 md:col-span-6 md:flex">
            {activeItem ? (
              <div key={activeItem.id} className="space-y-4 animate-enter-up">
                <div
                  className={cn(
                    'flex h-32 w-full items-center justify-center rounded-2xl bg-gradient-to-br shadow-sm [&_svg]:size-10',
                    activeTone.hero,
                  )}
                >
                  <span className="inline-flex animate-icon-pop">{activeItem.icon}</span>
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-base font-semibold tracking-tight text-fg">
                    {activeItem.title}
                  </h4>
                  {(activeItem.description ?? activeItem.subtitle) && (
                    <p className="text-sm leading-relaxed text-muted">
                      {activeItem.description ?? activeItem.subtitle}
                    </p>
                  )}
                </div>

                {activeItem.meta && activeItem.meta.length > 0 && (
                  <div className="space-y-2 border-t border-border pt-3">
                    {activeItem.meta.map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-muted">{row.label}</span>
                        <span className="font-semibold tabular-nums text-fg">{row.value}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="my-auto text-center text-xs text-muted">
                {localeCtx?.t('ui.command.empty')}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Categorized Favorites + All Commands List (Screenshot 5) */
        <div className="max-h-[380px] overflow-y-auto p-3">
          {orderedFlat.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted">
              {localeCtx?.t('ui.command.empty')}
            </div>
          ) : (
            <div className="space-y-4">
              {favorites.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-2 px-2 pb-1 text-xs">
                    <span className="font-semibold text-fg">{localeCtx?.t('ui.command.favorites')}</span>
                    <span className="font-mono text-2xs text-muted">
                      {localeCtx?.t('ui.command.itemsCount', { count: favorites.length })}
                    </span>
                  </div>
                  {favorites.map((item) => {
                    const isActive = activeItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveId(item.id)}
                        onFocus={() => setActiveId(item.id)}
                        onClick={() => runItem(item)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors',
                          isActive ? 'bg-panel-2' : 'hover:bg-panel-2/60',
                        )}
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-panel text-fg-2 [&_svg]:size-4">
                          {item.icon}
                        </span>
                        <div className="flex min-w-0 flex-1 items-baseline gap-2">
                          <span className="truncate text-sm font-medium text-fg">{item.title}</span>
                          {item.category && <span className="truncate text-xs text-muted">{item.category}</span>}
                        </div>
                        {item.shortcut && (
                          <Kbd className="shrink-0 rounded-full px-2.5">{item.shortcut}</Kbd>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {nonFavorites.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-2 px-2 pb-1 text-xs">
                    <span className="font-semibold text-fg">{localeCtx?.t('ui.command.allCommands')}</span>
                    <span className="font-mono text-2xs text-muted">
                      {localeCtx?.t('ui.command.itemsCount', { count: nonFavorites.length })}
                    </span>
                  </div>
                  {nonFavorites.map((item) => {
                    const isActive = activeItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveId(item.id)}
                        onFocus={() => setActiveId(item.id)}
                        onClick={() => runItem(item)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors',
                          isActive ? 'bg-panel-2' : 'hover:bg-panel-2/60',
                        )}
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-panel text-fg-2 [&_svg]:size-4">
                          {item.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium leading-snug text-fg">{item.title}</div>
                          {item.subtitle && (
                            <div className="truncate text-xs leading-snug text-muted">{item.subtitle}</div>
                          )}
                        </div>
                        {item.category && (
                          <span className="hidden shrink-0 text-xs text-muted sm:inline">{item.category}</span>
                        )}
                        {item.shortcut && (
                          <Kbd className="shrink-0 rounded-full px-2.5">{item.shortcut}</Kbd>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Footer Keyboard Hints */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-panel-2/40 px-4 py-2 text-2xs text-muted">
        {layout === 'split' ? (
          <>
            <span className="font-mono tabular-nums">
              {localeCtx?.t('ui.command.results', { count: orderedFlat.length })}
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Kbd className="px-1"><ArrowUp className="size-3" /></Kbd>
                <Kbd className="px-1"><ArrowDown className="size-3" /></Kbd>
                <span>{localeCtx?.t('ui.command.move')}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd className="px-1"><CornerDownLeft className="size-3" /></Kbd>
                <span>{localeCtx?.t('ui.command.openAction')}</span>
              </span>
            </div>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1 font-mono">
              <Kbd>⌘</Kbd>
              <span>+</span>
              <Kbd>{KEY_K}</Kbd>
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span>{localeCtx?.t('ui.command.navigate')}</span>
                <Kbd className="px-1"><ArrowUp className="size-3" /></Kbd>
                <Kbd className="px-1"><ArrowDown className="size-3" /></Kbd>
              </span>
              <span className="inline-flex items-center gap-1">
                <span>{localeCtx?.t('ui.command.execute')}</span>
                <Kbd className="px-1"><CornerDownLeft className="size-3" /></Kbd>
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Bảng lệnh Spotlight nâng cao hỗ trợ 2 bố cục (`split` có khung preview động, `categorized` có lọc danh mục + Favorites + Ask AI),
 * dùng được cả dạng Modal Dialog lẫn nhúng trực tiếp (`inline`).
 */
export function CommandSpotlight({
  inline = false,
  open,
  onOpenChange,
  ...rest
}: CommandSpotlightProps) {
  const localeCtx = useContext(LocaleContext);

  if (inline) {
    return <CommandSpotlightBody {...rest} />;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          'top-[12%] translate-y-0 overflow-hidden border-0 bg-transparent p-0 shadow-none',
          rest.layout === 'categorized' ? 'max-w-2xl' : 'max-w-3xl',
        )}
        aria-describedby={undefined}
      >
        <DialogTitle className="sr-only">{localeCtx?.t('ui.command.open')}</DialogTitle>
        <CommandSpotlightBody {...rest} onClose={() => onOpenChange?.(false)} />
      </DialogContent>
    </Dialog>
  );
}
