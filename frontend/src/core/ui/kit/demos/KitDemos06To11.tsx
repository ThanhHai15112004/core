import { useState } from 'react';
import {
  Archive,
  CopyPlus,
  Download,
  Folder,
  FolderInput,
  Home,
  KeyRound,
  LayoutGrid,
  Link2,
  Plus,
  Settings,
  Shield,
  Slash,
  Trash2,
} from 'lucide-react';
import {
  Bubble,
  BubbleContent,
  BubbleFooter,
  BubbleHeader,
  VoiceMessageBubble,
} from '../../blocks';
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '../../layout';
import {
  ActionButtonGroup,
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
  AvatarStack,
  BADGE_STATUSES,
  Badge,
  Button,
  ButtonGroup,
  ButtonGroupSeparator,
  ButtonGroupText,
  SendButton,
  StatusBadge,
  toast,
  type AvatarStackItem,
  type BadgeStatus,
} from '../../primitives';
import { KitCard } from '../KitCard';
import { byKitId as byId } from './kit.media-fixtures';

const makeInkPortrait = (hair: string, outfit: string, extras = '') =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#f4f4f5"/>${outfit}<circle cx="40" cy="36" r="14" fill="#ffffff" stroke="#18181b" stroke-width="2.2"/>${hair}<circle cx="35.5" cy="35" r="1.4" fill="#18181b"/><circle cx="44.5" cy="35" r="1.4" fill="#18181b"/><path d="M37 41.5 Q40 43.8 43 41.5" fill="none" stroke="#18181b" stroke-width="1.8" stroke-linecap="round"/>${extras}</svg>`,
  )}`;

const AVATAR_STACK_MEMBERS: AvatarStackItem[] = [
  {
    id: 'av-1',
    name: 'Kenji Sato',
    src: makeInkPortrait(
      '<path d="M26 33 Q27 18 40 18 Q53 18 54 33 Q48 25 40 26 Q32 25 26 33 Z" fill="#18181b"/><circle cx="40" cy="17" r="6" fill="#18181b"/>',
      '<path d="M16 80 Q18 57 40 57 Q62 57 64 80 Z" fill="#ffffff" stroke="#18181b" stroke-width="2.2"/><path d="M32 58 Q40 66 48 58" fill="none" stroke="#18181b" stroke-width="2"/>',
      '<circle cx="35.5" cy="35" r="4" fill="none" stroke="#18181b" stroke-width="1.6"/><circle cx="44.5" cy="35" r="4" fill="none" stroke="#18181b" stroke-width="1.6"/><line x1="39.5" y1="35" x2="40.5" y2="35" stroke="#18181b" stroke-width="1.6"/>',
    ),
    tone: 'sky',
    status: 'online',
  },
  {
    id: 'av-2',
    name: 'Hana Lin',
    src: makeInkPortrait(
      '<path d="M23 47 Q22 20 40 19 Q58 20 57 47 Q53 31 46 27 Q35 26 28 36 Z" fill="#18181b"/>',
      '<path d="M16 80 Q18 57 40 57 Q62 57 64 80 Z" fill="#ffffff" stroke="#18181b" stroke-width="2.2"/><path d="M37 59 L43 59 L42 78 L38 78 Z" fill="#18181b"/>',
    ),
    tone: 'rose',
    status: 'online',
  },
  {
    id: 'av-3',
    name: 'Mei Tanaka',
    src: makeInkPortrait(
      '<path d="M25 38 Q25 18 41 18 Q55 19 55 37 Q49 27 40 27 Q31 28 25 38 Z" fill="#18181b"/>',
      '<path d="M16 80 Q18 57 40 57 Q62 57 64 80 Z" fill="#ffffff" stroke="#18181b" stroke-width="2.2"/><path d="M33 58 Q40 62 47 58" fill="none" stroke="#18181b" stroke-width="1.8"/>',
      '<circle cx="35.5" cy="35" r="4.2" fill="none" stroke="#18181b" stroke-width="1.5"/><circle cx="44.5" cy="35" r="4.2" fill="none" stroke="#18181b" stroke-width="1.5"/><line x1="39.7" y1="35" x2="40.3" y2="35" stroke="#18181b" stroke-width="1.5"/>',
    ),
    tone: 'mint',
    status: 'online',
  },
  {
    id: 'av-4',
    name: 'Leo Park',
    src: makeInkPortrait(
      '<path d="M25 33 Q24 22 33 21 Q36 14 43 18 Q51 14 54 24 Q56 29 53 34 Q48 25 40 26 Q32 25 25 33 Z" fill="#18181b"/>',
      '<path d="M16 80 Q18 57 40 57 Q62 57 64 80 Z" fill="#ffffff" stroke="#18181b" stroke-width="2.2"/>',
    ),
    tone: 'amber',
    status: 'away',
  },
  {
    id: 'av-5',
    name: 'Zoe Vance',
    src: makeInkPortrait(
      '<circle cx="25" cy="22" r="7" fill="#18181b"/><circle cx="55" cy="22" r="7" fill="#18181b"/><path d="M27 32 Q31 21 40 21 Q49 21 53 32 Q46 26 40 26 Q34 26 27 32 Z" fill="#18181b"/>',
      '<path d="M16 80 Q18 57 40 57 Q62 57 64 80 Z" fill="#18181b"/><path d="M41 62 L36 70 L41 70 L39 77 L45 68 L40 68 Z" fill="#ffffff"/>',
      '<rect x="31" y="32" width="8" height="5.5" rx="2" fill="none" stroke="#18181b" stroke-width="1.6"/><rect x="41" y="32" width="8" height="5.5" rx="2" fill="none" stroke="#18181b" stroke-width="1.6"/>',
    ),
    tone: 'violet',
    status: 'online',
  },
  { id: 'av-6', name: 'Liam Chen', role: 'Platform Lead', initials: 'LC', tone: 'sky', status: 'online' },
  { id: 'av-7', name: 'Nora Ortiz', role: 'Product Design', initials: 'NO', tone: 'rose', status: 'away' },
  { id: 'av-8', name: 'Yuki Mori', role: 'SRE Architect', initials: 'YM', tone: 'mint', status: 'busy' },
];

export function KitDemos06To11({ visibleIds }: { visibleIds: Set<string> }) {
  const [cycleStatusIdx, setCycleStatusIdx] = useState(3);
  const [crumbDepth, setCrumbDepth] = useState<number>(3);
  const [btnLoading, setBtnLoading] = useState(false);
  const [sendFailOnce, setSendFailOnce] = useState(0);

  const show = (id: string) => visibleIds.has(id);

  return (
    <>
      {show('avatar') && (
        <KitCard item={byId('avatar')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Hero: Interactive Spring Fan-out AvatarStack (matches 21st.dev reference) */}
            <div className="space-y-2 lg:col-span-7">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Interactive Avatar Stack (Hover Fan-Out · Floating Pill · +3 Expand)
              </div>
              <div className="flex min-h-32 items-center justify-center overflow-x-auto rounded-2xl border border-border bg-panel-2/35 py-4 pr-28 pl-8">
                <AvatarStack
                  items={AVATAR_STACK_MEMBERS}
                  max={5}
                  size="lg"
                  overflowMode="expand"
                  showStatus={false}
                  onSelect={(member) => toast.info(`Selected ${member.name}`)}
                />
              </div>
              <p className="text-xs text-muted">
                Rê chuột hoặc Tab qua từng avatar để xem hàng bung giãn mượt bằng GPU và nổi nhãn tên. Bấm +3 để mở rộng toàn bộ thành viên.
              </p>
            </div>

            {/* Secondary: Sizes, Live Status Badges, Pastel Tones & Popover Directory */}
            <div className="space-y-4 border-t border-border pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Sizes &amp; Status Badges
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar size="xs">
                    <AvatarFallback tone="sky">XS</AvatarFallback>
                  </Avatar>
                  <Avatar size="sm">
                    <AvatarFallback tone="mint">SM</AvatarFallback>
                    <AvatarBadge status="online" />
                  </Avatar>
                  <Avatar>
                    <AvatarImage src={AVATAR_STACK_MEMBERS[2]?.src} alt="Mei Tanaka" />
                    <AvatarFallback tone="accent">MT</AvatarFallback>
                    <AvatarBadge status="online" pulse />
                  </Avatar>
                  <Avatar size="lg">
                    <AvatarFallback tone="amber">LG</AvatarFallback>
                    <AvatarBadge status="away" />
                  </Avatar>
                  <Avatar size="xl">
                    <AvatarFallback tone="rose">XL</AvatarFallback>
                    <AvatarBadge status="busy" />
                  </Avatar>
                </div>
              </div>

              <div className="space-y-1 border-t border-border pt-3.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Overflow Popover Mode &amp; Pastel Tones
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <AvatarStack
                    items={AVATAR_STACK_MEMBERS}
                    max={4}
                    size="default"
                    overflowMode="popover"
                    onSelect={(member) => toast.info(`Opened ${member.name}`)}
                  />
                  <AvatarGroup>
                    <Avatar size="sm"><AvatarFallback tone="mint">AN</AvatarFallback></Avatar>
                    <Avatar size="sm"><AvatarFallback tone="sky">BI</AvatarFallback></Avatar>
                    <Avatar size="sm"><AvatarFallback tone="violet">CH</AvatarFallback></Avatar>
                    <AvatarGroupCount className="size-8 text-2xs">+5</AvatarGroupCount>
                  </AvatarGroup>
                </div>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('badge') && (
        <KitCard item={byId('badge')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Hero: 7 Soft-Pastel Workflow Status Badges (exact 3-row composition from reference) */}
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Workflow Status Badges (Soft Pastel · Animated Icons)
                </span>
                <button
                  type="button"
                  onClick={() => setCycleStatusIdx((i) => (i + 1) % BADGE_STATUSES.length)}
                  className="inline-flex items-center gap-1.5 text-xs text-muted transition-colors hover:text-fg"
                >
                  <span>Cycle:</span>
                  <StatusBadge
                    status={BADGE_STATUSES[cycleStatusIdx] as BadgeStatus}
                    size="sm"
                    interactive
                  />
                </button>
              </div>

              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-panel-2/35 px-5 py-7">
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <StatusBadge status="pending" size="lg" interactive />
                  <StatusBadge status="failed" size="lg" interactive />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <StatusBadge status="success" size="lg" interactive />
                  <StatusBadge status="in_progress" size="lg" interactive />
                  <StatusBadge status="in_review" size="lg" interactive />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <StatusBadge status="expired" size="lg" interactive />
                  <StatusBadge status="submitted" size="lg" interactive />
                </div>
              </div>
              <p className="text-xs text-muted">
                Tự dịch VI/EN, tự cân màu pastel Light/Dark; icon In progress xoay mượt GPU và In review nhịp nhẹ. Bấm nút Cycle góc trên để xem chuyển trạng thái.
              </p>
            </div>

            {/* Right: Canonical Shadcn Variants, Semantic Tones & Compact Sizes */}
            <div className="space-y-4 border-t border-border pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Canonical Variants
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="default">Default</Badge>
                  <Badge variant="secondary">Secondary</Badge>
                  <Badge variant="outline">Outline</Badge>
                  <Badge variant="destructive">Destructive</Badge>
                  <Badge variant="ghost">Ghost</Badge>
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  System Semantic Tones
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="ok">Healthy</Badge>
                  <Badge tone="warn">Warning</Badge>
                  <Badge tone="crit">Critical</Badge>
                  <Badge tone="info">Info</Badge>
                  <Badge tone="unknown">Unknown</Badge>
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Sizes &amp; Pill Shape
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="success" size="xs" shape="pill" />
                  <StatusBadge status="in_progress" size="sm" shape="pill" />
                  <StatusBadge status="pending" size="md" bordered />
                  <StatusBadge status="submitted" size="md" shape="pill" />
                </div>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('breadcrumb') && (
        <KitCard item={byId('breadcrumb')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Hero: Minimalist Icon Breadcrumb matching reference (Home > Components > Settings) */}
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Icon Breadcrumb (Interactive Trail)
                </span>
                {crumbDepth < 3 && (
                  <Button size="xs" variant="outline" onClick={() => setCrumbDepth(3)}>
                    Reset to Settings
                  </Button>
                )}
              </div>

              <div className="flex min-h-24 items-center justify-center rounded-2xl border border-border bg-panel-2/35 px-5 py-6">
                <Breadcrumb
                  items={[
                    { label: 'Home', icon: <Home />, onClick: () => setCrumbDepth(1) },
                    { label: 'Components', icon: <LayoutGrid />, onClick: () => setCrumbDepth(2) },
                    { label: 'Settings', icon: <Settings />, onClick: () => setCrumbDepth(3) },
                  ].slice(0, crumbDepth)}
                />
              </div>
              <p className="text-xs text-muted">
                Bấm trực tiếp vào Home hoặc Components để điều hướng ngược và xem hiệu ứng trượt mượt trên tầng hiện tại.
              </p>
            </div>

            {/* Right: Auto-collapse Dropdown (maxItems) & Surface Toolbar Variant */}
            <div className="space-y-4 border-t border-border pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Auto-Collapse Overflow (maxItems=3)
                </div>
                <Breadcrumb
                  maxItems={3}
                  items={[
                    { label: 'Home', icon: <Home />, onClick: () => toast.info('Navigated to Home') },
                    { label: 'Workspace', icon: <Folder />, onClick: () => toast.info('Navigated to Workspace') },
                    { label: 'Security', icon: <Shield />, onClick: () => toast.info('Navigated to Security') },
                    { label: 'Components', icon: <LayoutGrid />, onClick: () => toast.info('Navigated to Components') },
                    { label: 'API Keys', icon: <KeyRound /> },
                  ]}
                />
              </div>

              <div className="space-y-2 border-t border-border pt-3.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Surface Container &amp; Slash Separator
                </div>
                <Breadcrumb variant="surface">
                  <BreadcrumbList>
                    <BreadcrumbItem>
                      <BreadcrumbLink href="#kit-breadcrumb">
                        <Home />
                        Admin
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator>
                      <Slash className="-rotate-12" />
                    </BreadcrumbSeparator>
                    <BreadcrumbItem>
                      <BreadcrumbEllipsis />
                    </BreadcrumbItem>
                    <BreadcrumbSeparator>
                      <Slash className="-rotate-12" />
                    </BreadcrumbSeparator>
                    <BreadcrumbItem>
                      <BreadcrumbPage>
                        <Settings />
                        UI Kit
                      </BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('bubble') && (
        <KitCard item={byId('bubble')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Hero: Voice Message Bubble Demo (4 alternating light/dark capsules matching reference) */}
            <div className="space-y-3 lg:col-span-7">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Voice Message Bubble (Interactive Waveform · Speed 1×/1.5×/2×)
              </div>
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-panel-2/35 px-5 py-6">
                <VoiceMessageBubble durationSeconds={15} tone="light" waveformIndex={0} />
                <VoiceMessageBubble durationSeconds={10} tone="dark" waveformIndex={1} />
                <VoiceMessageBubble durationSeconds={20} tone="light" waveformIndex={2} />
                <VoiceMessageBubble durationSeconds={12} tone="dark" waveformIndex={3} />
              </div>
              <p className="text-xs text-muted">
                Bấm nút Play để phát sóng âm GPU, bấm trực tiếp lên thanh sóng để tua nhanh và bấm chip 1× để đổi tốc độ phát.
              </p>
            </div>

            {/* Right: Text & AI Streaming Bubbles + Accent Primary Voice Bubble */}
            <div className="space-y-4 border-t border-border pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Text &amp; AI Streaming Bubbles
                </div>
                <div className="flex flex-col gap-2.5">
                  <Bubble role="user" className="self-end">
                    <BubbleContent>Kiểm tra tình trạng worker queue hiện tại giúp mình.</BubbleContent>
                  </Bubble>
                  <Bubble role="assistant" streaming>
                    <BubbleHeader><span>Core Assistant</span><span>v2</span></BubbleHeader>
                    <BubbleContent>Đang quét 4 queue Redis và phân tích độ trễ p95</BubbleContent>
                    <BubbleFooter><span>120ms</span></BubbleFooter>
                  </Bubble>
                  <Bubble role="system">
                    <BubbleContent>Policy strict mode enabled for session #882.</BubbleContent>
                  </Bubble>
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Accent Preset Voice Bubble (tone=&quot;primary&quot;)
                </div>
                <VoiceMessageBubble durationSeconds={18} tone="primary" waveformIndex={1} />
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('button') && (
        <KitCard item={byId('button')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Hero: Animated Send Button matching 21st.dev reference */}
            <div className="space-y-3 lg:col-span-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Animated Send Button (Hover Flight · Async Launch)
              </div>
              <div className="flex min-h-36 flex-wrap items-center justify-center gap-3 rounded-2xl border border-border bg-panel-2/35 px-5 py-7">
                <SendButton
                  tone="brand"
                  label="Send"
                  onSend={async () => {
                    await new Promise((resolve) => setTimeout(resolve, 900));
                    toast.success('Message delivered');
                  }}
                />
                <SendButton
                  tone="primary"
                  label="Dispatch"
                  onSend={async () => {
                    const next = sendFailOnce + 1;
                    setSendFailOnce(next);
                    await new Promise((resolve) => setTimeout(resolve, 700));
                    if (next % 2 === 1) throw new Error('Simulated timeout');
                    toast.success('Dispatched cleanly');
                  }}
                />
                <SendButton
                  tone="dark"
                  size="sm"
                  label="Publish"
                  onSend={async () => {
                    await new Promise((resolve) => setTimeout(resolve, 750));
                  }}
                />
              </div>
              <p className="text-xs text-muted">
                Rê chuột để máy bay xoay thẳng vào giữa &amp; bồng bềnh; bấm Send để xem phóng bay → Spinner → tích xanh. Nút Dispatch mô phỏng lỗi rung ở lần 1 và thành công ở lần 2.
              </p>
            </div>

            {/* Right: Canonical Shadcn Variants, Loading Button & Sizes */}
            <div className="space-y-4 border-t border-border pt-5 lg:col-span-7 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Canonical Variants &amp; Loading State
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="default">Default</Button>
                  <Button variant="secondary">Secondary</Button>
                  <Button variant="outline">Outline</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="destructive">Destructive</Button>
                  <Button variant="destructive-soft">Destructive Soft</Button>
                  <Button variant="destructive-outline">Destructive Outline</Button>
                  <Button variant="link">Link</Button>
                  <Button
                    variant="default"
                    loading={btnLoading}
                    loadingLabel="Saving…"
                    onClick={() => {
                      setBtnLoading(true);
                      window.setTimeout(() => {
                        setBtnLoading(false);
                        toast.success('Saved');
                      }, 1100);
                    }}
                  >
                    Click to Load
                  </Button>
                  <Button disabled>Disabled</Button>
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Sizes &amp; Icon Buttons
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="xs">Size XS</Button>
                  <Button size="sm">Size SM</Button>
                  <Button size="default">Size Default</Button>
                  <Button size="lg">Size LG</Button>
                  <Button size="icon-xs" variant="outline" aria-label="Add XS"><Plus /></Button>
                  <Button size="icon-sm" variant="outline" aria-label="Add SM"><Plus /></Button>
                  <Button size="icon" variant="outline" aria-label="Add"><Plus /></Button>
                  <Button size="icon-lg" variant="outline" aria-label="Add LG"><Plus /></Button>
                </div>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('button-group') && (
        <KitCard item={byId('button-group')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Hero: Floating Pill Action Bar matching reference (Share · Duplicate · Archive | ⌄) */}
            <div className="space-y-3 lg:col-span-7">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Floating Action Bar (Gliding Pill · Async Feedback · Overflow Menu)
              </div>
              <div className="flex min-h-28 items-center justify-center overflow-x-auto rounded-2xl border border-border bg-panel-2/35 px-5 py-6">
                <ActionButtonGroup
                  defaultHighlightId="duplicate"
                  items={[
                    {
                      id: 'share',
                      label: 'Share',
                      icon: <Link2 />,
                      onClick: async () => {
                        await new Promise((r) => setTimeout(r, 650));
                        toast.success('Share link copied');
                      },
                    },
                    {
                      id: 'duplicate',
                      label: 'Duplicate',
                      icon: <CopyPlus />,
                      onClick: async () => {
                        await new Promise((r) => setTimeout(r, 800));
                        toast.success('Document duplicated');
                      },
                    },
                    {
                      id: 'archive',
                      label: 'Archive',
                      icon: <Archive />,
                      onClick: async () => {
                        await new Promise((r) => setTimeout(r, 700));
                        toast.info('Moved to archive');
                      },
                    },
                  ]}
                  moreActions={[
                    {
                      id: 'export',
                      label: 'Export PDF',
                      icon: <Download className="size-4" />,
                      shortcut: '⌘E',
                      onSelect: () => toast.info('Exporting PDF…'),
                    },
                    {
                      id: 'move',
                      label: 'Move to workspace',
                      icon: <FolderInput className="size-4" />,
                      onSelect: () => toast.info('Choose destination workspace'),
                    },
                    {
                      id: 'delete',
                      label: 'Delete permanently',
                      icon: <Trash2 className="size-4" />,
                      variant: 'destructive',
                      separatorBefore: true,
                      onSelect: () => toast.error('Delete confirmation triggered'),
                    },
                  ]}
                />
              </div>
              <p className="text-xs text-muted">
                Rê chuột lướt qua Share / Duplicate / Archive để xem nền pill trượt mượt, bấm từng nút để xem vòng tải + tích xanh, hoặc bấm mũi tên ⌄ mở menu thao tác phụ.
              </p>
            </div>

            {/* Right: Classic Segmented & Prefix ButtonGroup */}
            <div className="space-y-4 border-t border-border pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Segmented Controls &amp; Addon Prefix
                </div>
                <div className="flex flex-wrap gap-3">
                  <ButtonGroup>
                    <Button variant="outline" size="sm">Day</Button>
                    <Button variant="outline" size="sm">Week</Button>
                    <Button variant="outline" size="sm">Month</Button>
                  </ButtonGroup>
                  <ButtonGroup>
                    <ButtonGroupText>https://</ButtonGroupText>
                    <ButtonGroupSeparator />
                    <Button variant="secondary" size="sm">core.api.local</Button>
                  </ButtonGroup>
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Compact Toolbar (size=&quot;sm&quot;)
                </div>
                <ActionButtonGroup
                  size="sm"
                  items={[
                    { id: 'copy', label: 'Copy', icon: <CopyPlus />, onClick: () => toast.success('Copied') },
                    { id: 'export', label: 'Export', icon: <Download />, onClick: () => toast.info('Exported') },
                  ]}
                />
              </div>
            </div>
          </div>
        </KitCard>
      )}

    </>
  );
}
