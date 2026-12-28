import {
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  Clock4,
  ScanSearch,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';

export const BADGE_STATUSES = [
  'pending',
  'failed',
  'success',
  'in_progress',
  'in_review',
  'expired',
  'submitted',
] as const;

export type BadgeStatus = (typeof BADGE_STATUSES)[number];
export type BadgePastel = 'mint' | 'sky' | 'amber' | 'orange' | 'rose' | 'violet' | 'neutral';

export const BADGE_PASTEL_CLASS: Record<BadgePastel, string> = {
  mint: 'border-transparent bg-pastel-mint-bg text-pastel-mint-fg',
  sky: 'border-transparent bg-pastel-sky-bg text-pastel-sky-fg',
  amber: 'border-transparent bg-pastel-amber-bg text-pastel-amber-fg',
  orange: 'border-transparent bg-pastel-orange-bg text-pastel-orange-fg',
  rose: 'border-transparent bg-pastel-rose-bg text-pastel-rose-fg',
  violet: 'border-transparent bg-pastel-violet-bg text-pastel-violet-fg',
  neutral: 'border-transparent bg-unknown-bg text-unknown-fg',
};

export interface BadgeStatusMeta {
  icon: LucideIcon;
  i18nKey: string;
  pastel: BadgePastel;
  borderClass: string;
  iconMotionClass?: string;
}

export const BADGE_STATUS_META: Record<BadgeStatus, BadgeStatusMeta> = {
  pending: {
    icon: TriangleAlert,
    i18nKey: 'ui.badge.pending',
    pastel: 'orange',
    borderClass: 'border-warn-border/60',
  },
  failed: {
    icon: CircleX,
    i18nKey: 'ui.badge.failed',
    pastel: 'rose',
    borderClass: 'border-crit-border/60',
  },
  success: {
    icon: CircleCheck,
    i18nKey: 'ui.badge.success',
    pastel: 'mint',
    borderClass: 'border-ok-border/60',
  },
  in_progress: {
    icon: CircleDashed,
    i18nKey: 'ui.badge.inProgress',
    pastel: 'sky',
    borderClass: 'border-info-border/60',
    iconMotionClass: 'animate-[spin_6s_linear_infinite] motion-reduce:animate-none',
  },
  in_review: {
    icon: ScanSearch,
    i18nKey: 'ui.badge.inReview',
    pastel: 'amber',
    borderClass: 'border-warn-border/60',
    iconMotionClass: 'animate-pulse motion-reduce:animate-none',
  },
  expired: {
    icon: Clock,
    i18nKey: 'ui.badge.expired',
    pastel: 'neutral',
    borderClass: 'border-unknown-border/60',
  },
  submitted: {
    icon: Clock4,
    i18nKey: 'ui.badge.submitted',
    pastel: 'violet',
    borderClass: 'border-border-strong/50',
  },
};
