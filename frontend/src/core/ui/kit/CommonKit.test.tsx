import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LocaleProvider } from '../../i18n/index';
import { MemoryRouter } from '../../router/index';
import { ThemeProvider } from '../../theme/index';
import * as UI from '../index';
import { filterKitCatalog, KIT_CATALOG } from './kit.catalog';
import KitRoute from './KitRoute';

vi.mock('../charts/EChart', () => ({
  EChart: ({ ariaLabel }: { ariaLabel?: string }) => <div data-testid="mock-echart" aria-label={ariaLabel} />,
}));

afterEach(() => {
  cleanup();
});

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (typeof window !== 'undefined' && !window.matchMedia) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }
  if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }
  if (typeof globalThis.IntersectionObserver === 'undefined') {
    globalThis.IntersectionObserver = class IntersectionObserver {
      readonly root = null;
      readonly rootMargin = '';
      readonly scrollMargin = '';
      readonly thresholds: ReadonlyArray<number> = [];
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  }
});

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <LocaleProvider>
      <ThemeProvider surface="admin" defaultTheme="light">
        <UI.TooltipProvider>{ui}</UI.TooltipProvider>
      </ThemeProvider>
    </LocaleProvider>,
  );
}

describe('@core/ui Common Kit (66 components)', () => {
  it('exports all 66 canonical UI components from the root barrel', () => {
    const expectedExports: Array<keyof typeof UI> = [
      'Accordion',
      'Alert',
      'AlertDialog',
      'AspectRatio',
      'Attachment',
      'Avatar',
      'Badge',
      'Breadcrumb',
      'Bubble',
      'Button',
      'ButtonGroup',
      'Calendar',
      'Card',
      'Carousel',
      'EChart',
      'Checkbox',
      'CodeBlock',
      'Collapsible',
      'Combobox',
      'Command',
      'ContextMenu',
      'DataTable',
      'DatePicker',
      'Dialog',
      'DirectionProvider',
      'Drawer',
      'DropdownMenu',
      'Empty',
      'Field',
      'HoverCard',
      'Input',
      'InputGroup',
      'InputOTP',
      'Item',
      'Kbd',
      'Label',
      'Marker',
      'Menubar',
      'Message',
      'MessageScroller',
      'NativeSelect',
      'NavigationMenu',
      'Pagination',
      'Popover',
      'Progress',
      'Questionnaire',
      'RadioGroup',
      'ResizablePanelGroup',
      'ScrollArea',
      'Select',
      'Separator',
      'Sheet',
      'Sidebar',
      'Skeleton',
      'Slider',
      'Spinner',
      'Switch',
      'Table',
      'Tabs',
      'Textarea',
      'Toaster',
      'Toggle',
      'ToggleGroup',
      'Tooltip',
      'Trace',
      'TypographyH1',
    ];

    expect(expectedExports).toHaveLength(66);
    for (const key of expectedExports) {
      expect(UI[key], `Missing export: ${String(key)}`).toBeDefined();
    }
  });

  it('lists all 66 uniquely numbered showcase entries (#01 to #66) in KIT_CATALOG', () => {
    expect(KIT_CATALOG).toHaveLength(66);
    const ids = new Set(KIT_CATALOG.map((item) => item.id));
    expect(ids.size).toBe(66);
    KIT_CATALOG.forEach((item, idx) => {
      expect(item.num).toBe(String(idx + 1).padStart(2, '0'));
    });
  });

  it('renders interactive Questionnaire stepper with required validation and submission', () => {
    const onSubmit = vi.fn();
    renderWithProviders(
      <UI.Questionnaire
        title="Setup Wizard"
        mode="stepper"
        questions={[
          {
            id: 'q1',
            title: 'Select mode',
            type: 'single',
            required: true,
            options: [
              { value: 'fast', label: 'Fast mode' },
              { value: 'safe', label: 'Safe mode' },
            ],
          },
          {
            id: 'q2',
            title: 'Notes',
            type: 'text',
            placeholder: 'Optional note',
          },
        ]}
        onSubmit={onSubmit}
      />,
    );

    // Next without selecting required option triggers FieldError
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục|Next/i }));
    expect(screen.getByRole('alert')).toBeTruthy();

    // Select option and advance to step 2
    fireEvent.click(screen.getByLabelText('Fast mode'));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục|Next/i }));
    expect(screen.getByText('Notes')).toBeTruthy();

    // Fill step 2 and submit
    fireEvent.change(screen.getByPlaceholderText('Optional note'), { target: { value: 'Ready' } });
    fireEvent.click(screen.getByRole('button', { name: /Hoàn tất|Submit/i }));

    expect(onSubmit).toHaveBeenCalledWith({ q1: 'fast', q2: 'Ready' });
  });

  it('renders Trace hierarchy with waterfall spans and expandable payload inspector', () => {
    renderWithProviders(
      <UI.Trace
        title="Agent Run"
        spans={[
          {
            id: 'root',
            name: 'agent.execute',
            kind: 'llm',
            status: 'ok',
            startOffsetMs: 0,
            durationMs: 250,
            input: { prompt: 'hello' },
            output: { reply: 'world' },
            children: [
              {
                id: 'child',
                name: 'db.lookup',
                kind: 'sql',
                status: 'ok',
                startOffsetMs: 40,
                durationMs: 60,
              },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText('Agent Run')).toBeTruthy();
    expect(screen.getByText('agent.execute')).toBeTruthy();
    expect(screen.getByText('db.lookup')).toBeTruthy();

    // Clicking span opens Input/Output JSON inspector
    fireEvent.click(screen.getByText('agent.execute'));
    expect(screen.getByText(/"prompt"/)).toBeTruthy();
  });

  it('renders Attachment, Bubble, Marker, Message, CodeBlock, Breadcrumb and Table cleanly', () => {
    const onRemove = vi.fn();
    renderWithProviders(
      <div>
        <UI.Breadcrumb>
          <UI.BreadcrumbList>
            <UI.BreadcrumbItem>
              <UI.BreadcrumbLink href="#root">Home</UI.BreadcrumbLink>
            </UI.BreadcrumbItem>
            <UI.BreadcrumbSeparator />
            <UI.BreadcrumbItem>
              <UI.BreadcrumbPage>Kit</UI.BreadcrumbPage>
            </UI.BreadcrumbItem>
          </UI.BreadcrumbList>
        </UI.Breadcrumb>

        <UI.Marker variant="pin" index={1} pastel="mint" />
        <UI.Message role="assistant" copyText="Done" attachments={[{ id: '1', name: 'spec.pdf', sizeBytes: 2048 }]}>
          Ready to deploy
        </UI.Message>
        <UI.Attachment item={{ id: '2', name: 'log.txt', sizeBytes: 512 }} variant="chip" onRemove={onRemove} />
        <UI.CodeBlock code={'const x = 1;\nconst y = 2;'} filename="demo.ts" language="ts" showLineNumbers highlightLines={[2]} />
        <UI.Table>
          <UI.TableHeader>
            <UI.TableRow>
              <UI.TableHead>Name</UI.TableHead>
            </UI.TableRow>
          </UI.TableHeader>
          <UI.TableBody>
            <UI.TableRow>
              <UI.TableCell>Core</UI.TableCell>
            </UI.TableRow>
          </UI.TableBody>
        </UI.Table>
      </div>,
    );

    expect(screen.getByText('Ready to deploy')).toBeTruthy();
    expect(screen.getByText('demo.ts')).toBeTruthy();
    expect(screen.getByText('Core')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Gỡ tệp|Remove file/i }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('mounts the /ui-kit KitRoute page across Core (58), AI & Extras (8), and All (66) tabs cleanly', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/ui-kit']}>
        <LocaleProvider>
          <KitRoute />
        </LocaleProvider>
      </MemoryRouter>,
    );

    // Default tab is Core UI Kit (58 standard components)
    expect(container.querySelectorAll('[data-kit-id]')).toHaveLength(58);

    // Switching to AI & Extras mounts the 8 specialized blocks
    fireEvent.click(screen.getByRole('tab', { name: /AI & Extras/i }));
    expect(container.querySelectorAll('[data-kit-id]')).toHaveLength(8);

    // Switching to All mounts every single one of the 66 cards without runtime errors
    fireEvent.click(screen.getByRole('tab', { name: /Tất cả/i }));
    expect(container.querySelectorAll('[data-kit-id]')).toHaveLength(66);
  }, 15_000);

  it('filters KIT_CATALOG accurately by exact #number and component name without importHint noise', () => {
    // Exact number match: "1" matches only #01 Accordion (not #10..#19, #21, #31...)
    expect(filterKitCatalog(KIT_CATALOG, { query: '1', scope: 'all', category: 'All' }).map((i) => i.id)).toEqual([
      'accordion',
    ]);
    expect(filterKitCatalog(KIT_CATALOG, { query: '#16', scope: 'all', category: 'All' }).map((i) => i.id)).toEqual([
      'checkbox',
    ]);

    // Name match avoids noise from importHint (e.g. "card" does NOT match CheckboxCard)
    expect(filterKitCatalog(KIT_CATALOG, { query: 'card', scope: 'core', category: 'All' }).map((i) => i.id)).toEqual([
      'card',
      'hover-card',
    ]);
    expect(filterKitCatalog(KIT_CATALOG, { query: 'button', scope: 'core', category: 'All' }).map((i) => i.id)).toEqual([
      'button',
      'button-group',
    ]);
    expect(filterKitCatalog(KIT_CATALOG, { query: 'dialog', scope: 'core', category: 'All' }).map((i) => i.id)).toEqual([
      'dialog',
      'alert-dialog',
    ]);
  });

  it('toggles InteractiveAccordion items with number badges cleanly', () => {
    renderWithProviders(
      <UI.InteractiveAccordion
        defaultValue="design"
        items={[
          { id: 'design', number: '01', title: 'Design', content: 'Design copy' },
          { id: 'dev', number: '02', title: 'Development', content: 'Dev copy' },
        ]}
      />,
    );

    expect(screen.getByText('Design copy')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Development/i }));
    expect(screen.getByText('Dev copy')).toBeTruthy();
  });

  it('renders FaqAccordion variant with chevron toggle cleanly', () => {
    renderWithProviders(
      <UI.FaqAccordion
        eyebrow="FAQ"
        title="Your Questions Answered"
        defaultValue="q1"
        items={[
          { id: 'q1', question: 'How is my data secured?', answer: 'Encrypted in transit and at rest.' },
          { id: 'q2', question: 'How does billing work?', answer: 'Monthly transparent invoices.' },
        ]}
      />,
    );

    expect(screen.getByText('Encrypted in transit and at rest.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'How does billing work?' }));
    expect(screen.getByText('Monthly transparent invoices.')).toBeTruthy();
  });

  it('transitions ResolvingAlertBanner through error retry and success states', async () => {
    let calls = 0;
    renderWithProviders(
      <UI.ResolvingAlertBanner
        tone="warning"
        title="Sync pending"
        errorTitle="Sync failed"
        successTitle="Sync complete"
        collapseOnSuccessMs={false}
        action={{
          label: 'Run Sync',
          retryLabel: 'Retry Sync',
          doneLabel: 'Synced',
          onAction: async () => {
            calls += 1;
            if (calls === 1) throw new Error('boom');
          },
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Run Sync' }));
    expect(await screen.findByText('Sync failed')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry Sync' }));
    expect(await screen.findByText('Sync complete')).toBeTruthy();
  });

  it('runs AsyncAlertDialog loading state and confirms cleanly', async () => {
    let resolveConfirm!: () => void;
    const onConfirm = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveConfirm = resolve;
        }),
    );

    renderWithProviders(
      <UI.AsyncAlertDialog
        title="Are you absolutely sure?"
        description="Permanent deletion."
        confirmLabel="Delete repository"
        loadingLabel="Deleting…"
        successLabel="Deleted"
        closeDelayMs={0}
        onConfirm={onConfirm}
        trigger={<UI.Button variant="destructive-soft">Delete Project</UI.Button>}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete Project' }));
    expect(screen.getByText('Are you absolutely sure?')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete repository' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Deleting…')).toBeTruthy();

    resolveConfirm();
  });

  it('switches AspectRatioSelector presets and custom dimensions cleanly', () => {
    const onChange = vi.fn();
    renderWithProviders(<UI.AspectRatioSelector defaultValue="1:1" onValueChange={onChange} />);

    expect(screen.getByText('1024 × 1024')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: '16:9' }));
    expect(screen.getByText('1344 × 768')).toBeTruthy();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ id: '16:9', width: 1344, height: 768 }));

    fireEvent.click(screen.getByRole('radio', { name: '9:16' }));
    expect(screen.getByText('768 × 1344')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /Custom|Tuỳ chỉnh/i }));
    expect(screen.getByText('1440 × 900')).toBeTruthy();
  });

  it('supports Attachment panel safe 2-step delete and built-in preview dialog', () => {
    const onRemove = vi.fn();
    renderWithProviders(
      <UI.AttachmentList
        variant="panel"
        confirmDelete
        onRemove={onRemove}
        items={[
          {
            id: 'att-1',
            name: 'report.csv',
            sizeBytes: 4096,
            mimeType: 'text/csv',
            previewText: 'id,name\n1,Core',
          },
        ]}
      />,
    );

    // Built-in preview dialog opens on Preview click (CSV renders as Table)
    fireEvent.click(screen.getByRole('button', { name: /Xem trước|Preview/i }));
    expect(screen.getByText('Core')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Đóng|Close/i })[0]!);

    // 2-step safe delete: 1st click arms, 2nd click confirms
    fireEvent.click(screen.getByRole('button', { name: /Gỡ tệp|Remove file/i }));
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Xoá$|^Remove$/i }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('fans out AvatarStack on hover/focus and expands +N overflow members inline', () => {
    const members = [
      { id: '1', name: 'Kenji Sato' },
      { id: '2', name: 'Hana Lin' },
      { id: '3', name: 'Mei Tanaka' },
      { id: '4', name: 'Liam Chen' },
    ];

    renderWithProviders(<UI.AvatarStack items={members} max={2} overflowMode="expand" />);

    expect(screen.getByRole('button', { name: 'Kenji Sato' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mei Tanaka' })).toBeNull();

    // Hovering an avatar activates floating tooltip pill and fans out the stack
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Kenji Sato' }));
    expect(screen.getByText('Kenji Sato')).toBeTruthy();

    // Clicking +2 expands hidden members inline
    fireEvent.click(screen.getByRole('button', { name: /\+2/ }));
    expect(screen.getByRole('button', { name: 'Mei Tanaka' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Liam Chen' })).toBeTruthy();
  });

  it('renders all 7 StatusBadge workflow presets with localized labels', () => {
    renderWithProviders(
      <div>
        {UI.BADGE_STATUSES.map((status) => (
          <UI.StatusBadge key={status} status={status} />
        ))}
      </div>,
    );

    expect(screen.getByText(/Chờ xử lý|Pending/i)).toBeTruthy();
    expect(screen.getByText(/Thất bại|Failed/i)).toBeTruthy();
    expect(screen.getByText(/Thành công|Success/i)).toBeTruthy();
    expect(screen.getByText(/Đang thực hiện|In progress/i)).toBeTruthy();
    expect(screen.getByText(/Đang duyệt|In review/i)).toBeTruthy();
    expect(screen.getByText(/Hết hạn|Expired/i)).toBeTruthy();
    expect(screen.getByText(/Đã gửi|Submitted/i)).toBeTruthy();
  });

  it('collapses deep Breadcrumb items with maxItems and triggers ancestor navigation', () => {
    const onHome = vi.fn();
    renderWithProviders(
      <UI.Breadcrumb
        maxItems={3}
        items={[
          { label: 'Home', onClick: onHome },
          { label: 'Workspace' },
          { label: 'Security' },
          { label: 'Components' },
          { label: 'Settings' },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(onHome).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Các mục ẩn|More/i })).toBeTruthy();
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('toggles VoiceMessageBubble playback, speed control, and keyboard seeking', () => {
    renderWithProviders(<UI.VoiceMessageBubble durationSeconds={15} tone="dark" />);

    expect(screen.getByText('15s')).toBeTruthy();
    const playBtn = screen.getByRole('button', { name: /Phát|Play/i });
    fireEvent.click(playBtn);

    // Pause button & speed chip appear once playing
    expect(screen.getByRole('button', { name: /Tạm dừng|Pause/i })).toBeTruthy();
    const speedBtn = screen.getByRole('button', { name: /Tốc độ|speed/i });
    expect(speedBtn.textContent).toBe('1×');
    fireEvent.click(speedBtn);
    expect(speedBtn.textContent).toBe('1.5×');

    // Keyboard seek updates slider value
    const slider = screen.getByRole('slider');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(Number(slider.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(2);
  });

  it('runs SendButton async lifecycle and Button loading state cleanly', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <div>
        <UI.SendButton label="Send" onSend={onSend} resetAfterMs={false} />
        <UI.Button loading loadingLabel="Saving…">Save</UI.Button>
      </div>,
    );

    const loadingBtn = screen.getByRole('button', { name: /Saving…/i });
    expect(loadingBtn.hasAttribute('disabled')).toBe(true);

    const sendBtn = screen.getByRole('button', { name: 'Send' });
    fireEvent.click(sendBtn);

    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText(/Đã gửi|Sent/i)).toBeTruthy());
  });

  it('runs ActionButtonGroup async action and renders overflow dropdown trigger', async () => {
    const onDuplicate = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <UI.ActionButtonGroup
        items={[
          { id: 'share', label: 'Share' },
          { id: 'duplicate', label: 'Duplicate', onClick: onDuplicate },
        ]}
        moreActions={[{ id: 'del', label: 'Delete', variant: 'destructive' }]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    await waitFor(() => expect(onDuplicate).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: /Thao tác khác|More actions/i })).toBeTruthy();
  });

  it('renders RangeCalendar summary and switches EventCalendar views with search filtering', () => {
    renderWithProviders(
      <div>
        <UI.RangeCalendar
          value={{ from: new Date(2026, 11, 30), to: new Date(2027, 0, 24) }}
          defaultMonth={new Date(2026, 11, 1)}
        />
        <UI.EventCalendar
          defaultDate={new Date(2026, 11, 28)}
          defaultEvents={[
            { id: 'e1', title: 'Team sync', date: '2026-12-28', startTime: '09:00', category: 'Meeting', tags: ['Work'] },
            { id: 'e2', title: 'Product demo', date: '2026-12-30', startTime: '15:00', category: 'Meeting', tags: ['Client'] },
          ]}
        />
      </div>,
    );

    // Range summary renders inclusive duration (26 days)
    expect(screen.getByText(/26 ngày|26d/i)).toBeTruthy();

    // Switch EventCalendar from Month → List and filter by search query
    fireEvent.click(screen.getByRole('tab', { name: /Danh sách|List/i }));
    expect(screen.getByText('Team sync')).toBeTruthy();
    expect(screen.getByText('Product demo')).toBeTruthy();

    const searchInput = screen.getByPlaceholderText(/Tìm kiếm sự kiện|Search events/i);
    fireEvent.change(searchInput, { target: { value: 'demo' } });
    expect(screen.queryByText('Team sync')).toBeNull();
    expect(screen.getByText('Product demo')).toBeTruthy();
  });

  it('renders Card variants with interactive, selected, spotlight, and loading states', () => {
    const { container } = renderWithProviders(
      <UI.Card variant="elevated" interactive selected spotlight loading>
        <UI.CardHeader>
          <UI.CardIcon tone="sky">IC</UI.CardIcon>
          <UI.CardTitle>Telemetry Pool</UI.CardTitle>
          <UI.CardDescription>Zero-downtime runtime</UI.CardDescription>
        </UI.CardHeader>
        <UI.CardDivider />
        <UI.CardContent>Healthy</UI.CardContent>
      </UI.Card>,
    );

    const card = container.querySelector('[data-slot="card"]');
    expect(card?.getAttribute('data-variant')).toBe('elevated');
    expect(card?.getAttribute('data-selected')).toBe('true');
    expect(card?.getAttribute('data-loading')).toBe('true');
    expect(screen.getByText('Telemetry Pool')).toBeTruthy();
  });

  it('renders interactive DonutChart, InteractiveBarChart, AreaLineChart ranges, and BarRaceChart stepping', () => {
    renderWithProviders(
      <div>
        <UI.DonutChart
          centerLabel="Total Objections"
          segments={[
            { id: 'a', label: 'Financial', value: 184 },
            { id: 'b', label: 'Product', value: 50 },
          ]}
        />
        <UI.InteractiveBarChart
          metricLabel="[desktop] Value"
          data={[
            { id: '1', shortLabel: 'Oct', fullLabel: 'October', value: 534 },
            { id: '2', shortLabel: 'Nov', fullLabel: 'November', value: 803 },
          ]}
          defaultActiveIndex={1}
          formatDisplay={(v) => `$${v}.00`}
        />
        <UI.AreaLineChart
          ranges={[
            { id: '1h', label: '1H', labels: ['05:00', '06:00'], series: [{ id: 'p', label: 'P', values: [100, 120] }] },
            { id: '24h', label: '24H', labels: ['06:00', '18:00'], series: [{ id: 'p', label: 'P', values: [90, 150] }] },
          ]}
          defaultRangeId="24h"
        />
        <UI.BarRaceChart
          title="Monthly revenue"
          entities={[
            { id: 'd', name: 'Daniel Osei' },
            { id: 'n', name: 'Nora Kim' },
          ]}
          frames={[
            { label: 'Jan 2026', values: { d: 100, n: 200 } },
            { label: 'Feb 2026', values: { d: 300, n: 250 } },
          ]}
        />
      </div>,
    );

    // Donut total
    expect(screen.getByText('234')).toBeTruthy();

    // InteractiveBarChart click switches active column
    expect(screen.getByText('$803.00')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /October/i }));
    expect(screen.getByText('$534.00')).toBeTruthy();

    // AreaLineChart range pill switch
    const btn1h = screen.getByRole('button', { name: '1H' });
    fireEvent.click(btn1h);
    expect(btn1h.getAttribute('aria-pressed')).toBe('true');

    // BarRaceChart steps backward cleanly
    expect(screen.getByText('Feb 2026')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Kỳ trước|Previous period/i }));
    expect(screen.getByText('Jan 2026')).toBeTruthy();
  });

  it('supports Checkbox indeterminate state and CheckboxCard toggling', () => {
    const onChange = vi.fn();
    renderWithProviders(
      <div>
        <UI.Checkbox aria-label="Tri-state" defaultChecked="indeterminate" />
        <UI.CheckboxCard
          id="card-opt"
          title="Security alerts"
          description="Realtime webhook alerts"
          checked={false}
          onCheckedChange={onChange}
        />
      </div>,
    );

    const tri = screen.getByRole('checkbox', { name: 'Tri-state' });
    expect(tri.getAttribute('data-state')).toBe('indeterminate');

    fireEvent.click(screen.getByText('Security alerts'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('toggles CollapsibleTree branches and CollapsibleText read-more disclosure', () => {
    const onSelect = vi.fn();
    renderWithProviders(
      <div>
        <UI.CollapsibleTree
          defaultExpandedIds={['dash']}
          onValueChange={onSelect}
          nodes={[
            {
              id: 'dash',
              label: 'Dashboard',
              children: [{ id: 'rt', label: 'Real-time' }],
            },
            {
              id: 'team',
              label: 'Team',
              children: [{ id: 'members', label: 'Members' }],
            },
          ]}
        />
        <UI.CollapsibleText summary="Short summary line.">
          Detailed expanded continuation text.
        </UI.CollapsibleText>
      </div>,
    );

    // Selecting leaf triggers callback
    fireEvent.click(screen.getByRole('button', { name: 'Real-time' }));
    expect(onSelect).toHaveBeenCalledWith('rt');

    // Expanding collapsed branch reveals nested child
    fireEvent.click(screen.getByRole('button', { name: 'Team' }));
    expect(screen.getByRole('button', { name: 'Members' })).toBeTruthy();

    // CollapsibleText toggles Show more -> Show less
    fireEvent.click(screen.getByRole('button', { name: /Xem thêm|Show more/i }));
    expect(screen.getByText('Detailed expanded continuation text.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Thu gọn|Show less/i })).toBeTruthy();
  });

  it('filters Combobox options by description/email and selects cleanly', () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <UI.Combobox
        value="maya"
        onValueChange={onValueChange}
        searchPlaceholder="Search people"
        options={[
          { value: 'maya', label: 'Maya Chen', description: 'maya@northwind.studio' },
          { value: 'daniel', label: 'Daniel Wilson', description: 'daniel@velalabs.com' },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('combobox'));
    const input = screen.getByPlaceholderText('Search people');
    fireEvent.change(input, { target: { value: 'velalabs' } });

    expect(screen.getByText('Daniel Wilson')).toBeTruthy();
    fireEvent.click(screen.getByText('Daniel Wilson'));
    expect(onValueChange).toHaveBeenCalledWith('daniel');
  });

  it('filters CommandSpotlight split/categorized layouts and runs ActionSearchBar commands', () => {
    const onExecute = vi.fn();
    const onAction = vi.fn();
    renderWithProviders(
      <div>
        <UI.CommandSpotlight
          inline
          layout="split"
          onExecute={onExecute}
          items={[
            { id: 'home', title: 'Home', subtitle: 'Overview', description: 'Live home summary', group: 'GO TO' },
            { id: 'proj', title: 'Projects', subtitle: '12 active', description: 'All workspaces', group: 'GO TO' },
          ]}
        />
        <UI.ActionSearchBar
          placeholder="What's up?"
          onSelect={onAction}
          items={[
            { id: 'sum', title: 'Summarize', source: 'gpt-4o', kind: 'Command' },
            { id: 'tr', title: 'Translate', source: 'gpt-4o', kind: 'Command' },
          ]}
        />
      </div>,
    );

    // Split preview renders active description and updates on hover
    expect(screen.getByText('Live home summary')).toBeTruthy();
    fireEvent.mouseEnter(screen.getByRole('button', { name: /Projects/i }));
    expect(screen.getByText('All workspaces')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Projects/i }));
    expect(onExecute).toHaveBeenCalledTimes(1);

    // ActionSearchBar opens on focus, filters, and executes
    const input = screen.getByPlaceholderText("What's up?");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'trans' } });
    fireEvent.click(screen.getByRole('option', { name: /Translate/i }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('computes Safe Cone geometry accurately and runs SafeConeContextMenu submenu, toggle & async click', async () => {
    // 1. Safe-triangle math (submenu opening to the right)
    const rightTri = UI.buildSafeTriangle(
      { x: 100, y: 150 },
      { left: 220, top: 100, right: 400, bottom: 260, width: 180, height: 160 },
      10,
    );
    expect(rightTri.side).toBe('right');
    expect(UI.isPointInTriangle({ x: 160, y: 180 }, rightTri)).toBe(true);
    expect(UI.isPointInTriangle({ x: 60, y: 150 }, rightTri)).toBe(false);

    // 2. Interactive SafeConeContextMenu lifecycle
    let resolveDup!: () => void;
    const onDuplicate = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDup = resolve;
        }),
    );
    const onConeChange = vi.fn();

    renderWithProviders(
      <UI.SafeConeContextMenu
        showSafeConeOption
        defaultVisualizeSafeCone={false}
        onVisualizeSafeConeChange={onConeChange}
        items={[
          { id: 'undo', label: 'Undo', shortcut: '⌘Z' },
          { id: 'redo', label: 'Redo', shortcut: '⇧⌘Z', disabled: true },
          { id: 'dup', label: 'Duplicate', shortcut: '⌘D', onSelect: onDuplicate },
          {
            type: 'submenu',
            id: 'arrange',
            label: 'Arrange',
            items: [{ id: 'front', label: 'Bring to Front', shortcut: '⌘]' }],
          },
          { id: 'delete', label: 'Delete', variant: 'destructive' },
        ]}
      >
        <div>Right-click target</div>
      </UI.SafeConeContextMenu>,
    );

    // Open menu on contextmenu
    fireEvent.contextMenu(screen.getByText('Right-click target'), { clientX: 80, clientY: 90 });
    expect(screen.getByRole('menuitem', { name: /Undo/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Redo/i }).getAttribute('aria-disabled')).toBe('true');

    // Open submenu via click/pointer
    fireEvent.click(screen.getByRole('menuitem', { name: /Arrange/i }));
    expect(screen.getByRole('menuitem', { name: /Bring to Front/i })).toBeTruthy();

    // Toggle built-in Visualise Safe Cone keeps menu open
    const toggleItem = screen.getByRole('menuitemcheckbox');
    fireEvent.click(toggleItem);
    expect(onConeChange).toHaveBeenCalledWith(true);

    // Async item enters loading -> done -> closes menu
    const dupItem = screen.getByRole('menuitem', { name: /Duplicate/i });
    fireEvent.click(dupItem);
    expect(onDuplicate).toHaveBeenCalledTimes(1);
    expect(dupItem.getAttribute('data-busy-phase')).toBe('loading');

    resolveDup();
    await waitFor(() => {
      expect(screen.queryByRole('menuitem', { name: /Undo/i })).toBeNull();
    });
  });

  it('opens DatePicker pill and DateRangePicker with #12 RangeCalendar presets & summary cleanly', () => {
    const onDateChange = vi.fn();
    const onRangeChange = vi.fn();
    const sampleDate = new Date(2026, 11, 29);

    renderWithProviders(
      <div>
        <UI.DatePicker value={sampleDate} onChange={onDateChange} showTodayAction />
        <UI.DateRangePicker onChange={onRangeChange} showPresets showSummary />
      </div>,
    );

    // DatePicker pill shows formatted date & live day number inside glyph
    const dateTrigger = screen.getByRole('button', { name: /2026/ });
    fireEvent.click(dateTrigger);
    expect(screen.getAllByText(/2026/).length).toBeGreaterThanOrEqual(2);

    // Pick another day in floating calendar
    const day23 = screen.getByRole('button', { name: /23/ });
    fireEvent.click(day23);
    expect(onDateChange).toHaveBeenCalledTimes(1);

    // DateRangePicker opens RangeCalendar with quick presets
    const rangeTrigger = screen.getAllByRole('button').find((b) => b.getAttribute('data-slot') === 'date-range-picker-trigger')!;
    fireEvent.click(rangeTrigger);
    fireEvent.click(screen.getByRole('button', { name: /7 ngày qua|Last 7 days/i }));
    expect(onRangeChange).toHaveBeenCalledTimes(1);
  });
});
