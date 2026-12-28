import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, CircleX, Info, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { Spinner } from '../spinner';

export type AlertTone = 'info' | 'warning' | 'destructive' | 'success';
export type AlertStatus = 'idle' | 'pending' | 'success' | 'error';

export interface ResolvingAlertAction {
  label: string;
  onAction: () => unknown;
  pendingLabel?: string;
  doneLabel?: string;
  retryLabel?: string;
}

export interface ResolvingAlertBannerProps {
  tone?: AlertTone;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: ResolvingAlertAction;
  successTitle?: React.ReactNode;
  successDescription?: React.ReactNode;
  errorTitle?: React.ReactNode;
  errorDescription?: React.ReactNode;
  status?: AlertStatus;
  onStatusChange?: (status: AlertStatus) => void;
  expectedMs?: number;
  collapseOnSuccessMs?: number | false;
  onCollapse?: () => void;
  dismissible?: boolean;
  onDismiss?: () => void;
  icon?: React.ReactNode;
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
}

const RESOLVING_TONES = {
  info: { stripe: 'bg-info', icon: 'text-info-fg', fill: 'bg-info-bg' },
  warning: { stripe: 'bg-warn', icon: 'text-warn-fg', fill: 'bg-warn-bg' },
  destructive: { stripe: 'bg-crit', icon: 'text-crit-fg', fill: 'bg-crit-bg' },
  success: { stripe: 'bg-ok', icon: 'text-ok-fg', fill: 'bg-ok-bg' },
} as const;

const RESOLVING_ICONS = {
  info: Info,
  warning: TriangleAlert,
  destructive: CircleX,
  success: Check,
} as const;

const EASE_SMOOTH = 'cubic-bezier(0.22, 1, 0.36, 1)';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return reduced;
}

