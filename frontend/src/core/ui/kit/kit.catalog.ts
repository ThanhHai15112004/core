export type KitCategory =
  | 'Primitives'
  | 'Form'
  | 'Overlay'
  | 'Navigation'
  | 'Layout'
  | 'Data & Chart'
  | 'AI & Chat';

export type KitScope = 'core' | 'extras';
export type KitScopeFilter = KitScope | 'all';

export interface KitCatalogItem {
  num: string;
  id: string;
  name: string;
  category: KitCategory;
  /** `'core'` = 58 component UI Kit phổ thông; `'extras'` = 8 block AI/Chat & tiện ích đặc thù. */
  scope: KitScope;
  importHint: string;
  wide?: boolean;
  /** Đánh dấu các component đã được thiết kế & tinh chỉnh theo yêu cầu. */
  polished?: boolean;
}

export const KIT_CATEGORIES: readonly KitCategory[] = [
  'Primitives',
  'Form',
  'Overlay',
  'Navigation',
  'Layout',
  'Data & Chart',
  'AI & Chat',
];

export const KIT_CATALOG: readonly KitCatalogItem[] = [
  { num: '01', id: 'accordion', name: 'Accordion', category: 'Primitives', scope: 'core', importHint: 'Accordion, InteractiveAccordion, FaqAccordion, AccordionItem, AccordionTrigger, AccordionContent', wide: true, polished: true },
  { num: '02', id: 'alert', name: 'Alert', category: 'Primitives', scope: 'core', importHint: 'Alert, ResolvingAlertBanner, AlertTitle, AlertDescription, AlertAction', wide: true, polished: true },
  { num: '03', id: 'alert-dialog', name: 'Alert Dialog', category: 'Overlay', scope: 'core', importHint: 'AlertDialog, AsyncAlertDialog, AlertDialogContent, AlertDialogBody, AlertDialogMedia, AlertDialogAction', polished: true },
  { num: '04', id: 'aspect-ratio', name: 'Aspect Ratio', category: 'Layout', scope: 'core', importHint: 'AspectRatio, AspectRatioFrame, AspectRatioSelector, ASPECT_RATIO_PRESETS', wide: true, polished: true },
  { num: '05', id: 'attachment', name: 'Attachment', category: 'AI & Chat', scope: 'extras', importHint: 'Attachment, AttachmentList, AttachmentDropzone, AttachmentPhotoGrid, AttachmentPreviewDialog', wide: true, polished: true },
  { num: '06', id: 'avatar', name: 'Avatar', category: 'Primitives', scope: 'core', importHint: 'Avatar, AvatarImage, AvatarFallback, AvatarBadge, AvatarGroup, AvatarGroupCount, AvatarStack', wide: true, polished: true },
  { num: '07', id: 'badge', name: 'Badge', category: 'Primitives', scope: 'core', importHint: 'Badge, StatusBadge, BADGE_STATUSES', wide: true, polished: true },
  { num: '08', id: 'breadcrumb', name: 'Breadcrumb', category: 'Navigation', scope: 'core', importHint: 'Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator, BreadcrumbEllipsis', wide: true, polished: true },
  { num: '09', id: 'bubble', name: 'Bubble', category: 'AI & Chat', scope: 'extras', importHint: 'Bubble, BubbleHeader, BubbleContent, BubbleFooter, VoiceMessageBubble', wide: true, polished: true },
  { num: '10', id: 'button', name: 'Button', category: 'Primitives', scope: 'core', importHint: 'Button, SendButton, buttonVariants', wide: true, polished: true },
  { num: '11', id: 'button-group', name: 'Button Group', category: 'Primitives', scope: 'core', importHint: 'ButtonGroup, ButtonGroupText, ButtonGroupSeparator, ActionButtonGroup', wide: true, polished: true },
  { num: '12', id: 'calendar', name: 'Calendar', category: 'Form', scope: 'core', importHint: 'Calendar, RangeCalendar, EventCalendar, type CalendarEventItem', wide: true, polished: true },
  { num: '13', id: 'card', name: 'Card', category: 'Layout', scope: 'core', importHint: 'Card, CardHeader, CardTitle, CardDescription, CardAction, CardMedia, CardIcon, CardContent, CardDivider, CardFooter', wide: true, polished: true },
  { num: '14', id: 'carousel', name: 'Carousel', category: 'Layout', scope: 'core', importHint: 'Carousel, CarouselContent, CarouselItem, CarouselPrevious, CarouselNext, CarouselDots' },
  { num: '15', id: 'chart', name: 'Chart', category: 'Data & Chart', scope: 'core', importHint: 'DonutChart, InteractiveBarChart, AreaLineChart, StackedColumnChart, BarRaceChart, TimeSeriesChart, DonutGauge, Sparkline, BarList, EChart', wide: true, polished: true },
  { num: '16', id: 'checkbox', name: 'Checkbox', category: 'Form', scope: 'core', importHint: 'Checkbox, CheckboxCard, type CheckedState', wide: true, polished: true },
  { num: '17', id: 'code-block', name: 'Code Block', category: 'Data & Chart', scope: 'core', importHint: 'CodeBlock', wide: true },
  { num: '18', id: 'collapsible', name: 'Collapsible', category: 'Primitives', scope: 'core', importHint: 'Collapsible, CollapsibleTrigger, CollapsibleContent, CollapsibleTree, CollapsibleText', wide: true, polished: true },
  { num: '19', id: 'combobox', name: 'Combobox', category: 'Form', scope: 'core', importHint: 'Combobox, MultiCombobox, type ComboboxOption', wide: true, polished: true },
  { num: '20', id: 'command', name: 'Command', category: 'Overlay', scope: 'core', importHint: 'Command, CommandDialog, CommandTriggerButton, CommandSpotlight, ActionSearchBar', wide: true, polished: true },
  { num: '21', id: 'context-menu', name: 'Context Menu', category: 'Overlay', scope: 'core', importHint: 'ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuSub, SafeConeContextMenu', wide: true, polished: true },
  { num: '22', id: 'data-table', name: 'Data Table', category: 'Data & Chart', scope: 'core', importHint: 'DataTable, DataTableToolbar, DataTablePagination, type ColumnDef, type DataTableProps', wide: true, polished: true },
  { num: '23', id: 'date-picker', name: 'Date Picker', category: 'Form', scope: 'core', importHint: 'DatePicker, DateRangePicker, CalendarDayIcon, buildDateRangePresets', wide: true, polished: true },
  { num: '24', id: 'dialog', name: 'Dialog', category: 'Overlay', scope: 'core', importHint: 'Dialog, DialogTrigger, DialogContent, DialogHeader, DialogBody, DialogFooter' },
  { num: '25', id: 'direction', name: 'Direction', category: 'Layout', scope: 'extras', importHint: 'DirectionProvider, useDirection' },
  { num: '26', id: 'drawer', name: 'Drawer', category: 'Overlay', scope: 'core', importHint: 'Drawer, DrawerTrigger, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter' },
  { num: '27', id: 'dropdown-menu', name: 'Dropdown Menu', category: 'Overlay', scope: 'core', importHint: 'DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem' },
  { num: '28', id: 'empty', name: 'Empty', category: 'Primitives', scope: 'core', importHint: 'Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent' },
  { num: '29', id: 'field', name: 'Field', category: 'Form', scope: 'core', importHint: 'Field, FieldLabel, FieldDescription, FieldError, FieldSet, FieldGroup' },
  { num: '30', id: 'hover-card', name: 'Hover Card', category: 'Overlay', scope: 'core', importHint: 'HoverCard, HoverCardTrigger, HoverCardContent' },
  { num: '31', id: 'input', name: 'Input', category: 'Form', scope: 'core', importHint: 'Input' },
  { num: '32', id: 'input-group', name: 'Input Group', category: 'Form', scope: 'core', importHint: 'InputGroup, InputGroupAddon, InputGroupInput, InputGroupButton, InputGroupText' },
  { num: '33', id: 'input-otp', name: 'Input OTP', category: 'Form', scope: 'core', importHint: 'InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator' },
  { num: '34', id: 'item', name: 'Item', category: 'Primitives', scope: 'core', importHint: 'Item, ItemGroup, ItemMedia, ItemContent, ItemTitle, ItemDescription, ItemActions' },
  { num: '35', id: 'kbd', name: 'Kbd', category: 'Primitives', scope: 'core', importHint: 'Kbd, KbdGroup' },
  { num: '36', id: 'label', name: 'Label', category: 'Form', scope: 'core', importHint: 'Label' },
  { num: '37', id: 'marker', name: 'Marker', category: 'AI & Chat', scope: 'extras', importHint: 'Marker' },
  { num: '38', id: 'menubar', name: 'Menubar', category: 'Navigation', scope: 'core', importHint: 'Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem' },
  { num: '39', id: 'message', name: 'Message', category: 'AI & Chat', scope: 'extras', importHint: 'Message, MessageList', wide: true },
  { num: '40', id: 'message-scroller', name: 'Message Scroller', category: 'AI & Chat', scope: 'extras', importHint: 'MessageScroller', wide: true },
  { num: '41', id: 'native-select', name: 'Native Select', category: 'Form', scope: 'core', importHint: 'NativeSelect, NativeSelectOption, NativeSelectOptGroup' },
  { num: '42', id: 'navigation-menu', name: 'Navigation Menu', category: 'Navigation', scope: 'core', importHint: 'NavigationMenu, NavigationMenuList, NavigationMenuTrigger, NavigationMenuContent' },
  { num: '43', id: 'pagination', name: 'Pagination', category: 'Navigation', scope: 'core', importHint: 'Pagination, PaginationContent, PaginationLink, PaginationPrevious, PaginationNext' },
  { num: '44', id: 'popover', name: 'Popover', category: 'Overlay', scope: 'core', importHint: 'Popover, PopoverTrigger, PopoverContent, PopoverHeader, PopoverTitle' },
  { num: '45', id: 'progress', name: 'Progress', category: 'Primitives', scope: 'core', importHint: 'Progress' },
  { num: '46', id: 'questionnaire', name: 'Questionnaire', category: 'AI & Chat', scope: 'extras', importHint: 'Questionnaire', wide: true },
  { num: '47', id: 'radio-group', name: 'Radio Group', category: 'Form', scope: 'core', importHint: 'RadioGroup, RadioGroupItem' },
  { num: '48', id: 'resizable', name: 'Resizable', category: 'Layout', scope: 'core', importHint: 'ResizablePanelGroup, ResizablePanel, ResizableHandle', wide: true },
  { num: '49', id: 'scroll-area', name: 'Scroll Area', category: 'Layout', scope: 'core', importHint: 'ScrollArea, ScrollBar' },
  { num: '50', id: 'select', name: 'Select', category: 'Form', scope: 'core', importHint: 'Select, SelectTrigger, SelectValue, SelectContent, SelectItem' },
  { num: '51', id: 'separator', name: 'Separator', category: 'Layout', scope: 'core', importHint: 'Separator' },
  { num: '52', id: 'sheet', name: 'Sheet', category: 'Overlay', scope: 'core', importHint: 'Sheet, SheetTrigger, SheetContent, SheetHeader, SheetBody, SheetFooter' },
  { num: '53', id: 'sidebar', name: 'Sidebar', category: 'Navigation', scope: 'core', importHint: 'Sidebar, AppShell', wide: true },
  { num: '54', id: 'skeleton', name: 'Skeleton', category: 'Primitives', scope: 'core', importHint: 'Skeleton' },
  { num: '55', id: 'slider', name: 'Slider', category: 'Form', scope: 'core', importHint: 'Slider' },
  { num: '56', id: 'spinner', name: 'Spinner', category: 'Primitives', scope: 'core', importHint: 'Spinner' },
  { num: '57', id: 'switch', name: 'Switch', category: 'Form', scope: 'core', importHint: 'Switch' },
  { num: '58', id: 'table', name: 'Table', category: 'Data & Chart', scope: 'core', importHint: 'Table, TableHeader, TableBody, TableRow, TableHead, TableCell', wide: true },
  { num: '59', id: 'tabs', name: 'Tabs', category: 'Navigation', scope: 'core', importHint: 'Tabs, TabsList, TabsTrigger, TabsContent' },
  { num: '60', id: 'textarea', name: 'Textarea', category: 'Form', scope: 'core', importHint: 'Textarea' },
  { num: '61', id: 'toast', name: 'Toast', category: 'Overlay', scope: 'core', importHint: 'Toaster, toast' },
  { num: '62', id: 'toggle', name: 'Toggle', category: 'Primitives', scope: 'core', importHint: 'Toggle' },
  { num: '63', id: 'toggle-group', name: 'Toggle Group', category: 'Primitives', scope: 'core', importHint: 'ToggleGroup, ToggleGroupItem' },
  { num: '64', id: 'tooltip', name: 'Tooltip', category: 'Overlay', scope: 'core', importHint: 'Tooltip, TooltipTrigger, TooltipContent, Hint' },
  { num: '65', id: 'trace', name: 'Trace', category: 'AI & Chat', scope: 'extras', importHint: 'Trace', wide: true },
  { num: '66', id: 'typography', name: 'Typography', category: 'Primitives', scope: 'core', importHint: 'TypographyH1..H4, TypographyP, TypographyLead, TypographyInlineCode, TypographyNumeric', wide: true },
];

