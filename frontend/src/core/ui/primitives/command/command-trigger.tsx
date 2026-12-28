import type React from 'react';
import { useContext } from 'react';
import { Search } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';

export interface CommandTriggerButtonProps extends Omit<React.ComponentProps<'button'>, 'children'> {
  label?: React.ReactNode;
  /** Các phím tắt hiển thị dạng keycap nổi (mặc định `['⌘', 'K']`). */
  keys?: readonly string[];
}

/**
 * Nút mở bảng lệnh nhanh dạng viên thuốc nổi (`Search  [⌘][K]`).
 */
export function CommandTriggerButton({
  label,
  keys = ['⌘', 'K'],
  className,
  ...props
}: CommandTriggerButtonProps) {
  const localeCtx = useContext(LocaleContext);
  const text = label ?? localeCtx?.t('ui.action.search') ?? 'Search';

  return (
    <button
      type="button"
      data-slot="command-trigger-button"
      className={cn(
        'group/cmd-btn inline-flex h-11 min-w-44 cursor-pointer items-center justify-between gap-4 rounded-full border border-border bg-panel pr-2.5 pl-4 text-sm text-muted shadow-sm outline-none transition-[border-color,color,box-shadow,scale] duration-[var(--duration-fast)] hover:border-border-strong hover:text-fg hover:shadow-md active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-focus',
        className,
      )}
      {...props}
    >
      <span className="inline-flex items-center gap-2.5">
        <Search className="size-4 shrink-0 text-muted transition-colors group-hover/cmd-btn:text-fg" />
        <span className="font-normal">{text}</span>
      </span>
      <span className="inline-flex items-center gap-1">
        {keys.map((k, idx) => (
          <kbd
            key={idx}
            className="inline-flex min-w-7 items-center justify-center rounded-lg border border-border bg-panel-2/60 px-1.5 py-1 font-mono text-2xs font-medium text-fg-2 shadow-[0_1px_0_0_var(--ui-border-strong)]"
          >
            {k}
          </kbd>
        ))}
      </span>
    </button>
  );
}
