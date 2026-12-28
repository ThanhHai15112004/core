import type React from 'react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, type AccordionSize } from './accordion';

export interface InteractiveAccordionItem {
  id: string;
  number?: string;
  title: React.ReactNode;
  content: React.ReactNode;
  disabled?: boolean;
}

export interface InteractiveAccordionProps {
  items: readonly InteractiveAccordionItem[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  collapsible?: boolean;
  size?: AccordionSize;
  /** Tự động đánh số `01`, `02`… nếu từng mục không khai báo `number`. */
  autoNumber?: boolean;
  className?: string;
}

/**
 * Shorthand khai báo bằng mảng `items` dựng trực tiếp trên `<Accordion variant="interactive">` —
 * giữ 100% keyboard accessibility của Radix và GPU spring motion thống nhất toàn hệ thống.
 */
export function InteractiveAccordion({
  items,
  defaultValue,
  value,
  onValueChange,
  collapsible = true,
  size = 'lg',
  autoNumber = true,
  className,
}: InteractiveAccordionProps) {
  return (
    <Accordion
      type="single"
      variant="interactive"
      collapsible={collapsible}
      defaultValue={defaultValue}
      value={value}
      onValueChange={onValueChange}
      size={size}
      className={className}
    >
      {items.map((item, idx) => {
        const num = item.number ?? (autoNumber ? String(idx + 1).padStart(2, '0') : undefined);
        return (
          <AccordionItem key={item.id} value={item.id} disabled={item.disabled}>
            <AccordionTrigger number={num}>{item.title}</AccordionTrigger>
            <AccordionContent inset={num !== undefined}>{item.content}</AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}
