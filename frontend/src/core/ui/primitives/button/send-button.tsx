import type React from 'react';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import type { SendButtonStatus, SendButtonTone } from './variants';
import { Spinner } from '../spinner';

export type { SendButtonStatus, SendButtonTone };

function PaperPlaneIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn('size-[18px] shrink-0', className)}
    >
      <path d="M21.426 2.574a1.25 1.25 0 0 0-1.32-.28L2.99 8.713a1.25 1.25 0 0 0-.064 2.313l6.97 3.014 3.014 6.97a1.25 1.25 0 0 0 2.313-.064l6.419-17.116a1.25 1.25 0 0 0-.216-1.256ZM10.89 12.16l6.75-5.625-5.625 6.75-1.125-1.125Z" />
    </svg>
  );
}

export interface SendButtonProps extends Omit<React.ComponentProps<'button'>, 'children' | 'onClick'> {
  /** Nhãn mặc định (mặc định dùng `ui.button.send`). */
  label?: React.ReactNode;
  sendingLabel?: React.ReactNode;
  sentLabel?: React.ReactNode;
  retryLabel?: React.ReactNode;
  /** Tông màu: `'brand'` (xanh dương nổi bật), `'primary'` (theo Accent Preset), `'dark'` (tương phản đảo). */
  tone?: SendButtonTone;
  size?: 'sm' | 'default' | 'lg';
  /** Hàm xử lý khi bấm (hỗ trợ async Promise để tự chuyển loading → sent / error shake). */
  onSend?: () => unknown | Promise<unknown>;
  /** Thời gian (ms) tự quay về trạng thái ban đầu sau khi gửi xong (`false` để giữ nguyên). */
  resetAfterMs?: number | false;
}

const SEND_SIZE_CLS = {
  sm: 'h-9 min-w-[98px] rounded-xl px-4 text-xs',
  default: 'h-11 min-w-[118px] rounded-2xl px-5 text-sm',
  lg: 'h-12 min-w-[132px] rounded-2xl px-6 text-base',
} as const;

const SEND_TONE_IDLE_CLS: Record<SendButtonTone, string> = {
  brand: 'bg-swatch-blue text-inverse shadow-sm hover:opacity-95 hover:shadow-md',
  primary: 'bg-primary text-primary-fg shadow-sm hover:bg-primary-hover hover:shadow-md',
  dark: 'bg-fg text-inverse shadow-sm hover:opacity-92 hover:shadow-md',
};

/**
 * Nút Gửi tương tác (Animated Send Button):
 * - Rê chuột: chữ trượt mượt sang phải và mờ dần, máy bay giấy xoay thẳng hướng bay về chính giữa và bồng bềnh nhẹ (100% GPU).
 * - Bấm gửi: máy bay phóng vút sang phải → chuyển `<Spinner />` đang gửi → tích xanh hoàn tất (hoặc rung ngang khi lỗi) rồi tự reset.
 */
