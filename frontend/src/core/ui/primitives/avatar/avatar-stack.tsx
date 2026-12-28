import { useContext, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { getInitials } from '../../../lib/format';
import { LocaleContext } from '../../../i18n/locale-context';
import { Popover, PopoverContent, PopoverTrigger } from '../popover';
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarImage,
  type AvatarFallbackTone,
  type AvatarSize,
  type AvatarStatus,
} from './avatar';

const STACK_METRICS: Record<AvatarSize, { overlap: number; spread: number; countCls: string }> = {
  xs: { overlap: -6, spread: 10, countCls: 'size-6 text-[10px]' },
  sm: { overlap: -8, spread: 13, countCls: 'size-8 text-2xs' },
  default: { overlap: -10, spread: 16, countCls: 'size-10 text-xs' },
  lg: { overlap: -13, spread: 21, countCls: 'size-12 text-sm' },
  xl: { overlap: -16, spread: 26, countCls: 'size-14 text-base' },
};


export interface AvatarStackItem {
  id: string;
  name: string;
  role?: string;
  src?: string;
  initials?: string;
  tone?: AvatarFallbackTone;
  status?: AvatarStatus;
}

export interface AvatarStackProps {
  items: readonly AvatarStackItem[];
  /** Số avatar hiển thị trước khi gộp vào vòng `+N` (mặc định `5`). */
  max?: number;
  size?: AvatarSize;
  /** Hành vi khi bấm nút `+N`: `'expand'` bung thành viên ẩn trực tiếp hoặc `'popover'` mở danh sách. */
  overflowMode?: 'expand' | 'popover';
  /** Hiển thị chấm trạng thái trên avatar nếu item có `status` (mặc định `true`). */
  showStatus?: boolean;
  onSelect?: (item: AvatarStackItem) => void;
  className?: string;
}

/**
 * Chuỗi Avatar xếp chồng tương tác cao cấp:
 * - Mặc định xếp chồng gọn kèm vòng đếm `+N`.
 * - Khi rê chuột hoặc focus, toàn bộ hàng bung giãn mượt bằng GPU `translate3d`,
 *   avatar đang chọn nổi lên và hiện nhãn tên nổi (`bg-fg text-inverse`) theo nhịp spring.
 * - Hỗ trợ bấm `+N` để bung trực tiếp (`expand`) hoặc xem danh sách thành viên (`popover`).
 */
