import type { UiTranslation } from './ui.vi';

export const uiEn: UiTranslation = {
  toast: {
    done: 'Done',
    failed: 'Action failed',
    copied: 'Copied',
  },
  network: {
    timeout: 'Request timed out ({{seconds}}s).',
    aborted: 'Request aborted.',
  },
  state: {
    empty: 'No data yet',
    error: 'Could not load data',
    noSource: 'No data source configured',
    retry: 'Retry',
    partialError: 'A zero or empty list below may be caused by the failed load, not by missing data.',
    forbidden: 'You do not have permission to view this data',
    offline: 'Lost connection to the server — showing the last known data',
  },
  moduleOff: {
    title: 'This part is switched off',
    modules: 'Switched-off modules: {{modules}}.',
    hint: 'Your data is kept. An administrator can switch it back on in Admin → Settings → Modules.',
    partial: 'Some data on this page is missing because these modules are switched off: {{modules}}.',
  },
  siteOff: {
    allTitle: 'The web interface is switched off',
    allHint: 'Neither the admin site nor the monitoring site is enabled in this deployment. The API still works normally.',
  },
  action: {
    refresh: 'Refresh',
    copy: 'Copy',
    close: 'Close',
    cancel: 'Cancel',
    showMore: 'Show more',
    showLess: 'Show less',
    loadMore: 'Load more',
    fullscreen: 'Fullscreen',
    settings: 'Settings',
    search: 'Search',
    clear: 'Clear filters',
  },
  time: {
    range: 'Time range',
    last: 'Last {{range}}',
    ranges: {
      '5m': '5 minutes',
      '15m': '15 minutes',
      '1h': '1 hour',
      '6h': '6 hours',
      '24h': '24 hours',
      '7d': '7 days',
    },
  },
  refresh: {
    label: 'Auto refresh',
    off: 'Off',
    every: 'Every {{value}}',
  },
  theme: {
    toggle: 'Toggle theme',
    dark: 'Dark',
    light: 'Light',
    accent: 'Theme color',
    accents: {
      neutral: 'Monochrome',
      blue: 'Blue',
      teal: 'Teal',
      violet: 'Violet',
    },
  },
  locale: {
    toggle: 'Switch language',
  },
  table: {
    sortAsc: 'Sort ascending',
    sortDesc: 'Sort descending',
    rows: '{{count}} rows',
    noMatch: 'No rows match the filter',
  },
  confirm: {
    typeToConfirm: 'Type {{word}} to confirm',
    impact: 'Impact',
  },
  command: {
    pages: 'Pages',
    actions: 'Actions',
    open: 'Quick search',
    placeholder: 'Type a page, queue, task…',
    empty: 'Nothing found',
    hint: 'Ctrl K',
  },
  sidebar: {
    collapse: 'Collapse sidebar',
    expand: 'Expand sidebar',
    menu: 'Open menu',
  },
  chart: {
    metric: 'Metric',
    current: 'Current',
    average: 'Average',
    peak: 'Peak',
    noData: 'No data in this range',
    threshold: 'Threshold',
  },
  feed: {
    all: 'All',
    empty: 'No activity yet',
  },
  compare: {
    metric: 'Metric',
    current: 'Today',
    previous: 'Yesterday',
    change: 'Change',
  },
  alerts: {
    none: 'No problems',
    okChecks: '{{count}} checks passing',
  },
  json: {
    empty: 'No data',
  },
  mask: {
    hidden: 'Secret value — always masked',
  },
  source: {
    unsupportedBy: '{{driver}} does not provide this data',
    unsupported: 'Not provided by the current source',
    disconnected: 'Not connected — no data yet',
    error: 'Could not read this part',
  },
  config: {
    configured: 'Configured',
    notConfigured: 'Not configured',
    yes: 'Yes',
    no: 'No',
    copy: 'Copy (without secrets)',
  },
  status: {
    ok: 'Healthy',
    warn: 'Warning',
    crit: 'Critical',
    info: 'Info',
    unknown: 'Unknown',
  },
};
