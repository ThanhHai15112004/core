import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '../dropdown-menu';
import { Spinner } from '../spinner';

export interface ActionButtonGroupItem {
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  /** Hỗ trợ async Promise: tự hiện `<Spinner />` rồi tích xanh ngắn khi xong. */
  onClick?: () => unknown | Promise<unknown>;
}

export interface ActionButtonGroupMenuItem {
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  shortcut?: string;
  variant?: 'default' | 'destructive';
  separatorBefore?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}

export interface ActionButtonGroupProps {
  items: readonly ActionButtonGroupItem[];
  /** Danh sách hành động phụ hiện sau vạch ngăn và nút mũi tên `⌄`. */
  moreActions?: readonly ActionButtonGroupMenuItem[];
  /** ID mặc định được highlight nhẹ khi nghỉ (tuỳ chọn). */
  defaultHighlightId?: string;
  size?: 'sm' | 'default';
  className?: string;
}

/**
 * Thanh nút hành động nổi dạng viên thuốc (Floating Pill Action Bar):
 * - Nền highlight `bg-panel-2` trượt mượt theo con trỏ/focus qua từng nút.
 * - Mỗi nút hỗ trợ vòng đời async (`<Spinner />` → dấu tích `ok` → tự khôi phục).
 * - Tích hợp vạch ngăn mảnh + nút mở rộng `<DropdownMenu>` với mũi tên xoay 180°.
 */
export function ActionButtonGroup({
  items,
  moreActions,
  defaultHighlightId,
  size = 'default',
  className,
}: ActionButtonGroupProps) {
  const localeCtx = useContext(LocaleContext);
  const barRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const doneTimersRef = useRef<Record<string, number>>({});

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [itemStatus, setItemStatus] = useState<Record<string, 'pending' | 'done'>>({});
  const [pill, setPill] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });

  const activeFallbackId =
    items.find((it) => it.active)?.id ?? defaultHighlightId ?? null;
  const targetId = menuOpen ? '__more__' : hoveredId ?? activeFallbackId;

  const measureTarget = useCallback((id: string | null) => {
    const bar = barRef.current;
    const node = id ? itemRefs.current[id] : null;
    if (!bar || !node) {
      setPill((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const barRect = bar.getBoundingClientRect();
    const nodeRect = node.getBoundingClientRect();
    if (nodeRect.width === 0) return;
    setPill({
      left: nodeRect.left - barRect.left,
      width: nodeRect.width,
      visible: true,
    });
  }, []);

  useLayoutEffect(() => {
    measureTarget(targetId);
  }, [targetId, items, measureTarget]);

  useEffect(() => {
    const timers = doneTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const handleActionClick = async (item: ActionButtonGroupItem) => {
    if (item.disabled || itemStatus[item.id] === 'pending' || !item.onClick) return;
    const result = item.onClick();
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      setItemStatus((prev) => ({ ...prev, [item.id]: 'pending' }));
      try {
        await result;
        setItemStatus((prev) => ({ ...prev, [item.id]: 'done' }));
        if (doneTimersRef.current[item.id]) {
          window.clearTimeout(doneTimersRef.current[item.id]);
        }
        doneTimersRef.current[item.id] = window.setTimeout(() => {
          setItemStatus((prev) => {
            const next = { ...prev };
            delete next[item.id];
            return next;
          });
        }, 1200);
      } catch {
        setItemStatus((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      }
    }
  };

  const isSm = size === 'sm';

  return (
    <div
      ref={barRef}
      role="group"
      data-slot="action-button-group"
      onMouseLeave={() => setHoveredId(null)}
      className={cn(
        'relative inline-flex max-w-full items-center gap-0.5 rounded-full border border-border bg-panel p-1.5 shadow-sm',
        isSm && 'p-1',
        className,
      )}
    >
      {/* Fluid sliding highlight pill */}
      <span
        aria-hidden="true"
        style={{
          width: `${pill.width}px`,
          transform: `translate3d(${pill.left}px, 0, 0)`,
          opacity: pill.visible ? 1 : 0,
        }}
        className={cn(
          'pointer-events-none absolute top-1.5 bottom-1.5 left-0 rounded-full bg-panel-2 transition-[transform,width,opacity] duration-250 ease-[var(--ease-spring-smooth)] motion-reduce:transition-none',
          isSm && 'top-1 bottom-1',
        )}
      />

      {items.map((item) => {
        const status = itemStatus[item.id];
        const isPending = status === 'pending';
        const isDone = status === 'done';

        return (
          <button
            key={item.id}
            ref={(el) => {
              itemRefs.current[item.id] = el;
            }}
            type="button"
            disabled={item.disabled || isPending}
            aria-busy={isPending || undefined}
            aria-pressed={item.active}
            onMouseEnter={() => setHoveredId(item.id)}
            onFocus={() => setHoveredId(item.id)}
            onBlur={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
            onClick={() => void handleActionClick(item)}
            className={cn(
              'relative z-10 inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium text-fg outline-none transition-[color,scale] duration-[var(--duration-fast)] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-focus disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0',
              isSm ? 'h-8 px-3 text-xs [&_svg]:size-3.5' : 'h-9 px-4 text-sm',
            )}
          >
            {isPending ? (
              <Spinner size="sm" className="text-muted" />
            ) : isDone ? (
              <Check className="text-ok-fg animate-icon-pop" strokeWidth={2.4} />
            ) : (
              item.icon && <span className="inline-flex text-fg-2">{item.icon}</span>
            )}
            <span>{item.label}</span>
          </button>
        );
      })}

      {moreActions && moreActions.length > 0 && (
        <>
          <span aria-hidden="true" className="relative z-10 mx-1 h-4 w-px shrink-0 bg-border-strong/75" />

          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button
                ref={(el) => {
                  itemRefs.current.__more__ = el;
                }}
                type="button"
                aria-label={localeCtx?.t('ui.buttonGroup.moreActions')}
                onMouseEnter={() => setHoveredId('__more__')}
                onFocus={() => setHoveredId('__more__')}
                onBlur={() => setHoveredId((prev) => (prev === '__more__' ? null : prev))}
                className={cn(
                  'relative z-10 inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-2 outline-none transition-[color,scale] duration-[var(--duration-fast)] hover:text-fg active:scale-[0.95] focus-visible:ring-2 focus-visible:ring-focus',
                  isSm ? 'size-8' : 'size-9',
                )}
              >
                <ChevronDown
                  className={cn(
                    'size-4 transition-[rotate,transform] duration-200 ease-[var(--ease-spring-smooth)]',
                    menuOpen && 'rotate-180',
                  )}
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              {moreActions.map((act) => (
                <React.Fragment key={act.id}>
                  {act.separatorBefore && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    variant={act.variant}
                    disabled={act.disabled}
                    onSelect={() => act.onSelect?.()}
                    className="gap-2"
                  >
                    {act.icon}
                    <span className="flex-1">{act.label}</span>
                    {act.shortcut && <DropdownMenuShortcut>{act.shortcut}</DropdownMenuShortcut>}
                  </DropdownMenuItem>
                </React.Fragment>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </div>
  );
}
