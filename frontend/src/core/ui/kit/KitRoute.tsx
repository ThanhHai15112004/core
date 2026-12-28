import '@core/theme/theme.css';
import { useState } from 'react';
import { Paintbrush, RotateCcw } from 'lucide-react';
import { ThemeProvider, type ThemeSurface } from '@core/theme';
import { AccentPicker, LocaleToggle, ThemeToggle } from '@core/ui/layout';
import {
  Badge,
  Button,
  DirectionProvider,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Textarea,
  Toaster,
  ToggleGroup,
  ToggleGroupItem,
  TooltipProvider,
  toast,
} from '@core/ui/primitives';
import { KitPage } from './KitPage';

const SAMPLE_CSS_PLACEHOLDER = `/* Dán CSS tùy chỉnh hoặc ghi đè biến token để xem trực tiếp trên 66 component: */
/*
[data-surface='admin'] {
  --ui-primary: #4f46e5;
  --ui-primary-hover: #4338ca;
  --radius-bento: 18px;
}
*/`;

/** Trang Showcase duyệt trọn bộ 66 component `@core/ui` (chỉ bật ở môi trường DEV: `/ui-kit` và `/_kit`). */
export default function KitRoute() {
  const [surface, setSurface] = useState<ThemeSurface>('admin');
  const [dir, setDir] = useState<'ltr' | 'rtl'>('ltr');
  const [customCss, setCustomCss] = useState('');

  return (
    <ThemeProvider
      key={surface}
      surface={surface}
      defaultTheme={surface === 'admin' ? 'light' : 'dark'}
      storageKey={`core-kit-theme-${surface}`}
      accentStorageKey="core-kit-accent"
      defaultAccent="neutral"
    >
      <DirectionProvider dir={dir}>
        <TooltipProvider delayDuration={200}>
          {customCss.trim() && <style data-kit-live-css>{customCss}</style>}
          <div dir={dir} className="min-h-screen bg-bg text-fg">
            <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-panel/95 px-5 py-2.5 backdrop-blur-sm">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-sm font-bold tracking-tight text-fg">@core/ui Showcase</span>
                <Badge variant="soft" size="xs" className="font-mono tabular-nums">
                  66 UI
                </Badge>
                <ToggleGroup
                  type="single"
                  value={surface}
                  onValueChange={(v) => {
                    if (v === 'admin' || v === 'monitoring') setSurface(v);
                  }}
                >
                  <ToggleGroupItem value="admin">Admin</ToggleGroupItem>
                  <ToggleGroupItem value="monitoring">Monitoring</ToggleGroupItem>
                </ToggleGroup>
                <ToggleGroup
                  type="single"
                  value={dir}
                  onValueChange={(v) => {
                    if (v === 'ltr' || v === 'rtl') setDir(v);
                  }}
                >
                  <ToggleGroupItem value="ltr">LTR</ToggleGroupItem>
                  <ToggleGroupItem value="rtl">RTL</ToggleGroupItem>
                </ToggleGroup>
              </div>

              <div className="flex items-center gap-1.5">
                <Sheet>
                  <SheetTrigger asChild>
                    <Button variant={customCss.trim() ? 'default' : 'outline'} size="sm">
                      <Paintbrush />
                      <span>Live CSS</span>
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" width="md">
                    <SheetHeader>
                      <SheetTitle>Live CSS / Token Override</SheetTitle>
                      <SheetDescription>
                        Dán trực tiếp CSS hoặc biến --ui-* để thử ngay trên toàn bộ 66 component. Sau khi ưng ý, gửi đoạn CSS này cho mình áp dụng cố định vào theme.
                      </SheetDescription>
                    </SheetHeader>
                    <SheetBody className="space-y-3">
                      <Textarea
                        value={customCss}
                        onChange={(e) => setCustomCss(e.target.value)}
                        placeholder={SAMPLE_CSS_PLACEHOLDER}
                        className="min-h-72 font-mono text-xs"
                      />
                    </SheetBody>
                    <SheetFooter>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setCustomCss('');
                          toast.info('Reset custom CSS');
                        }}
                      >
                        <RotateCcw />
                        <span>Reset</span>
                      </Button>
                    </SheetFooter>
                  </SheetContent>
                </Sheet>

                {surface === 'admin' && <AccentPicker />}
                <LocaleToggle />
                <ThemeToggle />
              </div>
            </header>

            <main className="mx-auto max-w-[1520px] px-4 py-5 md:px-6">
              <KitPage />
            </main>
          </div>
          <Toaster />
        </TooltipProvider>
      </DirectionProvider>
    </ThemeProvider>
  );
}
