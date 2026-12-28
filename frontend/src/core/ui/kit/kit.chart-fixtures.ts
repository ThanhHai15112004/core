import type {
  AreaLineRangeOption,
  AreaLineSeries,
  BarRaceEntity,
  BarRaceFrame,
  DonutChartSegment,
  InteractiveBarDatum,
  StackedColumnDatum,
  StackedColumnSeries,
} from '../charts';

export const OBJECTION_DONUT_DATA: readonly DonutChartSegment[] = [
  { id: 'financial', label: 'Financial Objections', value: 184, tone: 'series-2' },
  { id: 'product', label: 'Product Features', value: 50, tone: 'ok' },
  { id: 'timing', label: 'Timing Issues', value: 30, tone: 'series-3' },
  { id: 'competitor', label: 'Competitor Offers', value: 20, tone: 'muted' },
  { id: 'other', label: 'Other Reasons', value: 10, tone: 'series-5' },
];

export const VISITORS_DONUT_DATA: readonly DonutChartSegment[] = [
  { id: 'chrome', label: 'Chrome', value: 59400, tone: 'series-4' },
  { id: 'safari', label: 'Safari', value: 22100, tone: 'series-1' },
  { id: 'firefox', label: 'Firefox', value: 9200, tone: 'series-2' },
  { id: 'edge', label: 'Edge', value: 4600, tone: 'series-3' },
  { id: 'other', label: 'Other', value: 1800, tone: 'warn' },
];

export const DESKTOP_BAR_DATA: readonly InteractiveBarDatum[] = [
  { id: 'm1', shortLabel: 'Jan', fullLabel: 'January', value: 342 },
  { id: 'm2', shortLabel: 'Feb', fullLabel: 'February', value: 680 },
  { id: 'm3', shortLabel: 'Mar', fullLabel: 'March', value: 512 },
  { id: 'm4', shortLabel: 'Apr', fullLabel: 'April', value: 634 },
  { id: 'm5', shortLabel: 'May', fullLabel: 'May', value: 458 },
  { id: 'm6', shortLabel: 'Jun', fullLabel: 'June', value: 782 },
  { id: 'm7', shortLabel: 'Jul', fullLabel: 'July', value: 394 },
  { id: 'm8', shortLabel: 'Aug', fullLabel: 'August', value: 930 },
  { id: 'm9', shortLabel: 'Sep', fullLabel: 'September', value: 650 },
  { id: 'm10', shortLabel: 'Oct', fullLabel: 'October', value: 534 },
  { id: 'm11', shortLabel: 'Nov', fullLabel: 'November', value: 803 },
  { id: 'm12', shortLabel: 'Dec', fullLabel: 'December', value: 274 },
  { id: 'm13', shortLabel: 'Jan', fullLabel: 'January 2027', value: 342 },
  { id: 'm14', shortLabel: 'Feb', fullLabel: 'February 2027', value: 878 },
  { id: 'm15', shortLabel: 'Mar', fullLabel: 'March 2027', value: 512 },
  { id: 'm16', shortLabel: 'Apr', fullLabel: 'April 2027', value: 634 },
];

export const BALANCE_LABELS: readonly string[] = [
  'Jan 1', 'Jan 3', 'Jan 5', 'Jan 7', 'Jan 9', 'Jan 11', 'Jan 13',
  'Jan 15', 'Jan 17', 'Jan 19', 'Jan 21', 'Jan 23', 'Jan 25', 'Jan 27', 'Jan 29', 'Mar 24',
];

export const BALANCE_SERIES: readonly AreaLineSeries[] = [
  {
    id: 'balance',
    label: 'Balance',
    tone: 'series-5',
    values: [1650, 3320, 4040, 4380, 4960, 4910, 4420, 3520, 2960, 3680, 4190, 4780, 4980, 5810, 4720, 3810],
  },
];

export const STACKED_CAUSE_SERIES: readonly StackedColumnSeries[] = [
  { id: 'zymotic', label: 'Zymotic', tone: 'series-2', opacityClass: 'opacity-100' },
  { id: 'wounds', label: 'Wounds', tone: 'series-2', opacityClass: 'opacity-65' },
  { id: 'other', label: 'Other', tone: 'series-2', opacityClass: 'opacity-30' },
];

export const STACKED_CAUSE_DATA: readonly StackedColumnDatum[] = [
  { label: 'Jan', values: { zymotic: 28, wounds: 70, other: 44 } },
  { label: 'Feb', values: { zymotic: 25, wounds: 88, other: 76 } },
  { label: 'Mar', values: { zymotic: 36, wounds: 28, other: 50 } },
  { label: 'Apr', values: { zymotic: 80, wounds: 52, other: 58 } },
  { label: 'May', values: { zymotic: 78, wounds: 82, other: 44 } },
  { label: 'Jun', values: { zymotic: 96, wounds: 92, other: 34 } },
  { label: 'Jul', values: { zymotic: 50, wounds: 90, other: 42 } },
  { label: 'Aug', values: { zymotic: 78, wounds: 86, other: 98 } },
];

