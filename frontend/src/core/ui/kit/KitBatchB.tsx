import { useRef, useState } from 'react';
import { Globe, Inbox, Layers, Search, Shield, Sparkles } from 'lucide-react';
import {
  Marker,
  Message,
  MessageList,
  MessageScroller,
  type MessageScrollerHandle,
} from '../blocks';
import {
  Badge,
  Button,
  DatePicker,
  DateRangePicker,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DirectionProvider,
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
  Kbd,
  KbdGroup,
  Label,
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  REGEXP_ONLY_DIGITS,
  toast,
  type DateRange,
} from '../primitives';
import { KIT_CATALOG, type KitCatalogItem } from './kit.catalog';
import { KitCard } from './KitCard';

const byId = (id: string): KitCatalogItem => KIT_CATALOG.find((c) => c.id === id)!;

export function KitBatchB({ visibleIds }: { visibleIds: Set<string> }) {
  const [date, setDate] = useState<Date | undefined>(() => new Date());
  const [dueDate, setDueDate] = useState<Date | undefined>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d;
  });
  const [range, setRange] = useState<DateRange | undefined>(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 6);
    return { from, to };
  });
  const [bookingRange, setBookingRange] = useState<DateRange | undefined>(undefined);
  const [localDir, setLocalDir] = useState<'ltr' | 'rtl'>('ltr');
  const [menuAuto, setMenuAuto] = useState(true);
  const [otp, setOtp] = useState('482910');
  const [page, setPage] = useState(2);
  const scrollerRef = useRef<MessageScrollerHandle>(null);
  const [streamMessages, setStreamMessages] = useState([
    { id: '1', role: 'system' as const, text: 'Connected to telemetry stream.' },
    { id: '2', role: 'user' as const, text: 'Show failed webhook jobs in the last 15m.' },
    { id: '3', role: 'assistant' as const, text: 'Found 2 retries pending on endpoint #44 (p95 310ms).' },
  ]);

  const show = (id: string) => visibleIds.has(id);

  return (
    <>
      {show('date-picker') && (
        <KitCard item={byId('date-picker')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Floating Pill Date Picker (matches 3 reference screenshots) + Split Calendar Field */}
            <div className="space-y-5 lg:col-span-6">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Floating Pill Date Picker (Live Day Icon)
                  </span>
                  <Badge pastel="sky" size="xs">
                    Floating Calendar
                  </Badge>
                </div>
                <div className="flex min-h-28 items-center justify-center rounded-2xl border border-border bg-panel-2/35 p-6">
                  <DatePicker
                    value={date}
                    onChange={setDate}
                    showTodayAction
                    onAsyncChange={async (next) => {
                      await new Promise((r) => window.setTimeout(r, 420));
                      if (next) toast.success(`Date updated: ${next.toDateString()}`);
                    }}
                  />
                </div>
                <p className="text-xs text-muted">
                  Nút viên thuốc nổi kèm icon lịch nhảy đúng số ngày đang chọn; khi chọn ngày khác, hôm nay vẫn giữ chữ đỏ nổi bật. Chọn ngày sẽ hiện hiệu ứng Spinner → dấu tích xanh.
                </p>
              </div>

              <div className="space-y-2.5 border-t border-border pt-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Form Field + #12 Split Calendar (Disable Past)
                </div>
                <Field>
                  <FieldLabel>Release Target Date</FieldLabel>
                  <DatePicker
                    variant="field"
                    calendarVariant="default"
                    disablePast
                    showTodayAction
                    value={dueDate}
                    onChange={setDueDate}
                    onAsyncChange={async (next) => {
                      await new Promise((r) => window.setTimeout(r, 450));
                      if (next) toast.info(`Scheduled release for ${next.toLocaleDateString()}`);
                    }}
                  />
                  <FieldDescription>
                    Kết hợp trực tiếp giao diện Month | Year và gạch ngang ngày quá khứ từ #12 Calendar.
                  </FieldDescription>
                </Field>
              </div>
            </div>

            {/* Right: Date Range Picker combining #12 RangeCalendar (2 months + Start/End/Duration summary + Presets) */}
            <div className="space-y-5 border-t border-border pt-5 lg:col-span-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Date Range Picker + #12 RangeCalendar
                  </span>
                  <Badge pastel="mint" size="xs">
                    Presets + Summary
                  </Badge>
                </div>
                <div className="flex min-h-28 items-center justify-center rounded-2xl border border-border bg-panel-2/35 p-6">
                  <DateRangePicker
                    value={range}
                    onChange={setRange}
                    showPresets
                    showSummary
                    onAsyncChange={async (next) => {
                      await new Promise((r) => window.setTimeout(r, 460));
                      if (next?.from) toast.success('Date range filter applied');
                    }}
                  />
                </div>
                <p className="text-xs text-muted">
                  Bấm để mở trọn bộ #12 RangeCalendar 2 tháng song song, thanh tóm tắt Start · End · Duration và các nút chọn nhanh (Hôm nay, 7 ngày qua, 30 ngày qua, Tháng này).
                </p>
              </div>

              <div className="space-y-2.5 border-t border-border pt-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Booking Window (Field · Disable Past · Apply Action)
                </div>
                <Field>
                  <FieldLabel>Maintenance Window</FieldLabel>
                  <DateRangePicker
                    variant="field"
                    disablePast
                    requireApply
                    showPresets={false}
                    value={bookingRange}
                    onChange={setBookingRange}
                    onAsyncChange={async (next) => {
                      await new Promise((r) => window.setTimeout(r, 450));
                      if (next?.from) toast.success('Maintenance window saved');
                    }}
                  />
                  <FieldDescription>
                    Chế độ xác nhận Apply giúp người dùng rà lại Start · End · Duration trước khi lưu.
                  </FieldDescription>
                </Field>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('dialog') && (
        <KitCard item={byId('dialog')}>
          <Dialog>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">Open Modal Dialog</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Edit Tenant Rate Limit</DialogTitle>
                <DialogDescription>Áp dụng ngay lập tức cho tất cả API client thuộc tenant này.</DialogDescription>
              </DialogHeader>
              <DialogBody className="space-y-3">
                <Field>
                  <FieldLabel htmlFor="dlg-rpm">Requests / minute</FieldLabel>
                  <Input id="dlg-rpm" defaultValue="1200" />
                </Field>
              </DialogBody>
              <DialogFooter>
                <Button size="sm" variant="outline">Cancel</Button>
                <Button size="sm" onClick={() => toast.success('Rate limit updated')}>Save</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </KitCard>
      )}

      {show('direction') && (
        <KitCard item={byId('direction')}>
          <div className="space-y-2.5">
            <div className="flex gap-2">
              <Button size="xs" variant={localDir === 'ltr' ? 'default' : 'outline'} onClick={() => setLocalDir('ltr')}>
                LTR
              </Button>
              <Button size="xs" variant={localDir === 'rtl' ? 'default' : 'outline'} onClick={() => setLocalDir('rtl')}>
                RTL
              </Button>
            </div>
            <DirectionProvider dir={localDir}>
              <div dir={localDir} className="rounded-lg border border-border bg-bg p-3 text-xs text-fg-2">
                Direction context active: <strong className="font-mono text-fg">{localDir.toUpperCase()}</strong>
              </div>
            </DirectionProvider>
          </div>
        </KitCard>
      )}

      {show('drawer') && (
        <KitCard item={byId('drawer')}>
          <div className="flex flex-wrap gap-2">
            <Drawer>
              <DrawerTrigger asChild>
                <Button size="sm" variant="secondary">Bottom Drawer (Vaul)</Button>
              </DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Quick Deployment Summary</DrawerTitle>
                  <DrawerDescription>Kéo xuống để đóng mượt trên cảm ứng và desktop.</DrawerDescription>
                </DrawerHeader>
                <DrawerBody className="text-sm text-fg-2">
                  Build #412 · 0 errors · 189 unit tests passing.
                </DrawerBody>
                <DrawerFooter>
                  <DrawerClose asChild>
                    <Button size="sm" variant="outline">Close</Button>
                  </DrawerClose>
                  <Button size="sm" onClick={() => toast.success('Deployed')}>Deploy</Button>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          </div>
        </KitCard>
      )}

      {show('dropdown-menu') && (
        <KitCard item={byId('dropdown-menu')}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline">Open Dropdown Menu</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Workspace</DropdownMenuLabel>
              <DropdownMenuCheckboxItem checked={menuAuto} onCheckedChange={(v) => setMenuAuto(Boolean(v))}>
                Auto-refresh
              </DropdownMenuCheckboxItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Export as…</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem>CSV</DropdownMenuItem>
                  <DropdownMenuItem>JSON</DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem>Duplicate <DropdownMenuShortcut>⌘D</DropdownMenuShortcut></DropdownMenuItem>
              <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </KitCard>
      )}

      {show('empty') && (
        <KitCard item={byId('empty')}>
          <Empty className="p-5">
            <EmptyHeader>
              <EmptyMedia><Inbox /></EmptyMedia>
              <EmptyTitle>No inbound providers</EmptyTitle>
              <EmptyDescription>Add a webhook provider to verify signed inbound payloads.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="xs">Add Provider</Button>
            </EmptyContent>
          </Empty>
        </KitCard>
      )}

      {show('field') && (
        <KitCard item={byId('field')}>
          <Field>
            <FieldLabel htmlFor="field-slug">Tenant Slug</FieldLabel>
            <Input id="field-slug" defaultValue="acme-corp" aria-invalid />
            <FieldDescription>Chỉ gồm chữ thường, số và dấu gạch ngang.</FieldDescription>
            <FieldError errors={[{ message: 'Slug already exists in production.' }]} />
          </Field>
        </KitCard>
      )}

      {show('hover-card') && (
        <KitCard item={byId('hover-card')}>
          <HoverCard>
            <HoverCardTrigger asChild>
              <Button variant="link" size="sm">@core/ui-system</Button>
            </HoverCardTrigger>
            <HoverCardContent>
              <div className="flex items-start gap-2.5">
                <Shield className="mt-0.5 size-4 text-primary" />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-fg">Core Chassis UI</div>
                  <p className="text-xs text-muted">66 unified components with GPU-only transitions.</p>
                </div>
              </div>
            </HoverCardContent>
          </HoverCard>
        </KitCard>
      )}

      {show('input') && (
        <KitCard item={byId('input')}>
          <div className="space-y-2">
            <Input placeholder="Default input…" />
            <Input aria-invalid placeholder="Invalid state…" defaultValue="bad-input" />
            <Input disabled placeholder="Disabled input…" />
          </div>
        </KitCard>
      )}

      {show('input-group') && (
        <KitCard item={byId('input-group')}>
          <div className="space-y-2">
            <InputGroup>
              <InputGroupAddon align="inline-start"><Search /></InputGroupAddon>
              <InputGroupInput placeholder="Filter events…" />
              <InputGroupAddon align="inline-end">
                <InputGroupButton>Apply</InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            <InputGroup>
              <InputGroupAddon align="inline-start">
                <InputGroupText><Globe />https://</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput placeholder="api.core" />
              <InputGroupAddon align="inline-end"><InputGroupText>.vn</InputGroupText></InputGroupAddon>
            </InputGroup>
          </div>
        </KitCard>
      )}

      {show('input-otp') && (
        <KitCard item={byId('input-otp')}>
          <InputOTP maxLength={6} value={otp} onChange={setOtp} pattern={REGEXP_ONLY_DIGITS}>
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
            </InputOTPGroup>
            <InputOTPSeparator />
            <InputOTPGroup>
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </KitCard>
      )}

      {show('item') && (
        <KitCard item={byId('item')}>
          <ItemGroup>
            <Item variant="outline" size="sm">
              <ItemMedia variant="icon"><Layers /></ItemMedia>
              <ItemContent>
                <ItemTitle>Outbox Dispatcher</ItemTitle>
                <ItemDescription>Processing 120 events/sec cleanly.</ItemDescription>
              </ItemContent>
              <ItemActions><Badge tone="ok" size="xs">Live</Badge></ItemActions>
            </Item>
            <ItemSeparator />
            <Item variant="muted" size="sm">
              <ItemMedia variant="icon"><Sparkles /></ItemMedia>
              <ItemContent>
                <ItemTitle>Search Indexer</ItemTitle>
                <ItemDescription>Last sync 2m ago.</ItemDescription>
              </ItemContent>
            </Item>
          </ItemGroup>
        </KitCard>
      )}

      {show('kbd') && (
        <KitCard item={byId('kbd')}>
          <div className="flex flex-wrap items-center gap-3">
            <Kbd>Esc</Kbd>
            <KbdGroup><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdGroup>
            <KbdGroup><Kbd>⌘</Kbd><Kbd>Shift</Kbd><Kbd>P</Kbd></KbdGroup>
          </div>
        </KitCard>
      )}

      {show('label') && (
        <KitCard item={byId('label')}>
          <div className="space-y-1.5">
            <Label htmlFor="lbl-demo">API Key Identifier</Label>
            <Input id="lbl-demo" placeholder="sk_live_..." />
          </div>
        </KitCard>
      )}

      {show('marker') && (
        <KitCard item={byId('marker')}>
          <div className="flex flex-wrap items-center gap-2">
            <Marker variant="dot" tone="ok" pulse>Realtime</Marker>
            <Marker variant="dot" tone="warn">Degraded</Marker>
            <Marker variant="pill" pastel="mint">Approved</Marker>
            <Marker variant="pill" pastel="violet">AI Citation</Marker>
            <Marker variant="pin" index={1} pastel="sky" />
            <Marker variant="pin" index={2} pastel="amber" />
            <Marker variant="pin" index={3} pastel="rose" />
            <Marker variant="line" tone="info">Deploy v2.5</Marker>
          </div>
        </KitCard>
      )}

      {show('menubar') && (
        <KitCard item={byId('menubar')}>
          <Menubar>
            <MenubarMenu>
              <MenubarTrigger>File</MenubarTrigger>
              <MenubarContent>
                <MenubarItem>New Policy <MenubarShortcut>⌘N</MenubarShortcut></MenubarItem>
                <MenubarSeparator />
                <MenubarItem>Export Config</MenubarItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>Edit</MenubarTrigger>
              <MenubarContent>
                <MenubarItem>Undo <MenubarShortcut>⌘Z</MenubarShortcut></MenubarItem>
                <MenubarItem>Redo <MenubarShortcut>⇧⌘Z</MenubarShortcut></MenubarItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>View</MenubarTrigger>
              <MenubarContent>
                <MenubarItem>Compact Density</MenubarItem>
              </MenubarContent>
            </MenubarMenu>
          </Menubar>
        </KitCard>
      )}

      {show('message') && (
        <KitCard item={byId('message')}>
          <MessageList>
            <Message role="user" author="Thanh Hai" copyText="Check MFA coverage">
              Kiểm tra tỉ lệ bật MFA của nhóm quản trị viên.
            </Message>
            <Message
              role="assistant"
              author="Core AI"
              copyText="94.2% admins have MFA enabled."
              attachments={[{ id: 'm-f1', name: 'mfa-report.csv', sizeBytes: 24_576, mimeType: 'text/csv' }]}
            >
              Hiện 94.2% tài khoản quản trị đã kích hoạt MFA (chỉ còn 2 tài khoản chưa bật).
            </Message>
          </MessageList>
        </KitCard>
      )}

      {show('message-scroller') && (
        <KitCard item={byId('message-scroller')}>
          <div className="flex h-60 flex-col overflow-hidden rounded-xl border border-border bg-bg">
            <MessageScroller ref={scrollerRef}>
              {streamMessages.map((m) => (
                <Message key={m.id} role={m.role} copyText={m.text}>
                  {m.text}
                </Message>
              ))}
            </MessageScroller>
            <div className="flex items-center justify-between border-t border-border bg-panel px-3 py-2">
              <Button
                size="xs"
                variant="outline"
                onClick={() =>
                  setStreamMessages((prev) => [
                    ...prev,
                    {
                      id: String(prev.length + 1),
                      role: prev.length % 2 === 0 ? 'user' : 'assistant',
                      text: `Streamed message #${prev.length + 1} — cuộn lên trên sẽ hiện nút nhảy xuống đáy.`,
                    },
                  ])
                }
              >
                + Append Message
              </Button>
              <Button size="xs" variant="ghost" onClick={() => scrollerRef.current?.scrollToBottom()}>
                Scroll Bottom
              </Button>
            </div>
          </div>
        </KitCard>
      )}

      {show('native-select') && (
        <KitCard item={byId('native-select')}>
          <NativeSelect defaultValue="asia-hcm">
            <NativeSelectOptGroup label="Asia">
              <NativeSelectOption value="asia-hcm">Asia/Ho_Chi_Minh (UTC+7)</NativeSelectOption>
              <NativeSelectOption value="asia-sg">Asia/Singapore (UTC+8)</NativeSelectOption>
            </NativeSelectOptGroup>
            <NativeSelectOptGroup label="Global">
              <NativeSelectOption value="utc">UTC (Coordinated Universal Time)</NativeSelectOption>
            </NativeSelectOptGroup>
          </NativeSelect>
        </KitCard>
      )}

      {show('navigation-menu') && (
        <KitCard item={byId('navigation-menu')}>
          <NavigationMenu>
            <NavigationMenuList>
              <NavigationMenuItem>
                <NavigationMenuTrigger>Platform</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <div className="grid w-64 gap-1 p-1">
                    <NavigationMenuLink href="#kit-navigation-menu">
                      <span className="text-xs font-semibold text-fg">Identity & SSO</span>
                      <span className="text-2xs text-muted">OAuth2, SAML, SCIM provisioning</span>
                    </NavigationMenuLink>
                    <NavigationMenuLink href="#kit-navigation-menu">
                      <span className="text-xs font-semibold text-fg">Audit & Compliance</span>
                      <span className="text-2xs text-muted">Immutable trail & DSAR exports</span>
                    </NavigationMenuLink>
                  </div>
                </NavigationMenuContent>
              </NavigationMenuItem>
              <NavigationMenuItem>
                <NavigationMenuLink href="#kit-navigation-menu" className="px-3 py-2 text-xs font-medium">
                  Docs
                </NavigationMenuLink>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>
        </KitCard>
      )}

      {show('pagination') && (
        <KitCard item={byId('pagination')}>
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} />
              </PaginationItem>
              {[1, 2, 3, 4].map((n) => (
                <PaginationItem key={n}>
                  <PaginationLink isActive={page === n} onClick={() => setPage(n)}>
                    {n}
                  </PaginationLink>
                </PaginationItem>
              ))}
              <PaginationItem><PaginationEllipsis /></PaginationItem>
              <PaginationItem>
                <PaginationNext disabled={page >= 4} onClick={() => setPage((p) => Math.min(4, p + 1))} />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </KitCard>
      )}

      {show('popover') && (
        <KitCard item={byId('popover')}>
          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline">Open Popover</Button>
            </PopoverTrigger>
            <PopoverContent>
              <PopoverHeader>
                <PopoverTitle>Cache Threshold</PopoverTitle>
                <PopoverDescription>Alert triggers when hit ratio drops below target.</PopoverDescription>
              </PopoverHeader>
              <Input defaultValue="85%" />
            </PopoverContent>
          </Popover>
        </KitCard>
      )}
    </>
  );
}
