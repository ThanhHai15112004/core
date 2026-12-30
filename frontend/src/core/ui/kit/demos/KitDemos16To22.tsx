import { useMemo, useRef, useState } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import {
  BarChart2,
  Bell,
  Check,
  ChevronDown,
  CreditCard,
  Delete,
  Download,
  FileText,
  Layers,
  LayoutGrid,
  MessageSquare,
  MousePointerClick,
  Plus,
  Settings,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import { formatDuration, formatPercent, formatRate } from '../../../lib/format';
import { CodeBlock, DataTable } from '../../blocks';
import {
  ActionSearchBar,
  Badge,
  Button,
  Checkbox,
  CheckboxCard,
  Collapsible,
  CollapsibleContent,
  CollapsibleText,
  CollapsibleTree,
  CollapsibleTrigger,
  Combobox,
  CommandSpotlight,
  CommandTriggerButton,
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
  Label,
  MultiCombobox,
  SafeConeContextMenu,
  toast,
  type CheckedState,
  type CollapsibleTreeNode,
  type ContextMenuEntry,
} from '../../primitives';
import {
  ACTION_SEARCH_ITEMS,
  CATEGORIZED_COMMAND_ITEMS,
  SPLIT_SPOTLIGHT_ITEMS,
} from '../kit.command-fixtures';
import { KIT_ROWS, KIT_TEXT } from '../kit.fixtures';
import { KitCard } from '../KitCard';
import { INITIAL_INVOICE_ROWS, type DemoInvoiceRow, type DemoInvoiceStatus } from './kit.invoice-fixtures';
import { byKitId as byId } from './kit.media-fixtures';

const COLLAPSIBLE_TREE_NODES: readonly CollapsibleTreeNode[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: <LayoutGrid />,
    children: [
      {
        id: 'analytics',
        label: 'Analytics',
        icon: <BarChart2 />,
        children: [
          { id: 'real-time', label: 'Real-time', icon: <FileText /> },
          { id: 'historical', label: 'Historical', icon: <FileText /> },
        ],
      },
      { id: 'reports', label: 'Reports', icon: <MessageSquare /> },
    ],
  },
  {
    id: 'team',
    label: 'Team',
    icon: <User />,
    children: [
      { id: 'members', label: 'Members', icon: <User /> },
      { id: 'roles', label: 'Roles & RBAC', icon: <Shield /> },
    ],
  },
  { id: 'billing', label: 'Billing', icon: <CreditCard /> },
  { id: 'settings', label: 'Settings', icon: <Settings /> },
  { id: 'notifications', label: 'Notifications', icon: <Bell /> },
];

const OWNER_COMBO_OPTIONS = [
  { value: 'michael', label: 'Michael Carter', description: 'michael@northwind.studio' },
  { value: 'maya', label: 'Maya Chen', description: 'maya@northwind.studio' },
  { value: 'olivia', label: 'Olivia Martinez', description: 'olivia@northwind.studio' },
  { value: 'sarah', label: 'Sarah Anderson', description: 'sarah@northwind.studio' },
  { value: 'daniel', label: 'Daniel Wilson', description: 'daniel@velalabs.com' },
  { value: 'liam', label: 'Liam Patel', description: 'liam@velalabs.com' },
  { value: 'hannah', label: 'Hannah Brooks', description: 'hannah@northwind.studio' },
];

const COMBO_OPTIONS = [
  { value: 'users', label: 'Users & MFA', description: 'Accounts, sessions, credentials', group: 'Identity' },
  { value: 'roles', label: 'Roles & RBAC', description: 'Permissions matrix & PAM', group: 'Identity' },
  { value: 'workflows', label: 'Workflows', description: 'Approvals, Kanban & SLA', group: 'Platform' },
  { value: 'webhooks', label: 'Webhooks', description: 'Outbound & inbound events', group: 'Platform' },
  { value: 'audit', label: 'Audit & Governance', description: 'Logs, compliance, DSAR', group: 'Governance' },
];

const SAMPLE_CODE = `import { Button, Card, DataTable, Trace } from '@core/ui';

export function AuditPanel() {
  return (
    <Card>
      <Button variant="default">Run Verification</Button>
    </Card>
  );
}`;

type Row = (typeof KIT_ROWS)[number];
const col = createColumnHelper<Row>();
const TABLE_COLUMNS = [
  col.accessor('route', { header: KIT_TEXT.table.route, meta: { truncate: true, mono: true } }),
  col.accessor('rps', {
    header: KIT_TEXT.table.rps,
    cell: (c) => formatRate(c.getValue(), 'en'),
    meta: { align: 'right', mono: true, width: '90px' },
  }),
  col.accessor('p95', {
    header: KIT_TEXT.table.p95,
    cell: (c) => formatDuration(c.getValue()),
    meta: { align: 'right', mono: true, width: '90px' },
  }),
  col.accessor('errors', {
    header: KIT_TEXT.table.errors,
    cell: (c) => formatPercent(c.getValue()),
    meta: { align: 'right', mono: true, width: '90px' },
  }),
];

