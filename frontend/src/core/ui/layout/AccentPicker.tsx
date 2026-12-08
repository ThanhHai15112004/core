import { useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { useLocale } from '../../i18n/index';
import { cn } from '../../lib/cn';
import { ADMIN_ACCENT_OPTIONS, type ThemeAccent } from '../../theme/index';
import { useTheme } from '../../theme/theme-context';
import { Button } from '../primitives/button';
import { Popover, PopoverContent, PopoverTrigger } from '../primitives/popover';
import { Hint } from '../primitives/tooltip';

/** Nút icon chọn bảng màu nhấn (Accent Preset) cho giao diện Admin. */
export function AccentPicker() {
  const { t } = useLocale();
  const { accent, setAccent } = useTheme();
  const [open, setOpen] = useState(false);

  const handleSelect = (next: ThemeAccent) => {
    setAccent(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint content={t('ui.theme.accent')}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="relative" aria-label={t('ui.theme.accent')}>
            <Palette />
            <span className="absolute right-1 bottom-1 size-1.5 rounded-full bg-primary ring-1 ring-panel" />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="end" className="w-auto p-2">
        <div className="flex items-center gap-2" role="radiogroup" aria-label={t('ui.theme.accent')}>
          {ADMIN_ACCENT_OPTIONS.map((option) => {
            const active = accent === option.id;
            const label = t(option.labelKey);
            return (
              <Hint key={option.id} content={label}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={label}
                  onClick={() => handleSelect(option.id)}
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full border border-border-strong transition-transform hover:scale-110',
                    option.swatchClass,
                    active && 'ring-2 ring-focus ring-offset-2 ring-offset-panel',
                  )}
                >
                  {active ? <Check className="size-3.5 text-primary-fg" /> : null}
                </button>
              </Hint>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
