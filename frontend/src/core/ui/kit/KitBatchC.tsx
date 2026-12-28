import { useState } from 'react';
import {
  Bold,
  GitBranch,
  Italic,
  LayoutDashboard,
  LayoutGrid,
  Settings,
  ShieldCheck,
  Underline,
  Users,
} from 'lucide-react';
import {
  Questionnaire,
  Trace,
  type QuestionnaireQuestion,
  type TraceSpan,
} from '../blocks';
import { Sidebar, type NavGroup } from '../layout';
import {
  Button,
  Hint,
  Label,
  Progress,
  RadioGroup,
  RadioGroupItem,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  ScrollArea,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Skeleton,
  Slider,
  Spinner,
  Switch,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TypographyBlockquote,
  TypographyH1,
  TypographyH2,
  TypographyH3,
  TypographyH4,
  TypographyInlineCode,
  TypographyLarge,
  TypographyLead,
  TypographyList,
  TypographyMuted,
  TypographyNumeric,
  TypographyP,
  TypographySmall,
  toast,
} from '../primitives';
import { KIT_CATALOG, type KitCatalogItem } from './kit.catalog';
import { KitCard } from './KitCard';

const byId = (id: string): KitCatalogItem => KIT_CATALOG.find((c) => c.id === id)!;

const SAMPLE_QUESTIONS: QuestionnaireQuestion[] = [
  {
    id: 'q1',
    title: 'Chọn phong cách chủ đạo cần tinh chỉnh?',
    description: 'Bạn có thể gửi CSS hoặc chỉ rõ component muốn chỉnh.',
    type: 'single',
    required: true,
    options: [
      { value: 'minimal', label: 'Minimalist SaaS (Shadcn)', description: 'Viền mảnh, tương phản rõ, ít bóng đổ' },
      { value: 'dense', label: 'High-Density Ops', description: 'Gọn chặt cho bảng & telemetry' },
    ],
  },
  {
    id: 'q2',
    title: 'Mức độ bo góc mong muốn (1 = sắc nét, 5 = bo tròn)',
    type: 'scale',
    scaleMin: 1,
    scaleMax: 5,
    required: true,
  },
];

const SAMPLE_SPANS: TraceSpan[] = [
  {
    id: 's1',
    name: 'POST /api/v1/workflows/approve',
    kind: 'http',
    status: 'ok',
    startOffsetMs: 0,
    durationMs: 380,
    input: { workflowId: 'WF-204', decision: 'approve' },
    output: { nextState: 'completed' },
    children: [
      {
        id: 's2',
        name: 'rbac.checkPermission',
        kind: 'guard',
        status: 'ok',
        startOffsetMs: 10,
        durationMs: 28,
        metadata: { permission: 'approvals.decide' },
      },
      {
        id: 's3',
        name: 'outbox.enqueueEvent',
        kind: 'db',
        status: 'ok',
        startOffsetMs: 45,
        durationMs: 195,
        input: { event: 'workflow.approved' },
      },
      {
        id: 's4',
        name: 'webhook.dispatch',
        kind: 'worker',
        status: 'running',
        startOffsetMs: 250,
        durationMs: 120,
      },
    ],
  },
];