const INVOICE_STATUS_META: Record<
  DemoInvoiceStatus,
  { label: string; pastel: 'mint' | 'amber' | 'rose' }
> = {
  paid: { label: 'Paid', pastel: 'mint' },
  open: { label: 'Open', pastel: 'amber' },
  failed: { label: 'Failed', pastel: 'rose' },
};

const invCol = createColumnHelper<DemoInvoiceRow>();
const INVOICE_COLUMNS = [
  invCol.accessor('invoice', {
    header: 'Invoice',
    meta: { label: 'Invoice', className: 'font-semibold text-fg tabular-nums' },
  }),
  invCol.accessor('customer', {
    header: 'Customer',
    meta: { label: 'Customer', className: 'text-fg' },
  }),
  invCol.accessor('date', {
    header: 'Date',
    sortingFn: (a, b) => a.original.dateSort - b.original.dateSort,
    meta: { label: 'Date', className: 'text-fg-2 tabular-nums' },
  }),
  invCol.accessor('amount', {
    header: 'Amount',
    cell: (c) => `$${c.getValue().toFixed(2)}`,
    meta: { label: 'Amount', align: 'right', className: 'font-medium text-fg tabular-nums' },
  }),
  invCol.accessor('status', {
    header: 'Status',
    cell: (c) => {
      const st = INVOICE_STATUS_META[c.getValue()];
      return (
        <Badge pastel={st.pastel} size="sm" className="gap-1.5 rounded-full px-2.5 font-medium">
          <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
          <span>{st.label}</span>
        </Badge>
      );
    },
    meta: { label: 'Status', width: '130px' },
  }),
];

