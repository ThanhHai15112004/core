import { useState } from 'react';
import { ArrowRight, Check, Cpu, Layers, Plus, Zap } from 'lucide-react';
import { formatDuration } from '../../../lib/format';
import {
  AreaLineChart,
  BarList,
  BarRaceChart,
  DonutChart,
  DonutGauge,
  InteractiveBarChart,
  Sparkline,
  StackedColumnChart,
  TimeSeriesChart,
} from '../../charts';
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  Badge,
  Button,
  Calendar,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardDivider,
  CardFooter,
  CardHeader,
  CardIcon,
  CardMedia,
  CardTitle,
  Carousel,
  CarouselContent,
  CarouselDots,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  EventCalendar,
  RangeCalendar,
  StatusBadge,
  toast,
  type CalendarEventItem,
  type DateRange,
} from '../../primitives';
import {
  BALANCE_LABELS,
  BALANCE_SERIES,
  BAR_RACE_ENTITIES,
  BAR_RACE_FRAMES,
  DESKTOP_BAR_DATA,
  OBJECTION_DONUT_DATA,
  PRICE_RANGE_OPTIONS,
  STACKED_CAUSE_DATA,
  STACKED_CAUSE_SERIES,
  VISITORS_DONUT_DATA,
  WEEKLY_ACTIVITY_LABELS,
  WEEKLY_ACTIVITY_SERIES,
} from '../kit.chart-fixtures';
import { KIT_ROWS, KIT_SERIES } from '../kit.fixtures';
import { KitCard } from '../KitCard';
import { byKitId as byId, PHOTO_COAST } from './kit.media-fixtures';

const INITIAL_CALENDAR_EVENTS: CalendarEventItem[] = [
  {
    id: 'ev-1',
    title: 'Team sync',
    description: 'Daily sync with the engineering team to discuss progress and blockers.',
    date: '2026-12-28',
    startTime: '09:00',
    endTime: '09:30',
    tone: 'neutral',
    category: 'Meeting',
    tags: ['Work', 'Team'],
  },
  {
    id: 'ev-2',
    title: 'Design review',
    description: 'Review new mockups for the dashboard redesign with stakeholders.',
    date: '2026-12-29',
    startTime: '14:00',
    endTime: '15:30',
    tone: 'violet',
    category: 'Meeting',
    tags: ['Important', 'Client'],
    assignees: [
      { initials: 'ML', tone: 'violet' },
      { initials: 'AL', tone: 'sky' },
    ],
  },
  {
    id: 'ev-3',
    title: 'Product demo',
    description: 'Live walkthrough of the 66-component Common UI Kit release.',
    date: '2026-12-30',
    startTime: '15:00',
    endTime: '16:00',
    tone: 'mint',
    category: 'Meeting',
    tags: ['Work', 'Client'],
  },
  {
    id: 'ev-4',
    title: 'Team offsite',
    description: 'Annual planning summit and architecture workshop.',
    date: '2026-12-31',
    endDate: '2027-01-01',
    tone: 'rose',
    category: 'Personal',
    tags: ['Team'],
  },
  {
    id: 'ev-5',
    title: 'Roadmap planning',
    description: 'Finalize Q1 milestones and SLA priorities across modules.',
    date: '2026-12-31',
    startTime: '10:00',
    endTime: '11:30',
    tone: 'violet',
    category: 'Task',
    tags: ['Work', 'Urgent'],
  },
  {
    id: 'ev-6',
    title: 'Client call',
    description: 'Quarterly check-in and rollout timeline alignment.',
    date: '2027-01-01',
    startTime: '11:00',
    endTime: '11:30',
    durationLabel: '30m',
    tone: 'amber',
    category: 'Meeting',
    tags: ['Client'],
  },
  {
    id: 'ev-7',
    title: 'Sprint planning',
    description: 'Review pull requests and estimate sprint #26 backlog.',
    date: '2027-01-05',
    startTime: '09:30',
    endTime: '10:30',
    tone: 'sky',
    category: 'Task',
    tags: ['Work', 'Urgent'],
  },
];