export const BAR_RACE_ENTITIES: readonly BarRaceEntity[] = [
  { id: 'daniel', name: 'Daniel Osei', tone: 'series-1' },
  { id: 'nora', name: 'Nora Kim', tone: 'series-4' },
  { id: 'luca', name: 'Luca Moretti', tone: 'series-2' },
  { id: 'hannah', name: 'Hannah Reyes', tone: 'series-3' },
  { id: 'sofia', name: 'Sofia Berg', tone: 'warn' },
  { id: 'arjun', name: 'Arjun Mehta', tone: 'series-6' },
  { id: 'mateus', name: 'Mateus Silva', tone: 'series-7' },
];

export const BAR_RACE_FRAMES: readonly BarRaceFrame[] = [
  { label: 'Jan 2026', values: { daniel: 6200, nora: 7400, luca: 5800, hannah: 5100, sofia: 4200, arjun: 2100, mateus: 3900 } },
  { label: 'Feb 2026', values: { daniel: 7800, nora: 8100, luca: 6400, hannah: 5400, sofia: 4600, arjun: 2500, mateus: 3800 } },
  { label: 'Mar 2026', values: { daniel: 9100, nora: 8700, luca: 7200, hannah: 5300, sofia: 4900, arjun: 3100, mateus: 3700 } },
  { label: 'Apr 2026', values: { daniel: 10100, nora: 9300, luca: 7800, hannah: 5600, sofia: 4700, arjun: 3650, mateus: 3600 } },
  { label: 'May 2026', values: { daniel: 10800, nora: 11200, luca: 8400, hannah: 6200, sofia: 5400, arjun: 4800, mateus: 4100 } },
  { label: 'Jun 2026', values: { daniel: 11900, nora: 11600, luca: 9500, hannah: 7100, sofia: 6300, arjun: 5900, mateus: 4400 } },
  { label: 'Jul 2026', values: { daniel: 12400, nora: 12900, luca: 11100, hannah: 7600, sofia: 7900, arjun: 6800, mateus: 5200 } },
  { label: 'Aug 2026', values: { daniel: 13200, nora: 13600, luca: 12800, hannah: 8200, sofia: 9100, arjun: 8400, mateus: 6100 } },
  { label: 'Sep 2026', values: { daniel: 14100, nora: 14800, luca: 15200, hannah: 9400, sofia: 10300, arjun: 9800, mateus: 7400 } },
  { label: 'Oct 2026', values: { daniel: 15900, nora: 15400, luca: 16100, hannah: 10900, sofia: 11800, arjun: 11200, mateus: 8900 } },
];

export const PRICE_RANGE_OPTIONS: readonly AreaLineRangeOption[] = [
  {
    id: '1h',
    label: '1H',
    labels: ['05:00', '05:10', '05:20', '05:30', '05:40', '05:50', '06:00'],
    series: [{ id: 'price', label: 'Index', tone: 'series-1', values: [48320, 48410, 48380, 48560, 48690, 48780, 48900] }],
  },
  {
    id: '24h',
    label: '24H',
    labels: [
      '06:00', '07:30', '09:00', '10:30', '12:00', '13:30', '15:00',
      '16:30', '18:00', '19:30', '21:00', '22:30', '00:00', '01:30', '03:00', '04:30', '06:00',
    ],
    series: [
      {
        id: 'price',
        label: 'Index',
        tone: 'series-1',
        values: [
          45333, 45640, 45520, 45910, 46340, 46210, 46680,
          46820, 46790, 46940, 47250, 47190, 47050, 47620, 48090, 48540, 48900,
        ],
      },
    ],
  },
  {
    id: '1w',
    label: '1W',
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    series: [{ id: 'price', label: 'Index', tone: 'series-1', values: [42100, 43450, 43900, 44800, 46200, 47400, 48900] }],
  },
  {
    id: '1m',
    label: '1M',
    labels: ['W1', 'W2', 'W3', 'W4', 'Now'],
    series: [{ id: 'price', label: 'Index', tone: 'series-1', values: [39800, 41500, 44200, 46100, 48900] }],
  },
  {
    id: '1y',
    label: '1Y',
    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [{ id: 'price', label: 'Index', tone: 'series-1', values: [31200, 36800, 42400, 48900] }],
  },
  {
    id: 'all',
    label: 'All',
    labels: ['2022', '2023', '2024', '2025', '2026'],
    series: [{ id: 'price', label: 'Index', tone: 'series-1', values: [18400, 24900, 32100, 41200, 48900] }],
  },
];

export const WEEKLY_ACTIVITY_LABELS: readonly string[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const WEEKLY_ACTIVITY_SERIES: readonly AreaLineSeries[] = [
  { id: 'visitors', label: 'visitors', tone: 'info', values: [330, 418, 392, 495, 615, 520, 474] },
  { id: 'signups', label: 'signups', tone: 'ok', values: [26, 34, 29, 36, 44, 38, 35] },
];
