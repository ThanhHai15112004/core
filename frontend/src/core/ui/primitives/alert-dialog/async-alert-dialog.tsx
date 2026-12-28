import React, { useContext, useEffect, useRef, useState } from 'react';
import type { VariantProps } from 'class-variance-authority';
import { CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { LocaleContext } from '../../../i18n/locale-context';
import type { buttonVariants } from '../button/variants';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './alert-dialog';

export type AsyncAlertDialogTone = 'destructive' | 'warn' | 'info' | 'ok';

export interface AsyncAlertDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  tone?: AsyncAlertDialogTone;
  icon?: React.ReactNode;
  title: React.ReactNode;
  description: React.ReactNode;
  cancelLabel?: React.ReactNode;
  confirmLabel?: React.ReactNode;
  loadingLabel?: React.ReactNode;
  successLabel?: React.ReactNode;
  confirmVariant?: VariantProps<typeof buttonVariants>['variant'];
  onConfirm: () => unknown | Promise<unknown>;
  /** Thời gian hiện trạng thái tích xanh trước khi tự đóng (ms). Đặt `0` để đóng ngay. */
  closeDelayMs?: number;
  size?: 'default' | 'sm';
}

const TONE_DEFAULT_ICON: Record<AsyncAlertDialogTone, React.ComponentType<{ className?: string }>> = {
  destructive: TriangleAlert,
  warn: TriangleAlert,
  info: Info,
  ok: CheckCircle2,
};

export function AsyncAlertDialog({
  open: controlledOpen,
  onOpenChange,
  trigger,
  tone = 'destructive',
  icon,
  title,
  description,
  cancelLabel,
  confirmLabel,
  loadingLabel,
  successLabel,
  confirmVariant,
  onConfirm,
  closeDelayMs = 650,
  size = 'default',
}: AsyncAlertDialogProps) {
  const localeCtx = useContext(LocaleContext);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'success'>('idle');
  const [errorText, setErrorText] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef(0);

  const open = controlledOpen ?? uncontrolledOpen;

  const setOpen = (next: boolean) => {
    if (!next && phase === 'loading') return;
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
    if (!next) {
      window.clearTimeout(closeTimerRef.current);
      setPhase('idle');
      setErrorText(null);
    }
  };

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  const handleConfirm = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (phase !== 'idle') return;
    setErrorText(null);
    setPhase('loading');
    try {
      await onConfirm();
      if (closeDelayMs <= 0) {
        setPhase('idle');
        setOpen(false);
        return;
      }
      setPhase('success');
      closeTimerRef.current = window.setTimeout(() => {
        setPhase('idle');
        setOpen(false);
      }, closeDelayMs);
    } catch (err) {
      setPhase('idle');
      setErrorText(err instanceof Error ? err.message : (localeCtx?.t('ui.toast.failed') ?? null));
      const node = contentRef.current;
      if (node && typeof node.animate === 'function') {
        node.animate(
          [
            { transform: 'translate(-50%, -50%) translate3d(0, 0, 0)' },
            { transform: 'translate(-50%, -50%) translate3d(-5px, 0, 0)' },
            { transform: 'translate(-50%, -50%) translate3d(5px, 0, 0)' },
            { transform: 'translate(-50%, -50%) translate3d(-3px, 0, 0)' },
            { transform: 'translate(-50%, -50%) translate3d(2px, 0, 0)' },
            { transform: 'translate(-50%, -50%) translate3d(0, 0, 0)' },
          ],
          { duration: 340, easing: 'ease-out' },
        );
      }
    }
  };

  const IconComp = TONE_DEFAULT_ICON[tone];
  const resolvedVariant =
    confirmVariant ?? (tone === 'destructive' ? 'destructive-soft' : 'default');
  const loadingBarTone = tone === 'info' ? 'primary' : tone;

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent
        ref={contentRef}
        size={size}
        loading={phase === 'loading'}
        loadingTone={loadingBarTone}
        onEscapeKeyDown={(e) => {
          if (phase === 'loading') e.preventDefault();
        }}
      >
        <AlertDialogBody>
          <AlertDialogMedia tone={phase === 'success' ? 'ok' : tone}>
            {phase === 'success' ? (
              <CheckCircle2 aria-hidden="true" />
            ) : (
              icon ?? <IconComp aria-hidden="true" />
            )}
          </AlertDialogMedia>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
            {errorText && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-crit-fg animate-fade-in">
                {errorText}
              </p>
            )}
          </AlertDialogHeader>
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={phase === 'loading' || phase === 'success'}>
            {cancelLabel ?? localeCtx?.t('ui.alertDialog.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={resolvedVariant}
            status={phase}
            loadingLabel={loadingLabel ?? localeCtx?.t('ui.alertDialog.processing')}
            successLabel={successLabel ?? localeCtx?.t('ui.alertDialog.completed')}
            onClick={(e) => void handleConfirm(e)}
          >
            {confirmLabel ?? localeCtx?.t('ui.alertDialog.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
