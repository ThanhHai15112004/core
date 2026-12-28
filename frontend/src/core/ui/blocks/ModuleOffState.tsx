import React from 'react';
import { PowerOff } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';

interface ModuleOffStateProps {
  /** Tên các module đang tắt; bỏ trống nếu không biết. */
  modules?: readonly string[];
  /** Nút đi tới nơi khác. */
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

/** Thông báo dùng chung khi phần này thuộc module đang tắt (không phải lỗi, cũng không phải hết dữ liệu). */
export function ModuleOffState({ modules = [], action, compact, className }: ModuleOffStateProps) {
  const { t } = useLocale();
  return (
    <div
      role="status"
      data-testid="module-off"
      className={cn('flex flex-col items-center justify-center gap-2 text-center', compact ? 'py-4' : 'py-10', className)}
    >
      <PowerOff className="size-6 text-faint" />
      <div className="text-sm font-medium text-fg">{t('ui.moduleOff.title')}</div>
      {modules.length > 0 && (
        <div className="max-w-md text-xs text-muted">{t('ui.moduleOff.modules', { modules: modules.join(', ') })}</div>
      )}
      <div className="max-w-md text-xs text-faint">{t('ui.moduleOff.hint')}</div>
      {action}
    </div>
  );
}
