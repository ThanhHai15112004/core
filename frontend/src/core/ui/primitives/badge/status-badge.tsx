import type React from 'react';
import { useContext } from 'react';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { BADGE_PASTEL_CLASS, BADGE_STATUS_META, type BadgeStatus } from './status';
import { badgeVariants } from '../variants';

export interface StatusBadgeProps extends Omit<React.ComponentProps<'span'>, 'children'> {
  status: BadgeStatus;
  size?: NonNullable<VariantProps<typeof badgeVariants>['size']>;
  /** Dáng bo góc: `'rounded'` (như capsule mềm `rounded-xl`) hoặc `'pill'` (`rounded-full`). */
  shape?: 'rounded' | 'pill';
  /** Thêm viền mỏng theo tông trạng thái (hữu ích trên nền cùng sắc). */
  bordered?: boolean;
  /** Bật animation tinh tế cho icon trạng thái (`in_progress` xoay chậm, `in_review` nhịp nhẹ). */
  animated?: boolean;
  /** Bật phản hồi nâng nhẹ bằng GPU khi hover (dùng cho badge có thể bấm lọc/chuyển trạng thái). */
  interactive?: boolean;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Badge trạng thái quy trình chuẩn hoá (Pending · Failed · Success · In progress · In review · Expired · Submitted)
 * với bảng màu pastel dịu, icon tự đồng bộ và animation GPU nhẹ (tôn trọng `prefers-reduced-motion`).
 */
export function StatusBadge({
  status,
  size = 'md',
  shape = 'rounded',
  bordered = false,
  animated = true,
  interactive = false,
  icon,
  children,
  className,
  ...props
}: StatusBadgeProps) {
  const localeCtx = useContext(LocaleContext);
  const meta = BADGE_STATUS_META[status];
  const Icon = meta.icon;
  const label = children ?? localeCtx?.t(meta.i18nKey) ?? status;

  return (
    <span
      data-slot="status-badge"
      data-status={status}
      className={cn(
        badgeVariants({ variant: 'pastel', size }),
        BADGE_PASTEL_CLASS[meta.pastel],
        shape === 'rounded' ? 'rounded-xl' : 'rounded-full',
        bordered && meta.borderClass,
        interactive &&
          'cursor-pointer select-none ease-[var(--ease-spring)] hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98]',
        className,
      )}
      {...props}
    >
      <span key={status} className="inline-flex shrink-0 items-center justify-center animate-icon-pop">
        {icon ?? <Icon className={cn(animated && meta.iconMotionClass)} aria-hidden="true" />}
      </span>
      <span>{label}</span>
    </span>
  );
}