const DEMO_NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [{ id: 'overview', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    id: 'identity',
    label: 'Identity',
    collapsible: true,
    items: [
      { id: 'users', label: 'Users', icon: Users, count: 12 },
      { id: 'access', label: 'Access & SSO', icon: ShieldCheck },
    ],
  },
  {
    id: 'platform',
    label: 'Platform',
    collapsible: true,
    items: [
      { id: 'workflows', label: 'Workflows', icon: GitBranch, badgeText: '3 pending', badgeTone: 'warn' },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function KitBatchC({ visibleIds }: { visibleIds: Set<string> }) {
  const [progress, setProgress] = useState(64);
  const [radio, setRadio] = useState('standard');
  const [slider, setSlider] = useState([45]);
  const [rangeSlider, setRangeSlider] = useState([20, 75]);
  const [sw1, setSw1] = useState(true);
  const [sw2, setSw2] = useState(false);
  const [sidebarRail, setSidebarRail] = useState(false);
  const [sidebarActive, setSidebarActive] = useState('users');

  const show = (id: string) => visibleIds.has(id);

  return (
    <>
      {show('progress') && (
        <KitCard item={byId('progress')}>
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted">
                <span>Default</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <Progress value={progress} />
            </div>
            <Progress value={82} tone="ok" size="xs" />
            <Progress value={91} tone="warn" size="md" />
            <Button size="xs" variant="outline" onClick={() => setProgress((p) => (p >= 100 ? 15 : p + 20))}>
              +20% Progress
            </Button>
          </div>
        </KitCard>
      )}

      {show('questionnaire') && (
        <KitCard item={byId('questionnaire')}>
          <Questionnaire
            title="UI Review Intake"
            description="Stepper form với validation và progress bar."
            questions={SAMPLE_QUESTIONS}
            onSubmit={(ans) => toast.success(`Recorded ${Object.keys(ans).length} responses`)}
          />
        </KitCard>
      )}

      {show('radio-group') && (
        <KitCard item={byId('radio-group')}>
          <RadioGroup value={radio} onValueChange={setRadio}>
            {[
              { id: 'standard', label: 'Standard Rollout (25% / hour)' },
              { id: 'instant', label: 'Instant Global Switch' },
              { id: 'canary', label: 'Canary Group Only' },
            ].map((opt) => (
              <Label key={opt.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-2.5">
                <RadioGroupItem value={opt.id} />
                <span>{opt.label}</span>
              </Label>
            ))}
          </RadioGroup>
        </KitCard>
      )}

      {show('resizable') && (
        <KitCard item={byId('resizable')}>
          <div className="h-36 overflow-hidden rounded-xl border border-border">
            <ResizablePanelGroup orientation="horizontal">
              <ResizablePanel defaultSize="35%" minSize="20%">
                <div className="flex size-full items-center justify-center bg-panel-2 text-xs font-medium text-muted">
                  Left Tree Panel
                </div>
              </ResizablePanel>
              <ResizableHandle withHandle />
              <ResizablePanel defaultSize="65%" minSize="30%">
                <ResizablePanelGroup orientation="vertical">
                  <ResizablePanel defaultSize="55%" minSize="25%">
                    <div className="flex size-full items-center justify-center bg-panel text-xs font-medium text-fg">
                      Top Workspace
                    </div>
                  </ResizablePanel>
                  <ResizableHandle />
                  <ResizablePanel defaultSize="45%" minSize="25%">
                    <div className="flex size-full items-center justify-center bg-bg text-xs text-muted">
                      Bottom Console
                    </div>
                  </ResizablePanel>
                </ResizablePanelGroup>
              </ResizablePanel>
            </ResizablePanelGroup>
          </div>
        </KitCard>
      )}

      {show('scroll-area') && (
        <KitCard item={byId('scroll-area')}>
          <ScrollArea className="h-32 rounded-xl border border-border bg-bg p-3">
            <div className="space-y-1.5 font-mono text-xs text-fg-2">
              {Array.from({ length: 16 }, (_, i) => (
                <div key={i} className="flex justify-between">
                  <span>module.core.{String(i + 1).padStart(2, '0')}</span>
                  <span className="text-muted">healthy</span>
                </div>
              ))}
            </div>
          </ScrollArea>
        </KitCard>
      )}

      {show('select') && (
        <KitCard item={byId('select')}>
          <Select defaultValue="redis">
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Choose backend driver" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Cache Drivers</SelectLabel>
                <SelectItem value="redis">Redis Cluster</SelectItem>
                <SelectItem value="memory">In-Memory LRU</SelectItem>
              </SelectGroup>
              <SelectSeparator />
              <SelectGroup>
                <SelectLabel>Storage</SelectLabel>
                <SelectItem value="s3">S3 Compatible</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </KitCard>
      )}

      {show('separator') && (
        <KitCard item={byId('separator')}>
          <div className="space-y-3 text-xs text-fg-2">
            <div>Horizontal divider below</div>
            <Separator />
            <div className="flex h-5 items-center gap-3">
              <span>Admin</span>
              <Separator orientation="vertical" />
              <span>Monitoring</span>
              <Separator orientation="vertical" />
              <span>CLI</span>
            </div>
          </div>
        </KitCard>
      )}

      {show('sheet') && (
        <KitCard item={byId('sheet')}>
          <div className="flex flex-wrap gap-2">
            {(['right', 'left', 'top', 'bottom'] as const).map((side) => (
              <Sheet key={side}>
                <SheetTrigger asChild>
                  <Button size="xs" variant="outline" className="capitalize">
                    Sheet ({side})
                  </Button>
                </SheetTrigger>
                <SheetContent side={side} width="sm">
                  <SheetHeader>
                    <SheetTitle>Slide-over Sheet · {side}</SheetTitle>
                    <SheetDescription>GPU translate3d animation theo hướng {side}.</SheetDescription>
                  </SheetHeader>
                  <SheetBody className="text-sm text-fg-2">
                    Nội dung chi tiết entity, form hoặc inspector.
                  </SheetBody>
                  <SheetFooter>
                    <Button size="sm">Done</Button>
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            ))}
          </div>
        </KitCard>
      )}

      {show('sidebar') && (
        <KitCard item={byId('sidebar')}>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">Live embedded Sidebar (clickable + collapsible rail)</span>
            <Button size="xs" variant="outline" onClick={() => setSidebarRail((r) => !r)}>
              {sidebarRail ? 'Expand Sidebar' : 'Collapse to Rail'}
            </Button>
          </div>
          <div className="flex h-72 overflow-hidden rounded-xl border border-border bg-bg">
            <div
              className={`shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-fg transition-[width] duration-[var(--duration-normal)] ${sidebarRail ? 'w-16' : 'w-60'}`}
            >
              <Sidebar
                brand={{ icon: LayoutGrid, title: 'Core Admin', subtitle: 'v2.0' }}
                groups={DEMO_NAV_GROUPS}
                activeId={sidebarActive}
                onSelect={setSidebarActive}
                rail={sidebarRail}
                onToggleCollapsed={() => setSidebarRail((r) => !r)}
                searchable
                searchPlaceholder="Filter menu…"
              />
            </div>
            <div className="flex flex-1 items-center justify-center p-4 text-xs text-muted">
              Active section: <strong className="ml-1 font-mono text-fg">{sidebarActive}</strong>
            </div>
          </div>
        </KitCard>
      )}

      {show('skeleton') && (
        <KitCard item={byId('skeleton')}>
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-16 w-full rounded-xl" />
        </KitCard>
      )}

      {show('slider') && (
        <KitCard item={byId('slider')}>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-muted">
                <span>Single value</span>
                <span className="font-mono tabular-nums">{slider[0]}%</span>
              </div>
              <Slider value={slider} onValueChange={setSlider} max={100} step={5} />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-muted">
                <span>Range</span>
                <span className="font-mono tabular-nums">
                  {rangeSlider[0]} – {rangeSlider[1]}
                </span>
              </div>
              <Slider value={rangeSlider} onValueChange={setRangeSlider} max={100} step={5} />
            </div>
          </div>
        </KitCard>
      )}

      {show('spinner') && (
        <KitCard item={byId('spinner')}>
          <div className="flex items-center gap-4 text-primary">
            <Spinner size="xs" />
            <Spinner size="sm" />
            <Spinner size="md" />
            <Spinner size="lg" />
          </div>
        </KitCard>
      )}

      {show('switch') && (
        <KitCard item={byId('switch')}>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="sw-sm">Compact switch (sm)</Label>
              <Switch id="sw-sm" size="sm" checked={sw1} onCheckedChange={setSw1} />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="sw-def">Default switch (default)</Label>
              <Switch id="sw-def" size="default" checked={sw2} onCheckedChange={setSw2} />
            </div>
          </div>
        </KitCard>
      )}

      {show('table') && (
        <KitCard item={byId('table')}>
          <Table>
            <TableCaption>Semantic lightweight Table primitive.</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Runtime</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Latency</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell className="font-medium">auth-gateway</TableCell>
                <TableCell className="text-muted">api</TableCell>
                <TableCell className="text-ok-fg">Healthy</TableCell>
                <TableCell className="text-right font-mono tabular-nums">14 ms</TableCell>
              </TableRow>
              <TableRow data-state="selected">
                <TableCell className="font-medium">outbox-worker</TableCell>
                <TableCell className="text-muted">worker</TableCell>
                <TableCell className="text-info-fg">Selected row</TableCell>
                <TableCell className="text-right font-mono tabular-nums">32 ms</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </KitCard>
      )}

      {show('tabs') && (
        <KitCard item={byId('tabs')}>
          <Tabs defaultValue="p1">
            <TabsList>
              <TabsTrigger value="p1">Pill Tab 1</TabsTrigger>
              <TabsTrigger value="p2">Pill Tab 2</TabsTrigger>
            </TabsList>
            <TabsContent value="p1" className="text-xs text-muted">Default Bento pill style.</TabsContent>
            <TabsContent value="p2" className="text-xs text-muted">Animated fade-in content.</TabsContent>
          </Tabs>
          <Tabs defaultValue="l1">
            <TabsList variant="line">
              <TabsTrigger value="l1">Line Tab 1</TabsTrigger>
              <TabsTrigger value="l2">Line Tab 2</TabsTrigger>
              <TabsTrigger value="l3">Line Tab 3</TabsTrigger>
            </TabsList>
            <TabsContent value="l1" className="pt-1 text-xs text-muted">Tier-2 underline variant.</TabsContent>
            <TabsContent value="l2" className="pt-1 text-xs text-muted">Second tab panel.</TabsContent>
            <TabsContent value="l3" className="pt-1 text-xs text-muted">Third tab panel.</TabsContent>
          </Tabs>
        </KitCard>
      )}

      {show('textarea') && (
        <KitCard item={byId('textarea')}>
          <Textarea placeholder="Nhập ghi chú cấu hình hoặc JSON payload…" />
        </KitCard>
      )}

      {show('toast') && (
        <KitCard item={byId('toast')}>
          <div className="flex flex-wrap gap-2">
            <Button size="xs" onClick={() => toast.success('Saved configuration cleanly')}>Success</Button>
            <Button size="xs" variant="destructive-outline" onClick={() => toast.error('Request failed (502)')}>
              Error
            </Button>
            <Button size="xs" variant="outline" onClick={() => toast.warning('Quota reached 85%')}>Warning</Button>
            <Button
              size="xs"
              variant="secondary"
              onClick={() =>
                toast.info('Sync scheduled', {
                  description: 'Worker will process 42 pending items.',
                  action: { label: 'Undo', onClick: () => toast('Cancelled') },
                })
              }
            >
              Info + Action
            </Button>
          </div>
        </KitCard>
      )}

      {show('toggle') && (
        <KitCard item={byId('toggle')}>
          <div className="flex flex-wrap items-center gap-2">
            <Toggle variant="default" aria-label="Bold"><Bold /> Bold</Toggle>
            <Toggle variant="outline" defaultPressed aria-label="Italic"><Italic /> Italic</Toggle>
            <Toggle variant="outline" aria-label="Underline"><Underline /></Toggle>
          </div>
        </KitCard>
      )}

      {show('toggle-group') && (
        <KitCard item={byId('toggle-group')}>
          <div className="space-y-2.5">
            <ToggleGroup type="single" defaultValue="7d">
              <ToggleGroupItem value="24h">24H</ToggleGroupItem>
              <ToggleGroupItem value="7d">7D</ToggleGroupItem>
              <ToggleGroupItem value="30d">30D</ToggleGroupItem>
            </ToggleGroup>
            <div>
              <ToggleGroup type="multiple" variant="outline" defaultValue={['b']}>
                <ToggleGroupItem value="b" aria-label="Bold"><Bold /></ToggleGroupItem>
                <ToggleGroupItem value="i" aria-label="Italic"><Italic /></ToggleGroupItem>
                <ToggleGroupItem value="u" aria-label="Underline"><Underline /></ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>
        </KitCard>
      )}

      {show('tooltip') && (
        <KitCard item={byId('tooltip')}>
          <div className="flex flex-wrap items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" variant="outline">Hover Tooltip</Button>
              </TooltipTrigger>
              <TooltipContent>GPU zoom-in tooltip content</TooltipContent>
            </Tooltip>
            <Hint content="Quick <Hint /> shorthand wrapper" side="right">
              <Button size="sm" variant="ghost">Hover Hint</Button>
            </Hint>
          </div>
        </KitCard>
      )}

      {show('trace') && (
        <KitCard item={byId('trace')}>
          <Trace title="Workflow Approval Trace" spans={SAMPLE_SPANS} />
        </KitCard>
      )}

      {show('typography') && (
        <KitCard item={byId('typography')}>
          <div className="space-y-2">
            <TypographyH1>Heading H1 · Core Design System</TypographyH1>
            <TypographyH2>Heading H2 · Section Title</TypographyH2>
            <TypographyH3>Heading H3 · Panel Heading</TypographyH3>
            <TypographyH4>Heading H4 · Group Header</TypographyH4>
            <TypographyLead>Lead copy explaining high-level context cleanly.</TypographyLead>
            <TypographyP>
              Body paragraph referencing <TypographyInlineCode>@core/ui</TypographyInlineCode> with tabular numeric
              alignment <TypographyNumeric>99.98%</TypographyNumeric>.
            </TypographyP>
            <TypographyBlockquote>
              Dùng chung một bộ UI chuẩn để mọi màn hình đồng bộ tuyệt đối và dễ chỉnh CSS hàng loạt.
            </TypographyBlockquote>
            <TypographyList>
              <li>Light/Dark & 4 Accent Presets tự đồng bộ</li>
              <li>GPU-only animation + prefers-reduced-motion</li>
            </TypographyList>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <TypographyLarge>Large Text</TypographyLarge>
              <TypographySmall>Small Label</TypographySmall>
              <TypographyMuted>Muted helper text</TypographyMuted>
            </div>
          </div>
        </KitCard>
      )}
    </>
  );
}