function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function scoreCatalogMatch(item: KitCatalogItem, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  // Khớp chính xác số thứ tự khi gõ số (#16 hoặc 16 → chỉ khớp #16, không dính #01/#61)
  if (/^#?\d+$/.test(q)) {
    const targetNum = Number(q.replace(/^#/, ''));
    return Number(item.num) === targetNum ? 100 : 0;
  }

  const normQ = normalizeSearchText(q);
  const normName = normalizeSearchText(item.name);
  const normId = normalizeSearchText(item.id);
  const compactQ = normQ.replace(/\s+/g, '');
  const compactName = normName.replace(/\s+/g, '');

  if (normName === normQ || normId === normQ || compactName === compactQ) return 100;
  if (normName.startsWith(normQ) || compactName.startsWith(compactQ)) return 80;

  const words = normName.split(' ');
  if (words.some((w) => w.startsWith(normQ))) return 60;

  if (normName.includes(normQ) || compactName.includes(compactQ)) return 40;
  return 0;
}

/**
 * Lọc danh sách component `/ui-kit` chuẩn xác:
 * - Gõ số (`16` hoặc `#16`): chỉ trả đúng component mang số đó.
 * - Gõ chữ: chỉ khớp tên component (`name`/`id`) và sắp xếp theo độ chính xác (không bắt nhầm `importHint` hay `category`).
 */
export function filterKitCatalog(
  items: readonly KitCatalogItem[],
  options: {
    query: string;
    scope: KitScopeFilter;
    category: KitCategory | 'All';
  },
): KitCatalogItem[] {
  const scoped = items.filter((item) => {
    if (options.scope !== 'all' && item.scope !== options.scope) return false;
    if (options.category !== 'All' && item.category !== options.category) return false;
    return true;
  });

  if (!options.query.trim()) return scoped;

  return scoped
    .map((item) => ({ item, score: scoreCatalogMatch(item, options.query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || Number(a.item.num) - Number(b.item.num))
    .map((entry) => entry.item);
}