export function SendButton({
  label,
  sendingLabel,
  sentLabel,
  retryLabel,
  tone = 'brand',
  size = 'default',
  onSend,
  resetAfterMs = 1800,
  disabled,
  className,
  ...props
}: SendButtonProps) {
  const localeCtx = useContext(LocaleContext);
  const [status, setStatus] = useState<SendButtonStatus>('idle');
  const [hovered, setHovered] = useState(false);
  const [shiftPx, setShiftPx] = useState(22);

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const launchTimerRef = useRef<number | null>(null);

  const idleText = label ?? localeCtx?.t('ui.button.send') ?? 'Send';
  const pendingText = sendingLabel ?? localeCtx?.t('ui.button.sending') ?? 'Sending…';
  const doneText = sentLabel ?? localeCtx?.t('ui.button.sent') ?? 'Sent';
  const errText = retryLabel ?? localeCtx?.t('ui.button.retry') ?? 'Retry';

  useLayoutEffect(() => {
    const w = labelRef.current?.offsetWidth ?? 0;
    if (w > 0) {
      setShiftPx(Math.round((w + 8) / 2));
    }
  }, [idleText, size]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      if (launchTimerRef.current) window.clearTimeout(launchTimerRef.current);
    };
  }, []);

  const triggerErrorShake = () => {
    const node = btnRef.current;
    if (!node || typeof node.animate !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    node.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-4px)' },
        { transform: 'translateX(4px)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(2px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 340, easing: 'ease-out' },
    );
  };

  const handleClick = async () => {
    if (disabled || status === 'launching' || status === 'pending' || status === 'success') return;
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);

    setStatus('launching');

    const runAction = async () => {
      try {
        if (onSend) {
          const result = onSend();
          if (result && typeof (result as Promise<unknown>).then === 'function') {
            setStatus('pending');
            await result;
          }
        }
        setStatus('success');
        if (resetAfterMs !== false) {
          resetTimerRef.current = window.setTimeout(() => {
            setStatus('idle');
            setHovered(false);
          }, resetAfterMs);
        }
      } catch {
        setStatus('error');
        triggerErrorShake();
      }
    };

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      await runAction();
      return;
    }

    launchTimerRef.current = window.setTimeout(() => {
      void runAction();
    }, 240);
  };

  const toneCls =
    status === 'success'
      ? 'bg-ok text-inverse shadow-sm'
      : status === 'error'
        ? 'bg-crit text-inverse shadow-sm hover:opacity-95'
        : SEND_TONE_IDLE_CLS[tone];

  const isHoverFlying = status === 'idle' && hovered;
  const isLaunching = status === 'launching';

  return (
    <button
      ref={btnRef}
      type="button"
      data-slot="send-button"
      data-status={status}
      disabled={disabled || status === 'launching' || status === 'pending'}
      aria-busy={status === 'launching' || status === 'pending' || undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      onClick={() => void handleClick()}
      className={cn(
        'group/send relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 overflow-hidden font-semibold outline-none transition-[background-color,color,opacity,box-shadow,scale] duration-[var(--duration-normal)] ease-[var(--ease-spring-smooth)] active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-panel disabled:cursor-default',
        SEND_SIZE_CLS[size],
        toneCls,
        className,
      )}
      {...props}
    >
      {status === 'pending' ? (
        <span className="inline-flex items-center gap-2 animate-enter-up">
          <Spinner size="sm" className="text-current" />
          <span>{pendingText}</span>
        </span>
      ) : status === 'success' ? (
        <span className="inline-flex items-center gap-1.5 animate-icon-pop">
          <Check className="size-4" strokeWidth={2.5} />
          <span>{doneText}</span>
        </span>
      ) : status === 'error' ? (
        <span className="inline-flex items-center gap-1.5 animate-enter-up">
          <RotateCcw className="size-4" />
          <span>{errText}</span>
        </span>
      ) : (
        <>
          <span
            style={{
              transform: isLaunching
                ? `translate3d(${shiftPx + 88}px, -10px, 0) rotate(36deg) scale(0.8)`
                : isHoverFlying
                  ? `translate3d(${shiftPx}px, 0, 0) rotate(45deg) scale(1.18)`
                  : 'translate3d(0, 0, 0) rotate(0deg) scale(1)',
              opacity: isLaunching ? 0 : 1,
            }}
            className="inline-flex items-center justify-center will-change-transform transition-[transform,opacity] duration-300 ease-[var(--ease-spring)] motion-reduce:transition-none"
          >
            <span className={cn('inline-flex', isHoverFlying && 'animate-plane-bob motion-reduce:animate-none')}>
              <PaperPlaneIcon />
            </span>
          </span>
          <span
            ref={labelRef}
            style={{
              transform: isHoverFlying || isLaunching ? 'translate3d(28px, 0, 0)' : 'translate3d(0, 0, 0)',
              opacity: isHoverFlying || isLaunching ? 0 : 1,
            }}
            className="inline-block whitespace-nowrap transition-[transform,opacity] duration-300 ease-[var(--ease-spring-smooth)] motion-reduce:transition-none"
          >
            {idleText}
          </span>
        </>
      )}
    </button>
  );
}
