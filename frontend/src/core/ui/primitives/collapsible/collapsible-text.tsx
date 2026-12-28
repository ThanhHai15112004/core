import type React from 'react';
import { useContext, useState } from 'react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './collapsible';

export interface CollapsibleTextProps {
  /** Đoạn dẫn luôn hiển thị. */
  summary: React.ReactNode;
  /** Nội dung mở rộng mượt khi bấm "Xem thêm / Show more". */
  children: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  moreLabel?: React.ReactNode;
  lessLabel?: React.ReactNode;
  /** Bỏ khung viền card khi nhúng thẳng vào bố cục có sẵn. */
  bare?: boolean;
  className?: string;
}

/**
 * Khối văn bản thu gọn kèm liên kết gạch nét đứt (`Show more` ↔ `Show less`).
 */
export function CollapsibleText({
  summary,
  children,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  moreLabel,
  lessLabel,
  bare = false,
  className,
}: CollapsibleTextProps) {
  const localeCtx = useContext(LocaleContext);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isOpen = controlledOpen ?? uncontrolledOpen;

  const handleOpenChange = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  const showMoreText = moreLabel ?? localeCtx?.t('ui.collapsible.showMore') ?? 'Show more';
  const showLessText = lessLabel ?? localeCtx?.t('ui.collapsible.showLess') ?? 'Show less';

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={handleOpenChange}
      data-slot="collapsible-text"
      className={cn(
        !bare && 'rounded-2xl border border-border bg-panel px-5 py-4 shadow-sm',
        className,
      )}
    >
      <div className="text-sm leading-relaxed text-fg">{summary}</div>
      <CollapsibleContent>
        <div className="pt-1 text-sm leading-relaxed text-fg">{children}</div>
      </CollapsibleContent>
      <div className="mt-2.5 flex justify-end">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="cursor-pointer border-b border-dashed border-fg pb-0.5 text-xs font-semibold text-fg outline-none transition-colors hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-focus"
          >
            {isOpen ? showLessText : showMoreText}
          </button>
        </CollapsibleTrigger>
      </div>
    </Collapsible>
  );
}
