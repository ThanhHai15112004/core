import React, { useEffect, useRef, useState } from 'react';
import { ContextMenu as ContextMenuPrimitive } from 'radix-ui';
import { Check, ChevronRight, Circle } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { Spinner } from '../spinner';

export const ContextMenu = ContextMenuPrimitive.Root;
export const ContextMenuTrigger = ContextMenuPrimitive.Trigger;
export const ContextMenuGroup = ContextMenuPrimitive.Group;
export const ContextMenuPortal = ContextMenuPrimitive.Portal;
export const ContextMenuSub = ContextMenuPrimitive.Sub;
export const ContextMenuRadioGroup = ContextMenuPrimitive.RadioGroup;

const CONTENT =
  'z-50 min-w-52 overflow-hidden rounded-2xl border border-border-strong/90 bg-panel/95 p-1.5 text-sm text-fg shadow-xl backdrop-blur-md data-[state=open]:animate-zoom-in data-[state=closed]:animate-zoom-out';

const ITEM =
  'group relative flex cursor-default select-none items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none transition-[background-color,color,scale] duration-150 ease-out active:scale-[0.985] data-[disabled]:pointer-events-none data-[highlighted]:bg-panel-2 data-[disabled]:opacity-40 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted';

export function ContextMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.SubTrigger> & { inset?: boolean }) {
  return (
    <ContextMenuPrimitive.SubTrigger
      data-slot="context-menu-sub-trigger"
      className={cn(ITEM, 'data-[state=open]:bg-panel-2', inset && 'pl-8', className)}
      {...props}
    >
      {children}
      <ChevronRight className="ml-auto size-3.5 text-muted/80 transition-[translate,color] duration-150 group-data-[highlighted]:translate-x-0.5 group-data-[state=open]:translate-x-0.5 group-data-[state=open]:text-fg" />
    </ContextMenuPrimitive.SubTrigger>
  );
}

export function ContextMenuSubContent({
  className,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.SubContent>) {
  return (
    <ContextMenuPrimitive.SubContent
      data-slot="context-menu-sub-content"
      sideOffset={6}
      className={cn(CONTENT, className)}
      {...props}
    />
  );
}

export function ContextMenuContent({
  className,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.Content>) {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Content data-slot="context-menu-content" className={cn(CONTENT, className)} {...props} />
    </ContextMenuPrimitive.Portal>
  );
}

export interface ContextMenuItemProps extends React.ComponentProps<typeof ContextMenuPrimitive.Item> {
  inset?: boolean;
  variant?: 'default' | 'destructive';
  /** Hiển thị trạng thái đang xử lý (spinner) ngay trên dòng menu. */
  loading?: boolean;
  /**
   * Hành động bất đồng bộ: giữ menu mở trong lúc chờ, tự đổi sang Spinner → dấu tích xanh
   * rồi phát tín hiệu hoàn tất mượt mà.
   */
  onAsyncSelect?: () => void | Promise<void>;
}

export function ContextMenuItem({
  className,
  inset,
  variant = 'default',
  loading = false,
  onAsyncSelect,
  onSelect,
  disabled,
  children,
  ...props
}: ContextMenuItemProps) {
  const [phase, setPhase] = useState<'idle' | 'loading' | 'done'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const isBusy = loading || phase === 'loading';

  const handleSelect: React.ComponentProps<typeof ContextMenuPrimitive.Item>['onSelect'] = (event) => {
    if (!onAsyncSelect) {
      onSelect?.(event);
      return;
    }
    event.preventDefault();
    if (isBusy) return;
    setPhase('loading');
    Promise.resolve(onAsyncSelect())
      .then(() => {
        setPhase('done');
        onSelect?.(event);
        timerRef.current = window.setTimeout(() => {
          setPhase('idle');
        }, 480);
      })
      .catch(() => {
        setPhase('idle');
      });
  };

  return (
    <ContextMenuPrimitive.Item
      data-slot="context-menu-item"
      data-variant={variant}
      data-state-phase={phase}
      disabled={disabled || isBusy}
      onSelect={handleSelect}
      className={cn(
        ITEM,
        inset && 'pl-8',
        variant === 'destructive' && 'text-crit-fg data-[highlighted]:bg-crit-bg/90 [&_svg]:text-crit-fg',
        phase === 'done' && 'text-ok-fg [&_svg]:text-ok-fg',
        className,
      )}
      {...props}
    >
      {children}
      {isBusy && (
        <span className="ml-auto inline-flex items-center pl-2" aria-hidden="true">
          <Spinner size="xs" />
        </span>
      )}
      {phase === 'done' && (
        <span className="ml-auto inline-flex items-center pl-2 text-ok-fg" aria-hidden="true">
          <Check className="size-3.5 animate-icon-pop" />
        </span>
      )}
    </ContextMenuPrimitive.Item>
  );
}

export function ContextMenuCheckboxItem({
  className,
  children,
  checked,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.CheckboxItem>) {
  return (
    <ContextMenuPrimitive.CheckboxItem
      data-slot="context-menu-checkbox-item"
      className={cn(ITEM, 'pl-8', className)}
      checked={checked}
      {...props}
    >
      <span className="pointer-events-none absolute left-2.5 flex size-4 items-center justify-center">
        <ContextMenuPrimitive.ItemIndicator>
          <Check className="size-3.5 animate-icon-pop text-fg" />
        </ContextMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </ContextMenuPrimitive.CheckboxItem>
  );
}

export function ContextMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.RadioItem>) {
  return (
    <ContextMenuPrimitive.RadioItem data-slot="context-menu-radio-item" className={cn(ITEM, 'pl-8', className)} {...props}>
      <span className="pointer-events-none absolute left-2.5 flex size-4 items-center justify-center">
        <ContextMenuPrimitive.ItemIndicator>
          <Circle className="size-2 animate-icon-pop fill-current text-fg" />
        </ContextMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </ContextMenuPrimitive.RadioItem>
  );
}

export function ContextMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.Label> & { inset?: boolean }) {
  return (
    <ContextMenuPrimitive.Label
      data-slot="context-menu-label"
      className={cn('px-3 py-1.5 text-2xs font-semibold uppercase tracking-wider text-muted', inset && 'pl-8', className)}
      {...props}
    />
  );
}

export function ContextMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.Separator>) {
  return <ContextMenuPrimitive.Separator data-slot="context-menu-separator" className={cn('mx-1.5 my-1.5 h-px bg-border/80', className)} {...props} />;
}

export function ContextMenuShortcut({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="context-menu-shortcut"
      className={cn(
        'ml-auto inline-flex items-center gap-0.5 pl-4 font-mono text-xs tracking-wider text-muted/85 [&_svg]:size-3.5 [&_svg]:text-muted/85',
        className,
      )}
      {...props}
    />
  );
}