export function KitDemos16To22({ visibleIds }: { visibleIds: Set<string> }) {
  const [chkCycle, setChkCycle] = useState<CheckedState>('indeterminate');
  const [permChecks, setPermChecks] = useState({ read: true, write: true, exportAudit: false });
  const [cardNotify, setCardNotify] = useState(true);
  const [cardDigest, setCardDigest] = useState(false);
  const [collapsibleOpen, setCollapsibleOpen] = useState(true);
  const [ownerCombo, setOwnerCombo] = useState('maya');
  const [combo, setCombo] = useState('users');
  const [multiCombo, setMultiCombo] = useState<string[]>(['users', 'workflows']);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdCatOpen, setCmdCatOpen] = useState(false);
  const [ctxFlag, setCtxFlag] = useState(true);
  const [ctxWatch, setCtxWatch] = useState(false);
  const [ctxPriority, setCtxPriority] = useState('high');
  const [safeConeVisible, setSafeConeVisible] = useState(true);
  const [canvasState, setCanvasState] = useState({
    rotation: 0,
    flipX: false,
    flipY: false,
    layer: 'Layer 2 / 4',
    lastAction: 'Ready — right-click canvas',
    undoCount: 1,
    redoCount: 0,
  });
  const canvasTriggerRef = useRef<HTMLDivElement | null>(null);
  const [invoices, setInvoices] = useState<DemoInvoiceRow[]>(() => [...INITIAL_INVOICE_ROWS]);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [bulkBusy, setBulkBusy] = useState<'paid' | 'export' | 'delete' | null>(null);
  const [activeRow, setActiveRow] = useState<string | null>(KIT_ROWS[0]?.id ?? null);

  const uniqueCustomers = useMemo(() => new Set(invoices.map((r) => r.customer)).size, [invoices]);

  const handleCreateInvoice = async () => {
    if (creatingInvoice) return;
    setCreatingInvoice(true);
    setInvoiceLoading(true);
    await new Promise((r) => window.setTimeout(r, 520));
    const nextNum = 915 + (invoices.length - INITIAL_INVOICE_ROWS.length);
    const created: DemoInvoiceRow = {
      id: `inv-${nextNum}-${Date.now()}`,
      invoice: `INV-2026-0${nextNum}`,
      customer: 'Northwind Studio',
      date: '29 Sep 2026',
      dateSort: 20260929,
      amount: 149,
      status: 'open',
    };
    setInvoices((prev) => [created, ...prev]);
    setCreatingInvoice(false);
    setInvoiceLoading(false);
    toast.success(`Created ${created.invoice}`);
  };

  const safeConeItems = useMemo<readonly ContextMenuEntry[]>(() => {
    const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
    return [
      {
        id: 'undo',
        label: 'Undo',
        shortcut: '⌘Z',
        disabled: canvasState.undoCount === 0,
        onSelect: () => {
          setCanvasState((s) => ({
            ...s,
            undoCount: Math.max(0, s.undoCount - 1),
            redoCount: s.redoCount + 1,
            lastAction: 'Undid last change',
          }));
          toast.info('Undo (⌘Z)');
        },
      },
      {
        id: 'redo',
        label: 'Redo',
        shortcut: '⇧⌘Z',
        disabled: canvasState.redoCount === 0,
        onSelect: () => {
          setCanvasState((s) => ({
            ...s,
            undoCount: s.undoCount + 1,
            redoCount: Math.max(0, s.redoCount - 1),
            lastAction: 'Redid change',
          }));
          toast.info('Redo (⇧⌘Z)');
        },
      },
      { type: 'separator', id: 'sep-edit' },
      {
        id: 'cut',
        label: 'Cut',
        shortcut: '⌘X',
        onSelect: () => {
          setCanvasState((s) => ({ ...s, undoCount: s.undoCount + 1, redoCount: 0, lastAction: 'Cut to clipboard' }));
          toast.info('Cut (⌘X)');
        },
      },
      {
        id: 'copy',
        label: 'Copy',
        shortcut: '⌘C',
        onSelect: () => {
          setCanvasState((s) => ({ ...s, lastAction: 'Copied layer' }));
          toast.success('Copied (⌘C)');
        },
      },
      {
        id: 'paste',
        label: 'Paste',
        shortcut: '⌘V',
        onSelect: () => {
          setCanvasState((s) => ({ ...s, undoCount: s.undoCount + 1, redoCount: 0, lastAction: 'Pasted layer' }));
          toast.success('Pasted (⌘V)');
        },
      },
      {
        id: 'duplicate',
        label: 'Duplicate',
        shortcut: '⌘D',
        onSelect: async () => {
          await wait(550);
          setCanvasState((s) => ({ ...s, undoCount: s.undoCount + 1, redoCount: 0, lastAction: 'Duplicated Hero Card' }));
          toast.success('Duplicated layer (⌘D)');
        },
      },
      { type: 'separator', id: 'sep-sub' },
      {
        type: 'submenu',
        id: 'arrange',
        label: 'Arrange',
        items: [
          {
            id: 'bring-front',
            label: 'Bring to Front',
            shortcut: '⌘]',
            onSelect: () => {
              setCanvasState((s) => ({ ...s, layer: 'Front (4 / 4)', undoCount: s.undoCount + 1, lastAction: 'Brought to Front' }));
              toast.info('Bring to Front');
            },
          },
          {
            id: 'bring-forward',
            label: 'Bring Forward',
            shortcut: '⌥⌘]',
            onSelect: () => {
              setCanvasState((s) => ({ ...s, layer: 'Layer 3 / 4', undoCount: s.undoCount + 1, lastAction: 'Brought Forward' }));
              toast.info('Bring Forward');
            },
          },
          {
            id: 'send-backward',
            label: 'Send Backward',
            shortcut: '⌥⌘[',
            onSelect: () => {
              setCanvasState((s) => ({ ...s, layer: 'Layer 1 / 4', undoCount: s.undoCount + 1, lastAction: 'Sent Backward' }));
              toast.info('Send Backward');
            },
          },
          {
            id: 'send-back',
            label: 'Send to Back',
            shortcut: '⌘[',
            onSelect: () => {
              setCanvasState((s) => ({ ...s, layer: 'Back (0 / 4)', undoCount: s.undoCount + 1, lastAction: 'Sent to Back' }));
              toast.info('Send to Back');
            },
          },
        ],
      },
      {
        type: 'submenu',
        id: 'transform',
        label: 'Transform',
        items: [
          {
            id: 'flip-h',
            label: 'Flip Horizontal',
            shortcut: '⇧H',
            onSelect: () => {
              setCanvasState((s) => ({ ...s, flipX: !s.flipX, undoCount: s.undoCount + 1, lastAction: 'Flipped Horizontal' }));
            },
          },
          {
            id: 'flip-v',
            label: 'Flip Vertical',
            shortcut: '⇧V',
            onSelect: () => {
              setCanvasState((s) => ({ ...s, flipY: !s.flipY, undoCount: s.undoCount + 1, lastAction: 'Flipped Vertical' }));
            },
          },
          {
            id: 'rotate-cw',
            label: 'Rotate 90° CW',
            shortcut: '⌘R',
            onSelect: () => {
              setCanvasState((s) => ({ ...s, rotation: (s.rotation + 90) % 360, undoCount: s.undoCount + 1, lastAction: 'Rotated +90°' }));
            },
          },
          {
            id: 'rotate-ccw',
            label: 'Rotate 90° CCW',
            shortcut: '⇧⌘R',
            onSelect: () => {
              setCanvasState((s) => ({ ...s, rotation: (s.rotation + 270) % 360, undoCount: s.undoCount + 1, lastAction: 'Rotated -90°' }));
            },
          },
          { type: 'separator', id: 'sep-reset' },
          {
            id: 'reset-transform',
            label: 'Reset Transform',
            onSelect: () => {
              setCanvasState((s) => ({ ...s, rotation: 0, flipX: false, flipY: false, lastAction: 'Transform reset' }));
            },
          },
        ],
      },
      { type: 'separator', id: 'sep-cone' },
      {
        type: 'toggle',
        id: 'visualise-safe-cone',
        label: 'Visualise Safe Cone',
        checked: safeConeVisible,
        keepOpen: true,
        onCheckedChange: (checked) => {
          setSafeConeVisible(checked);
          toast.info(checked ? 'Safe Cone visualizer enabled' : 'Safe Cone visualizer hidden');
        },
      },
      { type: 'separator', id: 'sep-delete' },
      {
        id: 'delete',
        label: 'Delete',
        variant: 'destructive',
        shortcut: <Delete className="size-4" />,
        onSelect: async () => {
          await wait(650);
          setCanvasState((s) => ({ ...s, undoCount: s.undoCount + 1, redoCount: 0, lastAction: 'Deleted selected layer' }));
          toast.error('Deleted layer');
        },
      },
    ];
  }, [canvasState.undoCount, canvasState.redoCount, safeConeVisible]);

  const show = (id: string) => visibleIds.has(id);

  return (
    <>
      {show('checkbox') && (
        <KitCard item={byId('checkbox')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Tri-state Interactive Checkbox (matching 3 reference screenshots) + Parent/Child Group */}
            <div className="space-y-5 lg:col-span-6">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Tri-State Cycle (Unchecked · Checked · Indeterminate)
                  </span>
                  <Badge variant="secondary" size="xs" className="font-mono">
                    {String(chkCycle)}
                  </Badge>
                </div>

                <div className="flex min-h-24 items-center justify-center rounded-2xl border border-border bg-panel-2/35 px-6 py-5">
                  <label
                    htmlFor="chk-tristate"
                    className="inline-flex cursor-pointer select-none items-center gap-3 text-sm font-medium text-fg"
                  >
                    <Checkbox
                      id="chk-tristate"
                      size="lg"
                      checked={chkCycle}
                      onCheckedChange={() => {
                        setChkCycle((prev) =>
                          prev === false ? true : prev === true ? 'indeterminate' : false,
                        );
                      }}
                    />
                    <span>Indeterminate checkbox</span>
                  </label>
                </div>
                <p className="text-xs text-muted">
                  Bấm lặp lại để chuyển lần lượt Unchecked → Checked (vẽ nét tích) → Indeterminate (vẽ nét gạch ngang).
                </p>
              </div>

              {/* Real Parent/Child Permissions Tree */}
              {(() => {
                const values = Object.values(permChecks);
                const allOn = values.every(Boolean);
                const noneOn = values.every((v) => !v);
                const parentState: CheckedState = allOn ? true : noneOn ? false : 'indeterminate';

                return (
                  <div className="space-y-2.5 rounded-xl border border-border bg-panel p-4">
                    <div className="flex items-center gap-2.5">
                      <Checkbox
                        id="chk-perm-all"
                        checked={parentState}
                        onCheckedChange={() => {
                          const next = !allOn;
                          setPermChecks({ read: next, write: next, exportAudit: next });
                        }}
                      />
                      <Label htmlFor="chk-perm-all" className="cursor-pointer font-semibold">
                        All workspace permissions
                      </Label>
                    </div>
                    <div className="ml-6 space-y-2 border-l border-border pl-4">
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="chk-perm-read"
                          checked={permChecks.read}
                          onCheckedChange={(v) => setPermChecks((p) => ({ ...p, read: Boolean(v) }))}
                        />
                        <Label htmlFor="chk-perm-read" className="cursor-pointer font-normal">
                          Read resources &amp; telemetry
                        </Label>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="chk-perm-write"
                          checked={permChecks.write}
                          onCheckedChange={(v) => setPermChecks((p) => ({ ...p, write: Boolean(v) }))}
                        />
                        <Label htmlFor="chk-perm-write" className="cursor-pointer font-normal">
                          Modify configuration policies
                        </Label>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="chk-perm-export"
                          checked={permChecks.exportAudit}
                          onCheckedChange={(v) => setPermChecks((p) => ({ ...p, exportAudit: Boolean(v) }))}
                        />
                        <Label htmlFor="chk-perm-export" className="cursor-pointer font-normal">
                          Export immutable audit logs
                        </Label>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Right: Sizes, Disabled States & Selectable CheckboxCard */}
            <div className="space-y-4 border-t border-border pt-5 lg:col-span-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Sizes &amp; Disabled States
                </div>
                <div className="flex flex-wrap items-center gap-5">
                  <div className="flex items-center gap-2">
                    <Checkbox id="chk-sz-sm" size="sm" defaultChecked />
                    <Label htmlFor="chk-sz-sm">Small</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox id="chk-sz-def" defaultChecked />
                    <Label htmlFor="chk-sz-def">Default</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox id="chk-sz-lg" size="lg" defaultChecked="indeterminate" />
                    <Label htmlFor="chk-sz-lg">Large</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox id="chk-dis" disabled checked />
                    <Label htmlFor="chk-dis" className="opacity-50">Disabled</Label>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 border-t border-border pt-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Selectable CheckboxCard
                </div>
                <div className="space-y-2.5">
                  <CheckboxCard
                    id="chk-card-1"
                    checked={cardNotify}
                    onCheckedChange={(v) => setCardNotify(Boolean(v))}
                    title="Real-time security alerts"
                    description="Receive webhook and email notifications on critical auth events."
                    trailing={<Badge pastel="mint" size="xs">Recommended</Badge>}
                  />
                  <CheckboxCard
                    id="chk-card-2"
                    checked={cardDigest}
                    onCheckedChange={(v) => setCardDigest(Boolean(v))}
                    title="Weekly telemetry digest"
                    description="Automated p95 latency and uptime summary every Monday 08:00."
                  />
                </div>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('code-block') && (
        <KitCard item={byId('code-block')}>
          <CodeBlock
            code={SAMPLE_CODE}
            filename="AuditPanel.tsx"
            language="tsx"
            showLineNumbers
            highlightLines={[1, 6]}
          />
        </KitCard>
      )}

      {show('collapsible') && (
        <KitCard item={byId('collapsible')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Pattern 1: Nested Collapsible Navigation Tree (Screenshot 1) */}
            <div className="space-y-2.5 lg:col-span-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Multi-Level Collapsible Tree
              </div>
              <CollapsibleTree
                nodes={COLLAPSIBLE_TREE_NODES}
                defaultValue="real-time"
                defaultExpandedIds={['dashboard', 'analytics']}
                onValueChange={(id) => toast.info(`Selected ${id}`)}
                className="max-w-xs"
              />
            </div>

            {/* Pattern 2 + Pattern 3: Read-More Text Card & Outlined Toggle Disclosure */}
            <div className="space-y-5 border-t border-border pt-5 lg:col-span-7 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Expandable Text (Show more / Show less)
                </div>
                <CollapsibleText
                  summary="ReUI is a free toolkit offering complete CRUD (Create, Read, Update, Delete) examples for real-world projects use cases."
                >
                  Unlike libraries that address specific parts of CRUD, ReUI delivers end-to-end solutions, making it an essential tool for building the core functionality of any application.
                </CollapsibleText>
              </div>

              <div className="space-y-2.5 border-t border-border pt-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Outlined Toggle Disclosure
                </div>
                <Collapsible open={collapsibleOpen} onOpenChange={setCollapsibleOpen} className="space-y-2.5">
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="outline"
                      className="h-10 gap-2.5 rounded-xl bg-panel px-4 font-medium shadow-xs"
                    >
                      <span>Toggle</span>
                      <ChevronDown
                        className={`size-4 transition-[rotate,transform] duration-200 ease-[var(--ease-spring-smooth)] ${
                          collapsibleOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="rounded-xl border border-border bg-panel px-4 py-3.5 text-sm text-fg-2 shadow-xs">
                      Content — Runtime environment overrides and collapsible panels animate smoothly without layout jank.
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('combobox') && (
        <KitCard item={byId('combobox')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Hero: Owner People Search Combobox matching reference */}
            <div className="space-y-2.5 lg:col-span-6">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                People Search Combobox (Name &amp; Email Filter)
              </div>
              <div className="rounded-2xl border border-border bg-panel-2/35 p-5">
                <div className="mx-auto max-w-md space-y-1.5">
                  <Label htmlFor="combo-owner" className="text-sm font-semibold text-fg">
                    Owner
                  </Label>
                  <Combobox
                    id="combo-owner"
                    options={OWNER_COMBO_OPTIONS}
                    value={ownerCombo}
                    onValueChange={setOwnerCombo}
                    placeholder="Select owner…"
                    searchPlaceholder="Search people"
                  />
                </div>
              </div>
              <p className="text-xs text-muted">
                Bấm vào ô Owner để tìm theo tên (vd. Maya) hoặc theo tên miền email (vd. velalabs), có dấu tích gọn bên phải.
              </p>
            </div>

            {/* Right: Grouped Combobox & Removable-Chip MultiCombobox */}
            <div className="space-y-4 border-t border-border pt-5 lg:col-span-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Grouped Single Combobox (Clearable)
                </Label>
                <Combobox
                  options={COMBO_OPTIONS}
                  value={combo}
                  onValueChange={setCombo}
                  clearable
                  searchPlaceholder="Search modules…"
                />
              </div>

              <div className="space-y-1.5 border-t border-border pt-3.5">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted">
                  MultiCombobox (Inline Removable Chips)
                </Label>
                <MultiCombobox
                  options={COMBO_OPTIONS}
                  values={multiCombo}
                  onValuesChange={setMultiCombo}
                  searchPlaceholder="Filter modules…"
                />
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('command') && (
        <KitCard item={byId('command')}>
          <div className="space-y-6">
            {/* Row 1: Floating Pill Trigger (Screenshot 1) + Inline Action Search Bar (Screenshots 3 & 4) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Spotlight Pill Trigger (Opens Modal)
                </div>
                <div className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-panel-2/35 px-5 py-6">
                  <CommandTriggerButton onClick={() => setCmdOpen(true)} />
                  <Button size="xs" variant="ghost" onClick={() => setCmdCatOpen(true)}>
                    Open Categorized Palette Dialog
                  </Button>
                </div>
                <p className="text-xs text-muted">
                  Bấm nút viên thuốc Search ⌘K để bật Spotlight 2 cột dạng Modal, hoặc dùng trực tiếp 2 bảng nhúng bên dưới.
                </p>

                <CommandSpotlight
                  layout="split"
                  open={cmdOpen}
                  onOpenChange={setCmdOpen}
                  items={SPLIT_SPOTLIGHT_ITEMS}
                  onExecute={(it) => toast.success(`Executed: ${it.title}`)}
                />
                <CommandSpotlight
                  layout="categorized"
                  open={cmdCatOpen}
                  onOpenChange={setCmdCatOpen}
                  items={CATEGORIZED_COMMAND_ITEMS}
                  onAskAi={(q) => toast.info(`Ask AI: ${q}`)}
                  onExecute={(it) => toast.success(`Executed: ${it.title}`)}
                />
              </div>

              <div className="space-y-3 border-t border-border pt-5 lg:col-span-7 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Inline Action Search Bar (Focus Dropdown)
                </div>
                <div className="flex min-h-32 items-start justify-center rounded-2xl border border-border bg-panel-2/35 px-5 py-6">
                  <ActionSearchBar
                    label="Search Commands"
                    placeholder="What's up?"
                    items={ACTION_SEARCH_ITEMS}
                    onSelect={(it) => toast.success(`Running ${it.title}`)}
                  />
                </div>
                <p className="text-xs text-muted">
                  Bấm vào ô &quot;What&apos;s up?&quot; để xổ menu lệnh có icon màu, nguồn phụ và điều hướng bằng ↑ / ↓ / Enter / Esc.
                </p>
              </div>
            </div>

            {/* Row 2: Live Split-Pane Command Spotlight with Dynamic Preview (Screenshot 2) */}
            <div className="space-y-2.5 border-t border-border pt-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Split-Pane Spotlight with Live Preview (Hover or ↑ / ↓)
              </div>
              <CommandSpotlight
                inline
                layout="split"
                items={SPLIT_SPOTLIGHT_ITEMS}
                onExecute={(it) => toast.success(`Opened ${it.title}`)}
              />
            </div>

            {/* Row 3: Categorized Command Center with Favorites + Category Pills + Ask AI (Screenshot 5) */}
            <div className="space-y-2.5 border-t border-border pt-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Categorized Command Center (Favorites · Category Pills · Ask AI Tab)
              </div>
              <CommandSpotlight
                inline
                layout="categorized"
                items={CATEGORIZED_COMMAND_ITEMS}
                onAskAi={(q) => toast.info(`Ask AI: ${q}`)}
                onExecute={(it) => toast.success(`Executed ${it.title}`)}
              />
            </div>
          </div>
        </KitCard>
      )}

      {show('context-menu') && (
        <KitCard item={byId('context-menu')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Safe-Cone Desktop Context Menu (matches reference screenshot) */}
            <div className="space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Safe-Cone Desktop Context Menu
                  </span>
                  <Badge pastel={safeConeVisible ? 'mint' : 'neutral'} size="xs">
                    {safeConeVisible ? 'Safe Cone ON' : 'Safe Cone OFF'}
                  </Badge>
                </div>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    const node = canvasTriggerRef.current;
                    if (!node) return;
                    const rect = node.getBoundingClientRect();
                    node.dispatchEvent(
                      new MouseEvent('contextmenu', {
                        bubbles: true,
                        cancelable: true,
                        clientX: rect.left + Math.min(rect.width * 0.36, 180),
                        clientY: rect.top + 36,
                      }),
                    );
                  }}
                >
                  <MousePointerClick className="size-3.5" />
                  Preview Menu
                </Button>
              </div>

              <SafeConeContextMenu
                items={safeConeItems}
                visualizeSafeCone={safeConeVisible}
                onVisualizeSafeConeChange={setSafeConeVisible}
                className="rounded-2xl"
              >
                <div
                  ref={canvasTriggerRef}
                  className="ui-dot-grid relative flex min-h-72 flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border border-border-strong/80 bg-panel-2/40 p-6 transition-colors hover:border-fg/30"
                >
                  {/* Target layer preview reflecting live Arrange / Transform actions */}
                  <div
                    style={{
                      transform: `rotate(${canvasState.rotation}deg) scaleX(${canvasState.flipX ? -1 : 1}) scaleY(${canvasState.flipY ? -1 : 1})`,
                    }}
                    className="flex items-center gap-3 rounded-xl border border-border-strong bg-panel/95 px-4 py-3 shadow-sm transition-transform duration-200 ease-out"
                  >
                    <span className="flex size-9 items-center justify-center rounded-lg bg-primary-subtle text-primary">
                      <Layers className="size-4" />
                    </span>
                    <div className="text-left">
                      <div className="text-sm font-semibold text-fg">Hero Frame</div>
                      <div className="font-mono text-2xs text-muted">
                        {`${canvasState.layer} · ${canvasState.rotation}°`}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-1 text-center">
                    <span className="text-xs font-medium text-muted">
                      Right-click anywhere on this canvas
                    </span>
                    <span className="font-mono text-2xs text-faint">
                      {canvasState.lastAction}
                    </span>
                  </div>
                </div>
              </SafeConeContextMenu>

              <p className="text-xs text-muted">
                Nhấp chuột phải vào vùng lưới chấm (hoặc bấm Preview Menu), rê vào <strong>Arrange</strong> hoặc <strong>Transform</strong> rồi rê chéo sang submenu để xem tam giác nón an toàn giữ submenu không bị tuột. Bấm <strong>Duplicate</strong> hoặc <strong>Delete</strong> để xem hiệu ứng loading → dấu tích xanh.
              </p>
            </div>

            {/* Right: Standard Composable Radix ContextMenu with Async Action */}
            <div className="space-y-3 border-t border-border pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Composable Primitives (Checkbox · Radio · Async)
              </div>

              <ContextMenu>
                <ContextMenuTrigger className="ui-dot-grid flex min-h-72 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong bg-bg/70 p-6 text-center transition-colors hover:border-fg/35">
                  <span className="text-sm font-medium text-fg">Right-click this card</span>
                  <span className="text-xs text-muted">
                    {`Pinned: ${ctxFlag ? 'Yes' : 'No'} · Watch: ${ctxWatch ? 'On' : 'Off'} · Priority: ${ctxPriority}`}
                  </span>
                </ContextMenuTrigger>
                <ContextMenuContent className="min-w-56">
                  <ContextMenuLabel>Row Actions</ContextMenuLabel>
                  <ContextMenuItem onSelect={() => toast.info('Inspected details')}>
                    Inspect Details <ContextMenuShortcut>⌘I</ContextMenuShortcut>
                  </ContextMenuItem>
                  <ContextMenuItem
                    onAsyncSelect={async () => {
                      await new Promise((r) => window.setTimeout(r, 600));
                      toast.success('Snapshot synced');
                    }}
                  >
                    Sync Snapshot <ContextMenuShortcut>⌘S</ContextMenuShortcut>
                  </ContextMenuItem>
                  <ContextMenuSub>
                    <ContextMenuSubTrigger>Share &amp; Export</ContextMenuSubTrigger>
                    <ContextMenuSubContent className="min-w-44">
                      <ContextMenuItem onSelect={() => toast.success('Copied permalink')}>
                        Copy Permalink <ContextMenuShortcut>⇧⌘C</ContextMenuShortcut>
                      </ContextMenuItem>
                      <ContextMenuItem onSelect={() => toast.info('Exported JSON')}>
                        Export JSON
                      </ContextMenuItem>
                      <ContextMenuItem onSelect={() => toast.info('Exported CSV')}>
                        Export CSV
                      </ContextMenuItem>
                    </ContextMenuSubContent>
                  </ContextMenuSub>
                  <ContextMenuSeparator />
                  <ContextMenuCheckboxItem checked={ctxFlag} onCheckedChange={(v) => setCtxFlag(Boolean(v))}>
                    Pin to top
                  </ContextMenuCheckboxItem>
                  <ContextMenuCheckboxItem checked={ctxWatch} onCheckedChange={(v) => setCtxWatch(Boolean(v))}>
                    Watch updates
                  </ContextMenuCheckboxItem>
                  <ContextMenuSeparator />
                  <ContextMenuLabel>Priority</ContextMenuLabel>
                  <ContextMenuRadioGroup value={ctxPriority} onValueChange={setCtxPriority}>
                    <ContextMenuRadioItem value="normal">Normal</ContextMenuRadioItem>
                    <ContextMenuRadioItem value="high">High</ContextMenuRadioItem>
                    <ContextMenuRadioItem value="critical">Critical</ContextMenuRadioItem>
                  </ContextMenuRadioGroup>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    variant="destructive"
                    onAsyncSelect={async () => {
                      await new Promise((r) => window.setTimeout(r, 650));
                      toast.error('Entry deleted');
                    }}
                  >
                    Delete Entry <ContextMenuShortcut><Delete /></ContextMenuShortcut>
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>

              <p className="text-xs text-muted">
                Dùng bộ nguyên tử Radix <code>ContextMenu*</code> khi cần Checkbox, RadioGroup, Submenu hoặc <code>onAsyncSelect</code> tích hợp sẵn Spinner.
              </p>
            </div>
          </div>
        </KitCard>
      )}

      {show('data-table') && (
        <KitCard item={byId('data-table')}>
          <div className="space-y-6">
            {/* Pattern 1: Modern Invoices Data Table (Card · Search · Columns · Checkboxes · Pagination) */}
            <DataTable
              title="Invoices"
              subtitle={`September 2026 · ${invoices.length} invoices from ${uniqueCustomers} customers`}
              density="comfortable"
              searchable
              searchPlaceholder="Search invoices"
              columnToggle
              selectable
              pageSize={7}
              loading={invoiceLoading}
              data={invoices}
              columns={INVOICE_COLUMNS}
              getRowId={(r) => r.id}
              headerAction={
                <Button
                  size="sm"
                  loading={creatingInvoice}
                  loadingLabel="Creating…"
                  onClick={handleCreateInvoice}
                  className="h-9 rounded-xl px-3.5"
                >
                  <Plus className="size-4" />
                  New invoice
                </Button>
              }
              selectionActions={(selected, clear) => (
                <>
                  <Button
                    size="xs"
                    variant="outline"
                    loading={bulkBusy === 'paid'}
                    onClick={async () => {
                      setBulkBusy('paid');
                      setInvoiceLoading(true);
                      await new Promise((r) => window.setTimeout(r, 450));
                      const ids = new Set(selected.map((s) => s.id));
                      setInvoices((prev) => prev.map((row) => (ids.has(row.id) ? { ...row, status: 'paid' } : row)));
                      setBulkBusy(null);
                      setInvoiceLoading(false);
                      clear();
                      toast.success(`Marked ${selected.length} invoice(s) as Paid`);
                    }}
                  >
                    <Check className="size-3.5" />
                    Mark Paid
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    loading={bulkBusy === 'export'}
                    onClick={async () => {
                      setBulkBusy('export');
                      await new Promise((r) => window.setTimeout(r, 420));
                      setBulkBusy(null);
                      toast.info(`Exported ${selected.length} invoice(s) to CSV`);
                    }}
                  >
                    <Download className="size-3.5" />
                    Export
                  </Button>
                  <Button
                    size="xs"
                    variant="destructive-soft"
                    loading={bulkBusy === 'delete'}
                    onClick={async () => {
                      setBulkBusy('delete');
                      setInvoiceLoading(true);
                      await new Promise((r) => window.setTimeout(r, 480));
                      const ids = new Set(selected.map((s) => s.id));
                      setInvoices((prev) => prev.filter((row) => !ids.has(row.id)));
                      setBulkBusy(null);
                      setInvoiceLoading(false);
                      clear();
                      toast.error(`Removed ${selected.length} invoice(s)`);
                    }}
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </Button>
                </>
              )}
            />

            {/* Pattern 2: Compact Operational Density (Monitoring / High-density Tables) */}
            <div className="space-y-2.5 border-t border-border pt-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Compact Operational Density (Row Tone · Active Drawer State)
                </span>
                <Badge variant="secondary" size="xs" className="font-mono">
                  {activeRow ? `Active: ${activeRow}` : 'None'}
                </Badge>
              </div>
              <DataTable
                framed
                data={KIT_ROWS}
                columns={TABLE_COLUMNS}
                getRowId={(r) => r.id}
                onRowClick={(r) => setActiveRow(r.id)}
                activeRowId={activeRow}
                rowTone={(r) => (r.errors > 1 ? 'crit' : undefined)}
                initialSorting={[{ id: 'p95', desc: true }]}
              />
            </div>
          </div>
        </KitCard>
      )}
    </>
  );
}