export function KitDemos12To15({ visibleIds }: { visibleIds: Set<string> }) {
  const [calDate, setCalDate] = useState<Date | undefined>(new Date(2026, 11, 28));
  const [calRange, setCalRange] = useState<DateRange | undefined>({
    from: new Date(2026, 11, 30),
    to: new Date(2027, 0, 24),
  });
  const [disablePastDays, setDisablePastDays] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<'starter' | 'enterprise'>('enterprise');
  const [cardSaving, setCardSaving] = useState(false);
  const [cardSyncing, setCardSyncing] = useState(false);

  const show = (id: string) => visibleIds.has(id);

  return (
    <>
      {show('calendar') && (
        <KitCard item={byId('calendar')}>
          <div className="space-y-8">
            {/* Tier 1 + Tier 2: Compact Single Calendar & Dual-Month Range Calendar with Summary */}
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
              <div className="space-y-2.5 xl:col-span-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Single Date Picker Calendar
                </div>
                <div className="inline-block overflow-x-auto rounded-2xl border border-border bg-panel shadow-sm">
                  <Calendar
                    mode="single"
                    defaultMonth={new Date(2026, 11, 1)}
                    selected={calDate}
                    onSelect={setCalDate}
                  />
                </div>
              </div>

              <div className="space-y-2.5 xl:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Dual-Month Range Calendar (Start · End · Duration)
                  </span>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setDisablePastDays((v) => !v)}
                  >
                    {disablePastDays ? 'Past days: Disabled' : 'Past days: Enabled'}
                  </Button>
                </div>
                <RangeCalendar
                  value={calRange}
                  onChange={setCalRange}
                  defaultMonth={new Date(2026, 11, 1)}
                  disablePast={disablePastDays}
                />
              </div>
            </div>

            {/* Tier 3: Full Interactive Event Calendar (Month · Week · Day · List + Filters + Create) */}
            <div className="space-y-3 border-t border-border pt-6">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Event Calendar Workspace (Month · Week · Day · List · Search &amp; Filters)
              </div>
              <EventCalendar
                defaultDate={new Date(2026, 11, 28)}
                defaultEvents={INITIAL_CALENDAR_EVENTS}
              />
            </div>
          </div>
        </KitCard>
      )}

      {show('card') && (
        <KitCard item={byId('card')}>
          <div className="space-y-5">
            {/* Row 1: Spotlight Feature Card + Metric Bento Card + Media Editorial Card */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Pattern 1: Interactive Spotlight Feature Card */}
              <Card
                interactive
                spotlight
                loading={cardSyncing}
                onClick={() => {
                  if (cardSyncing) return;
                  setCardSyncing(true);
                  window.setTimeout(() => {
                    setCardSyncing(false);
                    toast.success('Module telemetry synced');
                  }, 1200);
                }}
              >
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <CardIcon tone="sky">
                      <Cpu />
                    </CardIcon>
                    <div className="min-w-0">
                      <CardTitle>Edge Worker Pool</CardTitle>
                      <CardDescription>Auto-scaling queue runtime</CardDescription>
                    </div>
                  </div>
                  <CardAction>
                    <StatusBadge status={cardSyncing ? 'in_progress' : 'success'} size="xs" shape="pill" />
                  </CardAction>
                </CardHeader>
                <CardContent className="text-xs leading-relaxed text-fg-2">
                  Rê chuột để xem hiệu ứng ánh sáng spotlight dịu; bấm trực tiếp vào thẻ để chạy thanh tiến trình đồng bộ mép trên.
                </CardContent>
                <CardFooter className="mt-auto justify-between border-t border-border text-xs font-medium text-muted">
                  <span className="font-mono tabular-nums">12 / 12 nodes online</span>
                  <span className="inline-flex items-center gap-1 text-fg transition-transform duration-200 group-hover/card:translate-x-1">
                    Sync
                    <ArrowRight className="size-3.5" />
                  </span>
                </CardFooter>
              </Card>

              {/* Pattern 2: Elevated Bento KPI + Usage Card */}
              <Card variant="elevated" spotlight>
                <CardHeader>
                  <CardTitle className="flex items-center gap-1.5">
                    <Zap className="size-4 text-pastel-amber-fg" />
                    API Throughput
                  </CardTitle>
                  <CardDescription>Last 24 hours across gateway</CardDescription>
                  <CardAction>
                    <Badge tone="ok" size="xs" className="font-mono tabular-nums">
                      +14.2%
                    </Badge>
                  </CardAction>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-bold tracking-tight tabular-nums text-fg">
                      99.98%
                    </span>
                    <span className="text-xs text-muted">availability SLA</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-panel-2">
                    <div className="h-full w-[86%] rounded-full bg-primary transition-all duration-500" />
                  </div>
                </CardContent>
                <CardFooter className="mt-auto justify-between border-t border-border">
                  <AvatarGroup>
                    <Avatar size="xs"><AvatarFallback tone="mint">AN</AvatarFallback></Avatar>
                    <Avatar size="xs"><AvatarFallback tone="sky">BI</AvatarFallback></Avatar>
                    <Avatar size="xs"><AvatarFallback tone="violet">CH</AvatarFallback></Avatar>
                  </AvatarGroup>
                  <span className="font-mono text-2xs tabular-nums text-muted">p95 · 42ms</span>
                </CardFooter>
              </Card>

              {/* Pattern 3: Editorial Media Card */}
              <Card interactive>
                <CardMedia className="h-28">
                  <img src={PHOTO_COAST} alt="Design System 2027" />
                </CardMedia>
                <CardHeader>
                  <CardTitle>Design Tokens v3</CardTitle>
                  <CardDescription>Zero hardcoded literals across Light/Dark</CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto justify-between">
                  <div className="flex items-center gap-1.5">
                    <Badge pastel="sky" size="xs">Tokens</Badge>
                    <Badge pastel="mint" size="xs">GPU</Badge>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-muted group-hover/card:text-fg">
                    Read
                    <ArrowRight className="size-3.5 transition-transform duration-200 group-hover/card:translate-x-0.5" />
                  </span>
                </CardFooter>
              </Card>
            </div>

            {/* Row 2: Selectable Plan Cards + Async Save Form Card + Dashed Create Card */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Pattern 4: Selectable Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-6">
                {(
                  [
                    {
                      id: 'starter' as const,
                      title: 'Team Standard',
                      price: '$49',
                      desc: 'Up to 10 modules, daily audit backups & standard SLA.',
                      tone: 'mint' as const,
                    },
                    {
                      id: 'enterprise' as const,
                      title: 'Enterprise Core',
                      price: '$199',
                      desc: 'Multi-tenant isolation, RBAC matrix, PAM & 24/7 telemetry.',
                      tone: 'violet' as const,
                    },
                  ] as const
                ).map((plan) => {
                  const isSelected = selectedPlan === plan.id;
                  return (
                    <Card
                      key={plan.id}
                      size="sm"
                      interactive
                      selected={isSelected}
                      role="radio"
                      tabIndex={0}
                      aria-checked={isSelected}
                      onClick={() => setSelectedPlan(plan.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedPlan(plan.id);
                        }
                      }}
                    >
                      <CardHeader>
                        <div className="flex items-center gap-2.5">
                          <CardIcon tone={plan.tone} className="size-8 rounded-lg [&_svg]:size-4">
                            <Layers />
                          </CardIcon>
                          <div>
                            <CardTitle>{plan.title}</CardTitle>
                            <div className="font-mono text-xs font-semibold tabular-nums text-fg">
                              {plan.price}
                              <span className="font-sans font-normal text-muted"> / mo</span>
                            </div>
                          </div>
                        </div>
                        <CardAction>
                          <span
                            className={
                              isSelected
                                ? 'inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-fg animate-icon-pop'
                                : 'inline-flex size-5 rounded-full border border-border-strong'
                            }
                          >
                            {isSelected && <Check className="size-3" strokeWidth={2.5} />}
                          </span>
                        </CardAction>
                      </CardHeader>
                      <CardContent className="text-xs text-muted">{plan.desc}</CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Pattern 5: Form Card with Top Loading Sweep + Dashed Create Slot */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 lg:col-span-6">
                <Card size="sm" loading={cardSaving} className="sm:col-span-7">
                  <CardHeader>
                    <CardTitle>Webhook Policy</CardTitle>
                    <CardDescription>Retry exponential backoff · max 5 attempts.</CardDescription>
                    <CardAction><Badge tone="ok" size="xs">Active</Badge></CardAction>
                  </CardHeader>
                  <CardDivider />
                  <CardFooter className="justify-end">
                    <Button size="xs" variant="outline" disabled={cardSaving}>Cancel</Button>
                    <Button
                      size="xs"
                      loading={cardSaving}
                      loadingLabel="Saving…"
                      onClick={() => {
                        setCardSaving(true);
                        window.setTimeout(() => {
                          setCardSaving(false);
                          toast.success('Policy saved');
                        }, 1000);
                      }}
                    >
                      Save
                    </Button>
                  </CardFooter>
                </Card>

                <Card
                  size="sm"
                  variant="dashed"
                  interactive
                  onClick={() => toast.info('Create new module wizard opened')}
                  className="items-center justify-center text-center sm:col-span-5"
                >
                  <CardContent className="flex flex-col items-center gap-2 py-2">
                    <CardIcon tone="neutral" className="size-9 rounded-full">
                      <Plus className="size-4" />
                    </CardIcon>
                    <div className="text-xs font-semibold text-fg">New Module</div>
                    <div className="text-2xs text-muted">Dashed slot card</div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('carousel') && (
        <KitCard item={byId('carousel')}>
          <Carousel className="w-full px-9">
            <CarouselContent>
              {['Bento Dashboard', 'Master–Detail Split', 'Kanban Board', 'Trace Inspector'].map((slide, idx) => (
                <CarouselItem key={slide}>
                  <div className="flex h-24 flex-col items-center justify-center rounded-xl border border-border bg-panel-2">
                    <span className="font-mono text-2xs text-muted">0{idx + 1}</span>
                    <span className="text-sm font-semibold text-fg">{slide}</span>
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            <CarouselPrevious />
            <CarouselNext />
            <CarouselDots />
          </Carousel>
        </KitCard>
      )}

      {show('chart') && (
        <KitCard item={byId('chart')}>
          <div className="space-y-6">
            {/* Row 1: Rounded Donut Breakdown + Segmented Donut + Interactive Focus Bar Chart */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <Card className="lg:col-span-4">
                <CardHeader className="text-center">
                  <CardTitle>Objection Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <DonutChart
                    variant="rounded"
                    centerLabel="Total Objections"
                    segments={OBJECTION_DONUT_DATA}
                    size={196}
                    ariaLabel="Objection Breakdown"
                  />
                </CardContent>
              </Card>

              <Card className="lg:col-span-4">
                <CardHeader className="text-center">
                  <CardTitle>Browser Share</CardTitle>
                  <CardDescription>Segmented donut with hover highlight</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-center">
                  <DonutChart
                    variant="segmented"
                    centerValue="97.1K"
                    centerLabel="Visitors"
                    formatValue={(v) => `${(v / 1000).toFixed(1)}K`}
                    segments={VISITORS_DONUT_DATA}
                    size={212}
                    ariaLabel="Browser Visitors"
                  />
                </CardContent>
              </Card>

              <Card className="lg:col-span-4">
                <CardContent className="flex h-full flex-col justify-center">
                  <InteractiveBarChart
                    metricLabel="[desktop] Value"
                    periodLabel="[month]"
                    data={DESKTOP_BAR_DATA}
                    defaultActiveIndex={10}
                    formatDisplay={(v) => `$${v.toFixed(2)}`}
                    height={210}
                    ariaLabel="Desktop monthly value"
                  />
                </CardContent>
              </Card>
            </div>

            {/* Row 2: Balance Smooth Curve + Weekly Multi-Series Activity */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardDescription>Current Balance</CardDescription>
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-2.5">
                    <span className="font-mono text-2xl font-bold tracking-tight tabular-nums text-fg">
                      $24,847.83
                    </span>
                    <span className="font-mono text-xs font-semibold text-ok-fg">+12.7%</span>
                    <span className="text-xs text-muted">Last 24 hours</span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-muted">
                      Today&apos;s Sales:{' '}
                      <span className="font-mono font-semibold text-fg">$1,249</span>{' '}
                      <span className="font-mono text-ok-fg">(+8%)</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-2xs tabular-nums">
                      <span>
                        <span className="text-muted">High: </span>
                        <span className="font-semibold text-info-fg">2,900.08</span>
                      </span>
                      <span>
                        <span className="text-muted">Low: </span>
                        <span className="font-semibold text-warn-fg">850.42</span>
                      </span>
                      <span>
                        <span className="text-muted">Change: </span>
                        <span className="font-semibold text-crit-fg">-0.082%</span>
                      </span>
                    </div>
                  </div>
                  <AreaLineChart
                    labels={BALANCE_LABELS}
                    series={BALANCE_SERIES}
                    curve="smooth"
                    showArea
                    referenceIndex={8}
                    formatY={(v) => `$${v.toLocaleString()}`}
                    formatTooltipValue={(v) => `$${(v * 5).toLocaleString()}.00`}
                    height={230}
                    ariaLabel="Current Balance Curve"
                  />
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>Weekly Activity</CardTitle>
                  <CardDescription>Visitors and signups by day (click legend to toggle)</CardDescription>
                </CardHeader>
                <CardContent>
                  <AreaLineChart
                    labels={WEEKLY_ACTIVITY_LABELS}
                    series={WEEKLY_ACTIVITY_SERIES}
                    curve="smooth"
                    showArea={false}
                    showDots
                    legend
                    height={250}
                    ariaLabel="Weekly Activity"
                  />
                </CardContent>
              </Card>
            </div>

            {/* Row 3: Stacked Bar with Focus X-Band Cursor + Financial Area with 1H..All Pills */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <Card className="lg:col-span-6">
                <CardHeader>
                  <CardTitle>Stacked Bar Chart with Dynamic Focus X-Band Cursor</CardTitle>
                  <CardDescription>Hover crosshairs highlight full column bands and project horizontal segment rules</CardDescription>
                </CardHeader>
                <CardContent>
                  <StackedColumnChart
                    legendTitle="Cause Category"
                    yAxisLabel="Total Cases"
                    series={STACKED_CAUSE_SERIES}
                    data={STACKED_CAUSE_DATA}
                    height={210}
                    ariaLabel="Cause Category Stacked Bar"
                  />
                </CardContent>
              </Card>

              <Card className="lg:col-span-6">
                <CardHeader>
                  <CardTitle>Market Trajectory (Interactive Range Pills)</CardTitle>
                  <CardDescription>Switch 1H · 24H · 1W · 1M · 1Y · All and hover to scrub</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-center">
                  <AreaLineChart
                    ranges={PRICE_RANGE_OPTIONS}
                    defaultRangeId="24h"
                    curve="linear"
                    showArea
                    showYAxis={false}
                    showEndpointCallouts
                    formatY={(v) => `$${v.toLocaleString()}`}
                    height={210}
                    ariaLabel="Market Trajectory"
                  />
                </CardContent>
              </Card>
            </div>

            {/* Row 4: Animated Bar Race Chart ("Bars that overtake each other") */}
            <div className="space-y-2">
              <div className="space-y-0.5">
                <div className="text-2xs font-semibold uppercase tracking-widest text-muted">
                  RANK IS THE STORY
                </div>
                <div className="text-base font-bold tracking-tight text-fg">
                  Bars that overtake each other.
                </div>
              </div>
              <BarRaceChart
                title="Monthly revenue"
                entities={BAR_RACE_ENTITIES}
                frames={BAR_RACE_FRAMES}
                formatValue={(v) => `$${(v / 1000).toFixed(1)}k`}
                caption="Sample data · seven sellers, ten months"
              />
            </div>

            {/* Row 5: System Telemetry ECharts (TimeSeriesChart · Sparkline · DonutGauge · BarList) */}
            <div className="grid grid-cols-1 gap-4 border-t border-border pt-5 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <TimeSeriesChart
                  series={KIT_SERIES}
                  format={(v) => formatDuration(v)}
                  height="sm"
                  legend
                  ariaLabel="Latency preview"
                />
              </div>
              <div className="flex flex-col justify-between gap-3 lg:col-span-5">
                <div className="flex items-center justify-between rounded-xl border border-border bg-bg p-3">
                  <div>
                    <div className="text-xs text-muted">Storage Quota</div>
                    <div className="mt-1"><Sparkline values={[12, 18, 15, 29, 24, 38, 42]} tone="ok" smooth /></div>
                  </div>
                  <DonutGauge percent={68} size="sm" tone="info" />
                </div>
                <BarList
                  items={KIT_ROWS.slice(0, 3).map((r) => ({
                    id: r.id,
                    label: r.route,
                    value: r.p95,
                    display: formatDuration(r.p95),
                    tone: r.p95 > 800 ? 'crit' : undefined,
                  }))}
                />
              </div>
            </div>
          </div>
        </KitCard>
      )}

    </>
  );
}
