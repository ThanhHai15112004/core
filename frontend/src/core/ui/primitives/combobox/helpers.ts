import type React from 'react';

export interface ComboboxOption {
  value: string;
  label: string;
  description?: string;
  /** Nhóm tuỳ chọn để gom các mục theo tiêu đề (heading). */
  group?: string;
  /** Icon hoặc Avatar hiển thị ở đầu dòng tuỳ chọn. */
  leading?: React.ReactNode;
  keywords?: string[];
  disabled?: boolean;
}

export function groupComboboxOptions(options: readonly ComboboxOption[]) {
  const hasGroups = options.some((o) => Boolean(o.group));
  if (!hasGroups) return [{ heading: undefined, items: options }];
  const map = new Map<string, ComboboxOption[]>();
  for (const opt of options) {
    const key = opt.group ?? '';
    const arr = map.get(key) ?? [];
    arr.push(opt);
    map.set(key, arr);
  }
  return Array.from(map.entries()).map(([heading, items]) => ({
    heading: heading || undefined,
    items,
  }));
}
