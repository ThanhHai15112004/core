import type React from 'react';

export type CommandTone = 'orange' | 'sky' | 'violet' | 'mint' | 'rose' | 'amber' | 'neutral';

export const COMMAND_TONE_STYLES: Record<
  CommandTone,
  {
    hero: string;
    iconActive: string;
    iconColor: string;
    stripe: string;
    headerTint: string;
  }
> = {
  orange: {
    hero: 'from-pastel-orange-bg via-warn-bg to-pastel-amber-bg text-pastel-orange-fg',
    iconActive: 'border-warn-border/70 bg-pastel-orange-bg text-pastel-orange-fg',
    iconColor: 'text-pastel-orange-fg',
    stripe: 'bg-pastel-orange-fg',
    headerTint: 'from-pastel-orange-bg/65 via-transparent to-transparent',
  },
  sky: {
    hero: 'from-pastel-sky-bg via-info-bg to-accent-soft text-pastel-sky-fg',
    iconActive: 'border-info-border/70 bg-pastel-sky-bg text-pastel-sky-fg',
    iconColor: 'text-info-fg',
    stripe: 'bg-info',
    headerTint: 'from-pastel-sky-bg/65 via-transparent to-transparent',
  },
  violet: {
    hero: 'from-pastel-violet-bg via-accent-soft to-pastel-sky-bg text-pastel-violet-fg',
    iconActive: 'border-border-strong/60 bg-pastel-violet-bg text-pastel-violet-fg',
    iconColor: 'text-pastel-violet-fg',
    stripe: 'bg-swatch-violet',
    headerTint: 'from-pastel-violet-bg/65 via-transparent to-transparent',
  },
  mint: {
    hero: 'from-pastel-mint-bg via-ok-bg to-pastel-sky-bg text-pastel-mint-fg',
    iconActive: 'border-ok-border/70 bg-pastel-mint-bg text-pastel-mint-fg',
    iconColor: 'text-ok-fg',
    stripe: 'bg-ok',
    headerTint: 'from-pastel-mint-bg/65 via-transparent to-transparent',
  },
  rose: {
    hero: 'from-pastel-rose-bg via-crit-bg to-pastel-orange-bg text-pastel-rose-fg',
    iconActive: 'border-crit-border/70 bg-pastel-rose-bg text-pastel-rose-fg',
    iconColor: 'text-crit-fg',
    stripe: 'bg-crit',
    headerTint: 'from-pastel-rose-bg/65 via-transparent to-transparent',
  },
  amber: {
    hero: 'from-pastel-amber-bg via-warn-bg to-pastel-orange-bg text-pastel-amber-fg',
    iconActive: 'border-warn-border/70 bg-pastel-amber-bg text-pastel-amber-fg',
    iconColor: 'text-warn-fg',
    stripe: 'bg-warn',
    headerTint: 'from-pastel-amber-bg/65 via-transparent to-transparent',
  },
  neutral: {
    hero: 'from-panel-2 via-panel-3 to-panel-2 text-fg',
    iconActive: 'border-border-strong bg-panel-2 text-fg',
    iconColor: 'text-fg-2',
    stripe: 'bg-fg',
    headerTint: 'from-panel-2/70 via-transparent to-transparent',
  },
};

export interface SpotlightCommandMeta {
  label: string;
  value: string;
}

export interface SpotlightCommandItem {
  id: string;
  title: string;
  subtitle?: string;
  /** Mô tả chi tiết hiện trong khung Preview bên phải (layout="split"). */
  description?: string;
  /** Tên nhóm (vd. `GO TO`, `ACTIONS`). */
  group: string;
  /** Danh mục lọc nhanh cho chế độ `layout="categorized"` (vd. `Navigation`, `System`, `Utility`). */
  category?: string;
  /** Ghim lên khu vực Favorites ở chế độ `layout="categorized"`. */
  favorite?: boolean;
  icon?: React.ReactNode;
  tone?: CommandTone;
  shortcut?: string;
  meta?: readonly SpotlightCommandMeta[];
  keywords?: readonly string[];
  onSelect?: () => void;
}

export interface ActionCommandItem {
  id: string;
  title: string;
  /** Nguồn / model hiển thị mờ ngay cạnh tên lệnh (vd. `Operator`, `gpt-4o`). */
  source?: string;
  icon?: React.ReactNode;
  tone?: CommandTone;
  shortcut?: string;
  /** Phân loại bên phải (vd. `Agent`, `Command`, `Application`, `Active`). */
  kind?: string;
  keywords?: readonly string[];
  onSelect?: () => void;
}
