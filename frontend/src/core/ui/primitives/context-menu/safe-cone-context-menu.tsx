import type React from 'react';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronRight } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { Spinner } from '../spinner';
import {
  buildSafeTriangle,
  computeMenuPosition,
  computeSubmenuPosition,
  isPointInTriangle,
  type Point,
  type Rect,
  type SafeTriangle,
} from './safe-cone';
import type {
  ContextMenuActionEntry,
  ContextMenuEntry,
  ContextMenuSubmenuEntry,
  ContextMenuToggleEntry,
  SafeConeContextMenuProps,
} from './types';

type InteractiveEntry = ContextMenuActionEntry | ContextMenuToggleEntry | ContextMenuSubmenuEntry;
type BusyPhase = 'loading' | 'done' | 'error';

interface HighlightPill {
  top: number;
  height: number;
  destructive: boolean;
}

function isInteractive(entry: ContextMenuEntry): entry is InteractiveEntry {
  return entry.type !== 'separator' && entry.type !== 'label';
}

function isEnabledInteractive(entry: ContextMenuEntry): entry is InteractiveEntry {
  return isInteractive(entry) && !entry.disabled;
}

interface MenuPanelProps {
  entries: readonly ContextMenuEntry[];
  position: Point;
  activeId: string | null;
  openSubmenuId?: string | null;
  busyState: { id: string; phase: BusyPhase } | null;
  panelRef: React.RefObject<HTMLDivElement | null>;
  menuClassName?: string;
  isSubmenu?: boolean;
  onItemPointerEnter: (entry: InteractiveEntry, el: HTMLButtonElement, event: React.PointerEvent<HTMLButtonElement>) => void;
  onItemPointerMove?: (entry: InteractiveEntry, el: HTMLButtonElement, event: React.PointerEvent<HTMLButtonElement>) => void;
  onPanelPointerLeave?: () => void;
  onPanelPointerEnter?: () => void;
  onItemActivate: (entry: InteractiveEntry) => void;
}

