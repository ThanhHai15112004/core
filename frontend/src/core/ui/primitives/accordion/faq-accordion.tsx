import type React from 'react';
import { cn } from '../../../lib/cn';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, type AccordionSize } from './accordion';

export interface FaqAccordionItem {
  id: string;
  question: React.ReactNode;
  answer: React.ReactNode;
  disabled?: boolean;
}

export interface FaqAccordionProps {
  eyebrow?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
  items: readonly FaqAccordionItem[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  collapsible?: boolean;
  size?: AccordionSize;
  alignHeader?: 'center' | 'left';
  className?: string;
}

/**
 * FAQ Accordion tối giản (Help Scout / Slite style) —
 * tiêu đề căn giữa tuỳ chọn, câu hỏi đậm rõ, mũi tên `ChevronDown` xoay spring `180°`.
 */
export function FaqAccordion({
  eyebrow,
  title,
  description,
  items,
  defaultValue,
  value,
  onValueChange,
  collapsible = true,
  size = 'lg',
  alignHeader = 'center',
  className,
}: FaqAccordionProps) {
  const hasHeader = Boolean(eyebrow || title || description);

  return (
    <div data-slot="faq-accordion" className={cn('mx-auto w-full max-w-2xl', className)}>
      {hasHeader && (
        <div
          className={cn(
            'mb-6 space-y-2',
            alignHeader === 'center' ? 'text-center' : 'text-left',
          )}
        >
          {eyebrow && (
            <div className="text-xs font-medium uppercase tracking-widest text-muted">{eyebrow}</div>
          )}
          {title && (
            <h2 className="text-xl font-semibold tracking-tight text-fg sm:text-2xl">{title}</h2>
          )}
          {description && <p className="text-sm leading-relaxed text-muted">{description}</p>}
        </div>
      )}

      <Accordion
        type="single"
        variant="faq"
        collapsible={collapsible}
        defaultValue={defaultValue}
        value={value}
        onValueChange={onValueChange}
        size={size}
      >
        {items.map((item) => (
          <AccordionItem key={item.id} value={item.id} disabled={item.disabled}>
            <AccordionTrigger>{item.question}</AccordionTrigger>
            <AccordionContent>{item.answer}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
