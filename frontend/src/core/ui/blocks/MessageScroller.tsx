import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { Button } from '../primitives/button';

export interface MessageScrollerHandle {
  scrollToBottom: (behavior?: ScrollBehavior) => void;
  isAtBottom: () => boolean;
}

export interface MessageScrollerProps extends Omit<React.ComponentProps<'div'>, 'ref'> {
  ref?: React.Ref<MessageScrollerHandle>;
  /** Khoảng cách (px) tính từ đáy được xem là đang ghim đáy. */
  threshold?: number;
  /** Tự động cuộn khi nội dung bên trong tăng chiều cao và đang ghim đáy. */
  autoScroll?: boolean;
  /** Hiện nhãn có tin mới khi người dùng đang đọc lịch sử phía trên. */
  unreadCount?: number;
  contentClassName?: string;
}

/**
 * Khung cuộn hội thoại / stream log hiệu năng cao:
 * dùng ResizeObserver + passive scroll listener, tự ghim đáy khi stream và hiện nút cuộn xuống khi người dùng cuộn lên.
 */
export function MessageScroller({
  ref,
  threshold = 64,
  autoScroll = true,
  unreadCount = 0,
  className,
  contentClassName,
  children,
  ...props
}: MessageScrollerProps) {
  const { t } = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const [showJump, setShowJump] = useState(false);

  const checkAtBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
  }, [threshold]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = containerRef.current;
    if (!el) return;
    pinnedRef.current = true;
    setShowJump(false);
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      scrollToBottom,
      isAtBottom: checkAtBottom,
    }),
    [scrollToBottom, checkAtBottom],
  );

  const handleScroll = useCallback(() => {
    const atBottom = checkAtBottom();
    pinnedRef.current = atBottom;
    setShowJump(!atBottom);
  }, [checkAtBottom]);

  useEffect(() => {
    if (!autoScroll || typeof ResizeObserver === 'undefined') return;
    const inner = contentRef.current;
    const outer = containerRef.current;
    if (!inner || !outer) return;

    const observer = new ResizeObserver(() => {
      if (pinnedRef.current) {
        outer.scrollTop = outer.scrollHeight;
      }
    });
    observer.observe(inner);
    return () => observer.disconnect();
  }, [autoScroll]);

  return (
    <div data-slot="message-scroller" className={cn('relative flex min-h-0 flex-1 flex-col', className)} {...props}>
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto scroll-smooth px-4 py-4"
      >
        <div ref={contentRef} className={cn('flex flex-col gap-4', contentClassName)}>
          {children}
        </div>
      </div>

      {showJump && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => scrollToBottom('smooth')}
            className="pointer-events-auto rounded-full shadow-md animate-enter-up"
          >
            <ArrowDown className="size-3.5" />
            <span>{unreadCount > 0 ? t('ui.message.newMessages') : t('ui.message.scrollToBottom')}</span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-primary-fg">
                {unreadCount}
              </span>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