export function ResolvingAlertBanner({
  tone = 'warning',
  title,
  description,
  action,
  successTitle,
  successDescription,
  errorTitle,
  errorDescription,
  status,
  onStatusChange,
  expectedMs = 2000,
  collapseOnSuccessMs = 1500,
  onCollapse,
  dismissible = false,
  onDismiss,
  icon,
  className,
  ref,
}: ResolvingAlertBannerProps) {
  const localeCtx = useContext(LocaleContext);
  const reduced = usePrefersReducedMotion();
  const [localStatus, setLocalStatus] = useState<AlertStatus>('idle');
  const [collapsed, setCollapsed] = useState(false);
  const current = status ?? localStatus;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLSpanElement | null>(null);
  const titleRef = useRef<HTMLParagraphElement | null>(null);
  const fillAnimation = useRef<Animation | null>(null);
  const collapseTimer = useRef(0);
  const attempt = useRef(0);
  const previousStatus = useRef<AlertStatus>(current);
  const collapseCallback = useRef(onCollapse);
  collapseCallback.current = onCollapse;

  const setStatus = useCallback(
    (next: AlertStatus) => {
      if (status === undefined) setLocalStatus(next);
      onStatusChange?.(next);
    },
    [status, onStatusChange],
  );

  const shownTone: AlertTone =
    current === 'success' ? 'success' : current === 'error' ? 'destructive' : tone;
  const shownTitle =
    current === 'success' ? (successTitle ?? title) : current === 'error' ? (errorTitle ?? title) : title;
  const shownDescription =
    current === 'success'
      ? (successDescription ?? description)
      : current === 'error'
        ? (errorDescription ?? description)
        : description;

  const collapse = useCallback(() => {
    const node = rootRef.current;
    const finish = () => {
      setCollapsed(true);
      collapseCallback.current?.();
    };
    if (!node || reduced || typeof node.animate !== 'function') {
      finish();
      return;
    }
    const height = node.getBoundingClientRect().height;
    const animation = node.animate(
      [
        { height: `${height}px`, opacity: 1, marginBottom: getComputedStyle(node).marginBottom },
        { height: '0px', opacity: 0, marginBottom: '0px' },
      ],
      { duration: 380, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' },
    );
    animation.onfinish = finish;
  }, [reduced]);

  const run = async () => {
    if (!action || current === 'pending') return;
    attempt.current += 1;
    setStatus('pending');
    try {
      await action.onAction();
      setStatus('success');
    } catch {
      setStatus('error');
    }
  };

  useLayoutEffect(() => {
    const fill = fillRef.current;
    const was = previousStatus.current;
    previousStatus.current = current;
    if (!fill) return;

    if (current === 'pending') {
      fillAnimation.current?.cancel();
      if (reduced || typeof fill.animate !== 'function') {
        fill.style.transform = 'scaleX(1)';
        return;
      }
      fill.style.transform = 'scaleX(0)';
      fillAnimation.current = fill.animate(
        [{ transform: 'scaleX(0)' }, { transform: 'scaleX(0.88)' }],
        { duration: expectedMs, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' },
      );
      return;
    }

    if (was === 'pending' && current === 'success') {
      fillAnimation.current?.cancel();
      if (reduced || typeof fill.animate !== 'function') {
        fill.style.transform = 'scaleX(1)';
      } else {
        const currentTransform = getComputedStyle(fill).transform;
        const fromTransform = currentTransform && currentTransform !== 'none' ? currentTransform : 'scaleX(0.88)';
        fillAnimation.current = fill.animate(
          [{ transform: fromTransform }, { transform: 'scaleX(1)' }],
          { duration: 260, easing: EASE_SMOOTH, fill: 'forwards' },
        );
      }
    } else if (current === 'error' || current === 'idle') {
      fillAnimation.current?.cancel();
      fill.style.transform = 'scaleX(0)';
    }

    const root = rootRef.current;
    if (root && current === 'error' && !reduced && typeof root.animate === 'function') {
      root.animate(
        [
          { transform: 'translate3d(0, 0, 0)' },
          { transform: 'translate3d(-4px, 0, 0)' },
          { transform: 'translate3d(4px, 0, 0)' },
          { transform: 'translate3d(-3px, 0, 0)' },
          { transform: 'translate3d(2px, 0, 0)' },
          { transform: 'translate3d(0, 0, 0)' },
        ],
        { duration: 360, easing: 'ease-out' },
      );
    }

    const heading = titleRef.current;
    if (
      heading &&
      was !== current &&
      (current === 'success' || current === 'error') &&
      !reduced &&
      typeof heading.animate === 'function'
    ) {
      heading.animate(
        [
          { opacity: 0, transform: 'translate3d(0, 6px, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' },
        ],
        { duration: 280, easing: EASE_SMOOTH },
      );
    }
  }, [current, expectedMs, reduced]);

  useEffect(() => {
    if (current !== 'success' || collapseOnSuccessMs === false) return;
    collapseTimer.current = window.setTimeout(collapse, collapseOnSuccessMs);
    return () => window.clearTimeout(collapseTimer.current);
  }, [current, collapseOnSuccessMs, collapse]);

  useEffect(
    () => () => {
      window.clearTimeout(collapseTimer.current);
      fillAnimation.current?.cancel();
    },
    [],
  );

  if (collapsed) return null;

  const ToneIcon = RESOLVING_ICONS[shownTone];
  const styles = RESOLVING_TONES[shownTone];
  const label =
    current === 'pending'
      ? (action?.pendingLabel ?? localeCtx?.t('ui.alert.working'))
      : current === 'success'
        ? (action?.doneLabel ?? localeCtx?.t('ui.alert.done'))
        : current === 'error'
          ? (action?.retryLabel ?? localeCtx?.t('ui.alert.retry'))
          : action?.label;

  return (
    <div
      ref={(node) => {
        rootRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref && 'current' in ref) (ref as { current: HTMLDivElement | null }).current = node;
      }}
      role={shownTone === 'info' || shownTone === 'success' ? 'status' : 'alert'}
      data-slot="resolving-alert-banner"
      data-tone={shownTone}
      data-status={current}
      data-attempt={attempt.current}
      className={cn(
        'relative overflow-hidden rounded-bento border border-border bg-panel text-fg shadow-sm',
        className,
      )}
    >
      <span
        ref={fillRef}
        data-fill=""
        aria-hidden="true"
        style={{ transform: 'scaleX(0)' }}
        className={cn('pointer-events-none absolute inset-0 origin-left will-change-transform', styles.fill)}
      />
      <span
        data-stripe=""
        aria-hidden="true"
        className={cn(
          'absolute inset-y-0 left-0 w-1 transition-colors duration-300',
          styles.stripe,
        )}
      />
      <div className="relative flex items-start gap-3 py-3.5 pl-5 pr-3.5">
        <span
          data-icon=""
          className={cn(
            'relative mt-0.5 flex size-5 shrink-0 items-center justify-center transition-colors duration-300',
            styles.icon,
          )}
        >
          {current === 'pending' ? (
            <Spinner size="md" />
          ) : icon && current === 'idle' ? (
            icon
          ) : (
            <ToneIcon className="size-5" aria-hidden="true" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p ref={titleRef} data-title="" className="text-sm font-medium leading-5 text-fg">
            {shownTitle}
          </p>
          {shownDescription && (
            <p data-description="" className="mt-0.5 text-xs leading-5 text-muted">
              {shownDescription}
            </p>
          )}
        </div>

        {action && (
          <button
            type="button"
            data-action=""
            data-action-status={current}
            onClick={() => void run()}
            disabled={current === 'pending' || current === 'success'}
            aria-busy={current === 'pending'}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium outline-none transition-[background-color,color,opacity,transform] duration-[var(--duration-normal)] active:scale-[0.98] disabled:cursor-default',
              current === 'success'
                ? 'bg-ok-bg text-ok-fg'
                : current === 'pending'
                  ? 'bg-panel-2 text-muted'
                  : 'bg-primary text-primary-fg hover:bg-primary-hover',
            )}
          >
            {current === 'pending' && <Spinner size="xs" />}
            {current === 'success' && <Check className="size-3.5 text-ok-fg" aria-hidden="true" />}
            {current === 'error' && <RotateCcw className="size-3.5" aria-hidden="true" />}
            <span>{label}</span>
          </button>
        )}

        {dismissible && current !== 'pending' && (
          <button
            type="button"
            data-dismiss=""
            aria-label={localeCtx?.t('ui.alert.dismiss')}
            onClick={() => {
              onDismiss?.();
              collapse();
            }}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted outline-none transition-colors hover:bg-panel-2 hover:text-fg"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