function MenuPanel({
  entries,
  position,
  activeId,
  openSubmenuId,
  busyState,
  panelRef,
  menuClassName,
  isSubmenu = false,
  onItemPointerEnter,
  onItemPointerMove,
  onPanelPointerLeave,
  onPanelPointerEnter,
  onItemActivate,
}: MenuPanelProps) {
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  const [pill, setPill] = useState<HighlightPill | null>(null);

  const highlightedId = activeId ?? openSubmenuId ?? null;

  useLayoutEffect(() => {
    const container = panelRef.current;
    if (!highlightedId || !container) {
      setPill(null);
      return;
    }
    const btn = itemRefs.current.get(highlightedId);
    if (!btn) {
      setPill(null);
      return;
    }
    const entry = entries.find((e) => isInteractive(e) && e.id === highlightedId);
    const destructive = Boolean(
      entry && isInteractive(entry) && entry.type !== 'submenu' && entry.type !== 'toggle' && entry.variant === 'destructive',
    );
    setPill({
      top: btn.offsetTop,
      height: btn.offsetHeight,
      destructive,
    });
  }, [highlightedId, entries, panelRef]);

  return (
    <div
      ref={panelRef}
      role="menu"
      data-slot={isSubmenu ? 'safe-cone-submenu' : 'safe-cone-menu'}
      onPointerEnter={onPanelPointerEnter}
      onPointerLeave={onPanelPointerLeave}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
      }}
      className={cn(
        'fixed z-50 min-w-56 select-none overflow-hidden rounded-2xl border border-border-strong/90 bg-panel/95 p-1.5 text-sm text-fg shadow-xl backdrop-blur-md animate-zoom-in',
        menuClassName,
      )}
    >
      <div className="relative">
        {/* Gliding GPU highlight pill */}
        <div
          aria-hidden="true"
          data-slot="context-menu-highlight-pill"
          style={{
            transform: `translate3d(0, ${pill?.top ?? 0}px, 0)`,
            height: `${pill?.height ?? 0}px`,
          }}
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 rounded-lg transition-[transform,height,opacity,background-color] duration-150 ease-out will-change-transform',
            pill ? 'opacity-100' : 'opacity-0',
            pill?.destructive ? 'bg-crit-bg/90' : 'bg-panel-2/95',
          )}
        />

        {entries.map((entry, idx) => {
          if (entry.type === 'separator') {
            return (
              <div
                key={entry.id ?? `sep-${idx}`}
                role="separator"
                className="mx-1.5 my-1.5 h-px bg-border/80"
              />
            );
          }

          if (entry.type === 'label') {
            return (
              <div
                key={entry.id ?? `lbl-${idx}`}
                className="px-3 py-1.5 text-2xs font-semibold uppercase tracking-wider text-muted"
              >
                {entry.label}
              </div>
            );
          }

          const isSub = entry.type === 'submenu';
          const isToggle = entry.type === 'toggle';
          const isDestructive = !isSub && !isToggle && entry.variant === 'destructive';
          const isDisabled = Boolean(entry.disabled);
          const isSubOpen = isSub && openSubmenuId === entry.id;
          const isBusyHere = busyState?.id === entry.id;
          const busyPhase = isBusyHere ? busyState.phase : null;

          return (
            <button
              key={entry.id}
              ref={(node) => {
                if (node) itemRefs.current.set(entry.id, node);
                else itemRefs.current.delete(entry.id);
              }}
              type="button"
              role={isToggle ? 'menuitemcheckbox' : 'menuitem'}
              aria-checked={isToggle ? entry.checked : undefined}
              aria-haspopup={isSub ? 'menu' : undefined}
              aria-expanded={isSub ? isSubOpen : undefined}
              aria-disabled={isDisabled || undefined}
              disabled={isDisabled}
              data-slot="safe-cone-item"
              data-item-id={entry.id}
              data-highlighted={highlightedId === entry.id ? 'true' : undefined}
              data-busy-phase={busyPhase ?? undefined}
              onPointerEnter={(e) => {
                if (!isDisabled) onItemPointerEnter(entry, e.currentTarget, e);
              }}
              onPointerMove={(e) => {
                if (!isDisabled) onItemPointerMove?.(entry, e.currentTarget, e);
              }}
              onClick={() => {
                if (!isDisabled) onItemActivate(entry);
              }}
              className={cn(
                'relative z-10 flex w-full cursor-default items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm outline-none transition-[color,scale] duration-150 active:scale-[0.985]',
                isDisabled && 'pointer-events-none opacity-40',
                isDestructive && 'text-crit-fg',
                busyPhase === 'done' && 'text-ok-fg',
                busyPhase === 'error' && 'text-crit-fg',
              )}
            >
              {entry.icon && (
                <span
                  className={cn(
                    'inline-flex size-4 shrink-0 items-center justify-center text-muted [&_svg]:size-4',
                    isDestructive && 'text-crit-fg',
                    busyPhase === 'done' && 'text-ok-fg',
                  )}
                >
                  {entry.icon}
                </span>
              )}

              <span className="min-w-0 flex-1 truncate font-normal">{entry.label}</span>

              {/* Right slot: loading/done state, submenu chevron, toggle pill, or shortcut */}
              {busyPhase === 'loading' ? (
                <span className="ml-auto inline-flex items-center pl-3" aria-hidden="true">
                  <Spinner size="xs" />
                </span>
              ) : busyPhase === 'done' ? (
                <span className="ml-auto inline-flex items-center pl-3 text-ok-fg" aria-hidden="true">
                  <Check className="size-3.5 animate-icon-pop" />
                </span>
              ) : isSub ? (
                <ChevronRight
                  className={cn(
                    'ml-auto size-3.5 shrink-0 text-muted/80 transition-[translate,color] duration-150',
                    isSubOpen && 'translate-x-0.5 text-fg',
                  )}
                  aria-hidden="true"
                />
              ) : isToggle ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'ml-auto inline-flex h-4 w-7 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-150',
                    entry.checked
                      ? 'border-primary bg-primary-subtle'
                      : 'border-border-strong bg-panel-3/70',
                  )}
                >
                  <span
                    className={cn(
                      'size-2.5 rounded-full transition-[translate,background-color] duration-150',
                      entry.checked ? 'translate-x-3 bg-primary' : 'translate-x-0 bg-muted/70',
                    )}
                  />
                </span>
              ) : entry.shortcut ? (
                <span
                  className={cn(
                    'ml-auto inline-flex items-center gap-0.5 pl-4 font-mono text-xs tracking-wider text-muted/80 [&_svg]:size-3.5',
                    isDestructive && '[&_svg]:text-crit-fg/80',
                  )}
                >
                  {entry.shortcut}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Context Menu chuyên sâu theo chuẩn desktop (macOS / Linear / Figma):
 * - **Safe Triangle / Safe Cone:** Tự tính hình nón an toàn nối từ con trỏ tới cạnh submenu đang mở,
 *   giúp rê chuột chéo vào submenu mà không bị tuột hay nhảy nhầm dòng anh em.
 * - **Visualise Safe Cone:** Tích hợp công tắc hiển thị trực tiếp tam giác an toàn bằng SVG realtime.
 * - **Gliding Highlight Pill:** Nền sáng trượt mượt 60fps bằng GPU `translate3d`.
 * - **Async Click Feedback:** Mục nào trả về Promise tự hiện `<Spinner />` → dấu tích xanh trước khi đóng.
 */
export function SafeConeContextMenu({
  items,
  children,
  showSafeConeOption = false,
  visualizeSafeCone,
  defaultVisualizeSafeCone = false,
  onVisualizeSafeConeChange,
  menuClassName,
  className,
  onOpenChange,
}: SafeConeContextMenuProps) {
  const localeCtx = useContext(LocaleContext);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<Point>({ x: 0, y: 0 });
  const [menuPos, setMenuPos] = useState<Point>({ x: 0, y: 0 });
  const [activeRootId, setActiveRootId] = useState<string | null>(null);
  const [openSubmenuId, setOpenSubmenuId] = useState<string | null>(null);
  const [activeSubId, setActiveSubId] = useState<string | null>(null);
  const [subPos, setSubPos] = useState<Point>({ x: 0, y: 0 });
  const [localVisualize, setLocalVisualize] = useState(defaultVisualizeSafeCone);
  const [liveTriangle, setLiveTriangle] = useState<SafeTriangle | null>(null);
  const [busyState, setBusyState] = useState<{ id: string; phase: BusyPhase } | null>(null);

  const rootPanelRef = useRef<HTMLDivElement | null>(null);
  const subPanelRef = useRef<HTMLDivElement | null>(null);
  const subTriggerRectRef = useRef<Rect | null>(null);
  const safeApexRef = useRef<Point | null>(null);
  const dwellTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const showCone = visualizeSafeCone ?? localVisualize;

  const setShowCone = useCallback(
    (next: boolean) => {
      if (visualizeSafeCone === undefined) setLocalVisualize(next);
      onVisualizeSafeConeChange?.(next);
    },
    [visualizeSafeCone, onVisualizeSafeConeChange],
  );

  const resolvedItems = useMemo<readonly ContextMenuEntry[]>(() => {
    if (!showSafeConeOption) return items;
    const toggleItem: ContextMenuToggleEntry = {
      type: 'toggle',
      id: '__visualise-safe-cone__',
      label: localeCtx?.t('ui.contextMenu.visualiseSafeCone') ?? 'Visualise Safe Cone',
      checked: showCone,
      keepOpen: true,
      onCheckedChange: setShowCone,
    };
    const lastDestructiveIdx = items.findIndex(
      (it) => it.type !== 'separator' && it.type !== 'label' && it.type !== 'submenu' && it.type !== 'toggle' && it.variant === 'destructive',
    );
    if (lastDestructiveIdx > 0) {
      const hasSepBeforeDestructive = items[lastDestructiveIdx - 1]?.type === 'separator';
      const insertAt = hasSepBeforeDestructive ? lastDestructiveIdx - 1 : lastDestructiveIdx;
      return [
        ...items.slice(0, insertAt),
        { type: 'separator', id: '__sep-safe-cone-before__' },
        toggleItem,
        ...(hasSepBeforeDestructive ? [] : [{ type: 'separator' as const, id: '__sep-safe-cone-after__' }]),
        ...items.slice(insertAt),
      ];
    }
    return [...items, { type: 'separator', id: '__sep-safe-cone__' }, toggleItem];
  }, [items, showSafeConeOption, showCone, setShowCone, localeCtx]);

  const activeSubmenuEntry = useMemo<ContextMenuSubmenuEntry | null>(() => {
    if (!openSubmenuId) return null;
    const found = resolvedItems.find((e) => e.type === 'submenu' && e.id === openSubmenuId);
    return found?.type === 'submenu' ? found : null;
  }, [resolvedItems, openSubmenuId]);

  const clearTimers = useCallback(() => {
    if (dwellTimerRef.current !== null) {
      window.clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeMenu = useCallback(() => {
    clearTimers();
    setOpen(false);
    setActiveRootId(null);
    setOpenSubmenuId(null);
    setActiveSubId(null);
    setLiveTriangle(null);
    setBusyState(null);
    safeApexRef.current = null;
    onOpenChange?.(false);
  }, [clearTimers, onOpenChange]);

  const openMenuAt = useCallback(
    (point: Point) => {
      clearTimers();
      setAnchor(point);
      setMenuPos(point);
      setActiveRootId(null);
      setOpenSubmenuId(null);
      setActiveSubId(null);
      setLiveTriangle(null);
      setBusyState(null);
      safeApexRef.current = null;
      setOpen(true);
      onOpenChange?.(true);
    },
    [clearTimers, onOpenChange],
  );

  // Giữ menu gốc trong viewport ngay sau khi mount
  useLayoutEffect(() => {
    if (!open || !rootPanelRef.current) return;
    const rect = rootPanelRef.current.getBoundingClientRect();
    const clamped = computeMenuPosition(
      anchor,
      { width: rect.width || 224, height: rect.height || 320 },
      { width: window.innerWidth, height: window.innerHeight },
    );
    setMenuPos(clamped);
  }, [open, anchor, resolvedItems.length]);

  // Định vị submenu ngay cạnh dòng cha (tự lật trái nếu gần mép phải)
  useLayoutEffect(() => {
    if (!openSubmenuId || !subPanelRef.current || !subTriggerRectRef.current) return;
    const subRect = subPanelRef.current.getBoundingClientRect();
    const pos = computeSubmenuPosition(
      subTriggerRectRef.current,
      { width: subRect.width || 210, height: subRect.height || 200 },
      { width: window.innerWidth, height: window.innerHeight },
    );
    setSubPos({ x: pos.x, y: pos.y });
  }, [openSubmenuId, activeSubmenuEntry]);

  // Cập nhật Safe Cone ngay khi mở submenu nếu chế độ visualize đang bật
  useEffect(() => {
    if (!openSubmenuId || !showCone) {
      setLiveTriangle(null);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      const subEl = subPanelRef.current;
      const apex = safeApexRef.current;
      if (subEl && apex) {
        const r = subEl.getBoundingClientRect();
        setLiveTriangle(
          buildSafeTriangle(apex, {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
          }),
        );
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [openSubmenuId, showCone, subPos]);

  useEffect(() => clearTimers, [clearTimers]);

  // Đóng khi click ra ngoài, cuộn trang hoặc thay đổi kích thước cửa sổ
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (rootPanelRef.current?.contains(target) || subPanelRef.current?.contains(target)) return;
      closeMenu();
    };
    const onWindowBlurOrResize = () => closeMenu();
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onWindowBlurOrResize);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onWindowBlurOrResize);
    };
  }, [open, closeMenu]);

  const activateEntry = useCallback(
    (entry: InteractiveEntry) => {
      if (entry.disabled || busyState?.phase === 'loading') return;

      if (entry.type === 'submenu') {
        setOpenSubmenuId(entry.id);
        const firstSub = entry.items.find(isEnabledInteractive);
        setActiveSubId(firstSub?.id ?? null);
        return;
      }

      if (entry.type === 'toggle') {
        entry.onCheckedChange(!entry.checked);
        if (entry.keepOpen === false) closeMenu();
        return;
      }

      if (!entry.onSelect) {
        closeMenu();
        return;
      }

      const result = entry.onSelect();
      if (result && typeof (result as Promise<void>).then === 'function') {
        setBusyState({ id: entry.id, phase: 'loading' });
        (result as Promise<void>)
          .then(() => {
            setBusyState({ id: entry.id, phase: 'done' });
            closeTimerRef.current = window.setTimeout(() => {
              closeMenu();
            }, 380);
          })
          .catch(() => {
            setBusyState({ id: entry.id, phase: 'error' });
            closeTimerRef.current = window.setTimeout(() => {
              setBusyState(null);
            }, 460);
          });
      } else {
        closeMenu();
      }
    },
    [busyState, closeMenu],
  );

  // Điều hướng bàn phím đầy đủ (ArrowUp/Down/Right/Left, Enter, Escape)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (openSubmenuId) {
          setOpenSubmenuId(null);
          setActiveSubId(null);
          setLiveTriangle(null);
        } else {
          closeMenu();
        }
        return;
      }

      const inSubmenu = Boolean(openSubmenuId && activeSubmenuEntry && activeSubId !== null);
      const list = inSubmenu
        ? activeSubmenuEntry!.items.filter(isEnabledInteractive)
        : resolvedItems.filter(isEnabledInteractive);
      if (list.length === 0) return;

      const currentId = inSubmenu ? activeSubId : activeRootId;
      const currentIdx = list.findIndex((it) => it.id === currentId);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = list[(currentIdx + 1) % list.length];
        if (!next) return;
        if (inSubmenu) setActiveSubId(next.id);
        else setActiveRootId(next.id);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = list[(currentIdx - 1 + list.length) % list.length];
        if (!prev) return;
        if (inSubmenu) setActiveSubId(prev.id);
        else setActiveRootId(prev.id);
      } else if (e.key === 'ArrowRight' && !inSubmenu) {
        const current = list[currentIdx];
        if (current?.type === 'submenu') {
          e.preventDefault();
          const btn = rootPanelRef.current?.querySelector<HTMLButtonElement>(`[data-item-id="${current.id}"]`);
          if (btn) {
            const r = btn.getBoundingClientRect();
            subTriggerRectRef.current = {
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
            };
          }
          setOpenSubmenuId(current.id);
          const firstSub = current.items.find(isEnabledInteractive);
          setActiveSubId(firstSub?.id ?? null);
        }
      } else if (e.key === 'ArrowLeft' && openSubmenuId) {
        e.preventDefault();
        setOpenSubmenuId(null);
        setActiveSubId(null);
        setLiveTriangle(null);
      } else if (e.key === 'Enter' || e.key === ' ') {
        const current = list[currentIdx];
        if (current) {
          e.preventDefault();
          activateEntry(current);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, openSubmenuId, activeSubmenuEntry, activeSubId, activeRootId, resolvedItems, activateEntry, closeMenu]);

  const switchToRootEntry = useCallback(
    (entry: InteractiveEntry, el: HTMLButtonElement, pointer: Point) => {
      if (dwellTimerRef.current !== null) {
        window.clearTimeout(dwellTimerRef.current);
        dwellTimerRef.current = null;
      }
      setActiveRootId(entry.id);
      setActiveSubId(null);
      if (entry.type === 'submenu') {
        const r = el.getBoundingClientRect();
        subTriggerRectRef.current = {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
        safeApexRef.current = pointer;
        setOpenSubmenuId(entry.id);
      } else {
        setOpenSubmenuId(null);
        setLiveTriangle(null);
        safeApexRef.current = null;
      }
    },
    [],
  );

  const checkSafeConeAndSwitch = useCallback(
    (entry: InteractiveEntry, el: HTMLButtonElement, event: React.PointerEvent<HTMLButtonElement>) => {
      const pointer: Point = { x: event.clientX, y: event.clientY };

      // Nếu đang rê trên chính dòng submenu đang mở: cập nhật đỉnh nón an toàn theo chuột
      if (openSubmenuId && entry.id === openSubmenuId) {
        safeApexRef.current = pointer;
        if (showCone && subPanelRef.current) {
          const r = subPanelRef.current.getBoundingClientRect();
          setLiveTriangle(
            buildSafeTriangle(pointer, {
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
            }),
          );
        }
        return;
      }

      // Kiểm tra tam giác an toàn khi đang có submenu mở và chuột lướt qua dòng anh em khác
      if (openSubmenuId && subPanelRef.current && safeApexRef.current) {
        const r = subPanelRef.current.getBoundingClientRect();
        const subRect: Rect = {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
        const tri = buildSafeTriangle(safeApexRef.current, subRect, 14);
        if (isPointInTriangle(pointer, tri)) {
          safeApexRef.current = pointer;
          if (showCone) {
            setLiveTriangle(buildSafeTriangle(pointer, subRect, 14));
          }
          // Dự phòng: nếu người dùng dừng chuột hẳn trên dòng này 260ms → cho phép chuyển tự nhiên
          if (dwellTimerRef.current !== null) window.clearTimeout(dwellTimerRef.current);
          dwellTimerRef.current = window.setTimeout(() => {
            switchToRootEntry(entry, el, pointer);
          }, 260);
          return;
        }
      }

      switchToRootEntry(entry, el, pointer);
    },
    [openSubmenuId, showCone, switchToRootEntry],
  );

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    openMenuAt({ x: e.clientX, y: e.clientY });
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      openMenuAt({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
  };

  return (
    <>
      <div
        data-slot="safe-cone-context-trigger"
        tabIndex={0}
        onContextMenu={handleContextMenu}
        onKeyDown={handleTriggerKeyDown}
        className={cn('outline-none focus-visible:ring-2 focus-visible:ring-focus/40', className)}
      >
        {children}
      </div>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <MenuPanel
              entries={resolvedItems}
              position={menuPos}
              activeId={activeRootId}
              openSubmenuId={openSubmenuId}
              busyState={busyState}
              panelRef={rootPanelRef}
              menuClassName={menuClassName}
              onItemPointerEnter={checkSafeConeAndSwitch}
              onItemPointerMove={checkSafeConeAndSwitch}
              onPanelPointerLeave={() => {
                if (!openSubmenuId) setActiveRootId(null);
              }}
              onItemActivate={activateEntry}
            />

            {activeSubmenuEntry && (
              <MenuPanel
                entries={activeSubmenuEntry.items}
                position={subPos}
                activeId={activeSubId}
                busyState={busyState}
                panelRef={subPanelRef}
                menuClassName="min-w-48"
                isSubmenu
                onPanelPointerEnter={() => {
                  if (dwellTimerRef.current !== null) {
                    window.clearTimeout(dwellTimerRef.current);
                    dwellTimerRef.current = null;
                  }
                  setLiveTriangle(null);
                }}
                onItemPointerEnter={(entry) => setActiveSubId(entry.id)}
                onPanelPointerLeave={() => setActiveSubId(null)}
                onItemActivate={activateEntry}
              />
            )}

            {/* Live Safe Cone SVG Visualizer (dùng 100% semantic token text-accent) */}
            {showCone && liveTriangle && openSubmenuId && (
              <svg
                aria-hidden="true"
                data-slot="safe-cone-overlay"
                className="pointer-events-none fixed inset-0 z-[60] h-full w-full text-primary"
              >
                <polygon
                  points={`${liveTriangle.apex.x},${liveTriangle.apex.y} ${liveTriangle.topCorner.x},${liveTriangle.topCorner.y} ${liveTriangle.bottomCorner.x},${liveTriangle.bottomCorner.y}`}
                  fill="currentColor"
                  fillOpacity={0.14}
                  stroke="currentColor"
                  strokeOpacity={0.7}
                  strokeWidth={1.25}
                  strokeDasharray="4 4"
                />
                <circle cx={liveTriangle.apex.x} cy={liveTriangle.apex.y} r={3.5} fill="currentColor" />
                <circle cx={liveTriangle.topCorner.x} cy={liveTriangle.topCorner.y} r={2.5} fill="currentColor" fillOpacity={0.85} />
                <circle cx={liveTriangle.bottomCorner.x} cy={liveTriangle.bottomCorner.y} r={2.5} fill="currentColor" fillOpacity={0.85} />
              </svg>
            )}
          </>,
          document.body,
        )}
    </>
  );
}
