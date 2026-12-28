import { useState } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import {
  BarChart2,
  Bell,
  ChevronDown,
  CreditCard,
  FileText,
  LayoutGrid,
  MessageSquare,
  Settings,
  Shield,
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
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
  Label,
  MultiCombobox,
  toast,
  type CheckedState,
  type CollapsibleTreeNode,
} from '../../primitives';
import {
  ACTION_SEARCH_ITEMS,
  CATEGORIZED_COMMAND_ITEMS,
  SPLIT_SPOTLIGHT_ITEMS,
} from '../kit.command-fixtures';
import { KIT_ROWS, KIT_TEXT } from '../kit.fixtures';
import { KitCard } from '../KitCard';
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
  const [activeRow, setActiveRow] = useState<string | null>(KIT_ROWS[0]?.id ?? null);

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
          <ContextMenu>
            <ContextMenuTrigger className="flex h-24 items-center justify-center rounded-xl border border-dashed border-border-strong bg-bg text-xs text-muted">
              Right-click anywhere in this box
            </ContextMenuTrigger>
            <ContextMenuContent>
              <ContextMenuLabel>Row Actions</ContextMenuLabel>
              <ContextMenuItem onSelect={() => toast.info('Inspected')}>
                Inspect Details <ContextMenuShortcut>⌘I</ContextMenuShortcut>
              </ContextMenuItem>
              <ContextMenuCheckboxItem checked={ctxFlag} onCheckedChange={(v) => setCtxFlag(Boolean(v))}>
                Pin to top
              </ContextMenuCheckboxItem>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive">Delete Entry</ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        </KitCard>
      )}

      {show('data-table') && (
        <KitCard item={byId('data-table')}>
          <DataTable
            data={KIT_ROWS}
            columns={TABLE_COLUMNS}
            getRowId={(r) => r.id}
            onRowClick={(r) => setActiveRow(r.id)}
            activeRowId={activeRow}
            rowTone={(r) => (r.errors > 1 ? 'crit' : undefined)}
            initialSorting={[{ id: 'p95', desc: true }]}
          />
        </KitCard>
      )}
    </>
  );
}