export function AvatarStack({
  items,
  max = 5,
  size = 'lg',
  overflowMode = 'expand',
  showStatus = true,
  onSelect,
  className,
}: AvatarStackProps) {
  const localeCtx = useContext(LocaleContext);
  const [groupHovered, setGroupHovered] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overflowHovered, setOverflowHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const metrics = STACK_METRICS[size];
  const hasOverflow = items.length > max;
  const visibleItems = expanded && overflowMode === 'expand' ? items : items.slice(0, max);
  const hiddenItems = hasOverflow ? items.slice(max) : [];
  const isFanned = groupHovered || activeId !== null || overflowHovered || popoverOpen;
  const totalSlots = visibleItems.length + (hasOverflow ? 1 : 0);
  const trailingReserve = isFanned ? Math.max(0, totalSlots - 1) * metrics.spread : 0;

  return (
    <div
      data-slot="avatar-stack"
      data-fanned={isFanned ? 'true' : undefined}
      onMouseEnter={() => setGroupHovered(true)}
      onMouseLeave={() => {
        setGroupHovered(false);
        setActiveId(null);
        setOverflowHovered(false);
      }}
      className={cn('relative inline-flex items-center pt-10 pb-1', className)}
    >
      {/* Invisible hover bridge while fanned so sweeping across gaps never collapses the stack (zero layout shift) */}
      {isFanned && trailingReserve > 0 && (
        <span
          aria-hidden="true"
          style={{ right: `-${trailingReserve}px` }}
          className="absolute inset-y-0 left-0 z-0"
        />
      )}
      {visibleItems.map((person, index) => {
        const isActive = activeId === person.id;
        const shiftX = isFanned ? index * metrics.spread : 0;
        const shiftY = isActive ? -4 : 0;
        const scale = isActive ? 1.12 : 1;

        return (
          <div
            key={person.id}
            style={{
              marginLeft: index === 0 ? 0 : `${metrics.overlap}px`,
              transform: `translate3d(${shiftX}px, ${shiftY}px, 0) scale(${scale})`,
              zIndex: isActive ? 30 : index + 1,
            }}
            className="relative will-change-transform transition-transform duration-300 ease-[var(--ease-spring)] motion-reduce:transition-none"
          >
            {/* Floating spring name pill */}
            <div
              role="tooltip"
              aria-hidden={!isActive}
              className={cn(
                'pointer-events-none absolute bottom-full left-1/2 mb-2.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-fg px-3.5 py-1.5 text-center text-xs font-medium text-inverse shadow-md transition-[opacity,translate,scale] duration-200 ease-[var(--ease-spring)] motion-reduce:transition-none',
                isActive ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-1.5 scale-90 opacity-0',
              )}
            >
              <span>{person.name}</span>
              {person.role && <span className="ml-1.5 opacity-70">· {person.role}</span>}
            </div>

            <button
              type="button"
              onMouseEnter={() => setActiveId(person.id)}
              onFocus={() => {
                setGroupHovered(true);
                setActiveId(person.id);
              }}
              onBlur={() => setActiveId((prev) => (prev === person.id ? null : prev))}
              onClick={() => onSelect?.(person)}
              aria-label={person.role ? `${person.name} — ${person.role}` : person.name}
              className={cn(
                'relative block rounded-full outline-none transition-shadow duration-200 focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-panel',
                isActive && 'shadow-md',
              )}
            >
              <Avatar
                size={size}
                className={cn(
                  'border-transparent bg-panel-2 ring-2 ring-panel transition-[border-color,box-shadow] duration-200',
                  isActive && 'ring-panel shadow-sm',
                )}
              >
                {person.src && <AvatarImage src={person.src} alt={person.name} />}
                <AvatarFallback tone={person.tone ?? 'neutral'}>
                  {person.initials ?? getInitials(person.name)}
                </AvatarFallback>
                {showStatus && person.status && <AvatarBadge status={person.status} />}
              </Avatar>
            </button>
          </div>
        );
      })}

      {/* Interactive +N overflow circle (expand inline or open directory popover) */}
      {hasOverflow && (
        <div
          style={{
            marginLeft: `${metrics.overlap}px`,
            transform: `translate3d(${isFanned ? visibleItems.length * metrics.spread : 0}px, ${overflowHovered ? -3 : 0}px, 0) scale(${overflowHovered ? 1.06 : 1})`,
            zIndex: overflowHovered ? 25 : visibleItems.length + 1,
          }}
          className="relative will-change-transform transition-transform duration-300 ease-[var(--ease-spring)] motion-reduce:transition-none"
        >
          {/* Floating tooltip for +N / Collapse */}
          <div
            role="tooltip"
            aria-hidden={!overflowHovered || popoverOpen}
            className={cn(
              'pointer-events-none absolute bottom-full left-1/2 mb-2.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-fg px-3 py-1.5 text-xs font-medium text-inverse shadow-md transition-[opacity,translate,scale] duration-200 ease-[var(--ease-spring)] motion-reduce:transition-none',
              overflowHovered && !popoverOpen
                ? 'translate-y-0 scale-100 opacity-100'
                : 'translate-y-1.5 scale-90 opacity-0',
            )}
          >
            {expanded
              ? localeCtx?.t('ui.avatar.collapse')
              : hiddenItems.map((m) => m.name.split(' ')[0]).join(', ')}
          </div>

          {overflowMode === 'popover' ? (
            <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  onMouseEnter={() => {
                    setActiveId(null);
                    setOverflowHovered(true);
                  }}
                  onMouseLeave={() => setOverflowHovered(false)}
                  aria-label={localeCtx?.t('ui.avatar.moreCount', { count: hiddenItems.length })}
                  className={cn(
                    'inline-flex items-center justify-center rounded-full border border-border/60 bg-panel-2 font-medium text-muted ring-2 ring-panel outline-none transition-colors hover:bg-panel-3 hover:text-fg focus-visible:ring-2 focus-visible:ring-focus',
                    metrics.countCls,
                  )}
                >
                  {`+${hiddenItems.length}`}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 p-2">
                <div className="px-2 py-1 text-2xs font-semibold uppercase tracking-wider text-muted">
                  {localeCtx?.t('ui.avatar.members')} ({items.length})
                </div>
                <div className="mt-1 space-y-0.5">
                  {hiddenItems.map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => {
                        onSelect?.(person);
                        setPopoverOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-panel-2"
                    >
                      <Avatar size="sm" className="border-border/60">
                        {person.src && <AvatarImage src={person.src} alt={person.name} />}
                        <AvatarFallback tone={person.tone ?? 'neutral'}>
                          {person.initials ?? getInitials(person.name)}
                        </AvatarFallback>
                        {person.status && <AvatarBadge status={person.status} />}
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-fg">{person.name}</div>
                        {person.role && <div className="truncate text-2xs text-muted">{person.role}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          ) : (
            <button
              type="button"
              onMouseEnter={() => {
                setActiveId(null);
                setOverflowHovered(true);
              }}
              onMouseLeave={() => setOverflowHovered(false)}
              onClick={() => {
                setExpanded((e) => !e);
                setOverflowHovered(false);
              }}
              aria-expanded={expanded}
              aria-label={
                expanded
                  ? localeCtx?.t('ui.avatar.collapse')
                  : localeCtx?.t('ui.avatar.moreCount', { count: hiddenItems.length })
              }
              className={cn(
                'inline-flex items-center justify-center rounded-full border border-border/60 bg-panel-2 font-medium text-muted ring-2 ring-panel outline-none transition-colors hover:bg-panel-3 hover:text-fg focus-visible:ring-2 focus-visible:ring-focus',
                metrics.countCls,
              )}
            >
              {expanded ? <ChevronLeft className="size-4" /> : `+${hiddenItems.length}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
