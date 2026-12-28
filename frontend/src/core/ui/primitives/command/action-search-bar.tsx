import type React from 'react';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { COMMAND_TONE_STYLES, type ActionCommandItem } from './types';

export interface ActionSearchBarProps {
  items: readonly ActionCommandItem[];
  label?: React.ReactNode;
  placeholder?: string;
  onSelect?: (item: ActionCommandItem) => void;
  className?: string;
}

/**
 * Ô tìm lệnh inline kèm dropdown gợi ý mượt (`Search Commands` / `What's up?`),
 * có icon phân màu, nhãn nguồn phụ, phím tắt và thanh hướng dẫn phím ở đáy.
 */
export function ActionSearchBar({
  items,
  label,
  placeholder,
  onSelect,
  className,
}: ActionSearchBarProps) {
  const localeCtx = useContext(LocaleContext);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const hay = `${item.title} ${item.source ?? ''} ${item.kind ?? ''} ${(item.keywords ?? []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const execute = (item: ActionCommandItem) => {
    item.onSelect?.();
    onSelect?.(item);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown' && filtered.length > 0) {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % filtered.length);
    } else if (e.key === 'ArrowUp' && filtered.length > 0) {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter' && open && filtered[activeIdx]) {
      e.preventDefault();
      execute(filtered[activeIdx]!);
    }
  };

  return (
    <div ref={rootRef} data-slot="action-search-bar" className={cn('relative w-full max-w-lg', className)}>
      {label && <div className="mb-1.5 text-xs font-semibold text-muted">{label}</div>}

      <div
        className={cn(
          'flex h-11 items-center gap-2 rounded-xl border bg-panel px-3.5 shadow-xs transition-[border-color,box-shadow] duration-[var(--duration-fast)]',
          open
            ? 'border-fg/45 ring-2 ring-focus/20'
            : 'border-border-strong hover:border-fg/35',
        )}
      >
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder ?? localeCtx?.t('ui.command.typeCommand')}
          aria-expanded={open}
          aria-haspopup="listbox"
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-faint"
        />
        <Search className="size-4 shrink-0 text-muted" />
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-border bg-panel shadow-lg animate-zoom-in"
        >
          <div className="max-h-72 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted">
                {localeCtx?.t('ui.command.empty')}
              </div>
            ) : (
              filtered.map((item, idx) => {
                const isActive = idx === activeIdx;
                const toneStyle = COMMAND_TONE_STYLES[item.tone ?? 'neutral'];
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => execute(item)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                      isActive ? 'bg-panel-2' : 'hover:bg-panel-2/50',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {item.icon && (
                        <span className={cn('inline-flex shrink-0 [&_svg]:size-4', toneStyle.iconColor)}>
                          {item.icon}
                        </span>
                      )}
                      <span className="truncate text-sm font-medium text-fg">{item.title}</span>
                      {item.source && (
                        <span className="truncate text-xs text-muted">{item.source}</span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2.5 text-xs text-muted">
                      {item.shortcut && <span className="font-mono text-2xs">{item.shortcut}</span>}
                      {item.kind && <span>{item.kind}</span>}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border bg-panel-2/40 px-3.5 py-2 text-2xs text-muted">
            <span>{localeCtx?.t('ui.command.pressToOpen')}</span>
            <span>{localeCtx?.t('ui.command.escToCancel')}</span>
          </div>
        </div>
      )}
    </div>
  );
}
