import { useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Trash2, X } from 'lucide-react';
import {
  AttachmentDropzone,
  AttachmentList,
  AttachmentPhotoGrid,
  type AttachmentItem,
} from '../../blocks';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AlertAction,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
  AlertTitle,
  AspectRatioFrame,
  AspectRatioSelector,
  AsyncAlertDialog,
  Avatar,
  AvatarFallback,
  Button,
  FaqAccordion,
  InteractiveAccordion,
  ResolvingAlertBanner,
  toast,
} from '../../primitives';
import { KitCard } from '../KitCard';
import { byKitId as byId, PHOTO_COAST, PHOTO_HARBOUR, PHOTO_HUTS, PHOTO_TEAM } from './kit.media-fixtures';

const INITIAL_STATE_ATTACHMENTS: AttachmentItem[] = [
  {
    id: 'st-1',
    name: 'selected-file.pdf',
    sizeBytes: 912_000,
    mimeType: 'application/pdf',
    status: 'queued',
    previewText: '# Selected Deployment Brief\n\n- Target: Core Platform v2.4\n- Window: Sunday 02:00 UTC\n- Rollback: Automatic health gate',
  },
  { id: 'st-2', name: 'quarterly-report.pdf', sizeBytes: 1_840_000, mimeType: 'application/pdf', status: 'uploading', progress: 62 },
  {
    id: 'st-3',
    name: 'market-research.pdf',
    sizeBytes: 2_120_000,
    mimeType: 'application/pdf',
    status: 'processing',
    previewText: '# Q4 Market Benchmark\n\nIndexing 42 pages and extracting KPI tables…',
  },
  {
    id: 'st-4',
    name: 'financial-model.xlsx',
    sizeBytes: 640_000,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    status: 'error',
    previewText: 'quarter,revenue_vnd,ebitda_margin\nQ1,4200000000,24.5%\nQ2,5150000000,27.1%\nQ3,5890000000,29.4%\nQ4,6720000000,31.2%',
  },
  {
    id: 'st-5',
    name: 'team-photo.png',
    sizeBytes: 2_411_724,
    mimeType: 'image/png',
    status: 'uploaded',
    thumbnailUrl: PHOTO_TEAM,
  },
  {
    id: 'st-6',
    name: 'invoice-0913.csv',
    sizeBytes: 86_016,
    mimeType: 'text/csv',
    status: 'ready',
    previewText: 'invoice_id,customer,amount,status\nINV-0911,Acme Corp,12.500.000 VND,PAID\nINV-0912,Lumen Studio,8.400.000 VND,PAID\nINV-0913,Core Platform,19.200.000 VND,PENDING',
  },
];

const INITIAL_PANEL_ATTACHMENTS: AttachmentItem[] = [
  {
    id: 'p-1',
    name: 'brand-guidelines-2027.pdf',
    sizeBytes: 33_973_862,
    mimeType: 'application/pdf',
    status: 'ready',
    previewText: '# Core Brand Guidelines 2027\n\n- Surface: Minimalist SaaS & Bento Grid\n- Motion: GPU-only transform & opacity\n- Tokens: Zero hardcoded color literals',
  },
  {
    id: 'p-2',
    name: 'q4-budget-final.xlsx',
    sizeBytes: 2_202_009,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    status: 'ready',
    previewText: 'Department | Allocated | Spent | Variance\nEngineering | $142,000 | $128,400 | -9.6%\nInfra & Cloud | $68,500 | $64,120 | -6.4%\nSecurity Ops | $38,000 | $35,900 | -5.5%',
  },
  {
    id: 'p-3',
    name: 'lumen.studio/press-kit',
    kind: 'link',
    url: 'https://lumen.studio',
    status: 'ready',
  },
  {
    id: 'p-4',
    name: 'harbour-at-dawn.jpeg',
    kind: 'image',
    sizeBytes: 202_752,
    mimeType: 'image/jpeg',
    thumbnailUrl: PHOTO_HARBOUR,
    status: 'ready',
  },
  {
    id: 'p-5',
    name: 'standup-voice-note.m4a',
    kind: 'audio',
    sizeBytes: 512_000,
    mimeType: 'audio/mp4',
    durationSeconds: 48,
    status: 'ready',
  },
];

const SAMPLE_PHOTOS: AttachmentItem[] = [
  { id: 'ph-1', name: 'harbour-at-dawn.jpeg', kind: 'image', sizeBytes: 202_752, mimeType: 'image/jpeg', thumbnailUrl: PHOTO_HARBOUR },
  { id: 'ph-2', name: 'beach-huts.png', kind: 'image', sizeBytes: 418_200, mimeType: 'image/png', thumbnailUrl: PHOTO_HUTS },
  { id: 'ph-3', name: 'coastline-view.jpg', kind: 'image', sizeBytes: 615_000, mimeType: 'image/jpeg', thumbnailUrl: PHOTO_COAST },
];

const INITIAL_SHARED_PEOPLE = [
  { id: 'u1', name: 'Ava', initials: 'AV', tone: 'bg-pastel-rose-bg text-pastel-rose-fg' },
  { id: 'u2', name: 'Marcus', initials: 'MC', tone: 'bg-pastel-sky-bg text-pastel-sky-fg' },
  { id: 'u3', name: 'Mira', initials: 'MR', tone: 'bg-pastel-mint-bg text-pastel-mint-fg' },
  { id: 'u4', name: 'Diego', initials: 'DG', tone: 'bg-pastel-amber-bg text-pastel-amber-fg' },
];

export function KitDemos01To05({ visibleIds }: { visibleIds: Set<string> }) {
  const [alertDemoKey, setAlertDemoKey] = useState(0);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [dialogFailOnce, setDialogFailOnce] = useState(0);
  const [stateFiles, setStateFiles] = useState<AttachmentItem[]>(INITIAL_STATE_ATTACHMENTS);
  const [panelFiles, setPanelFiles] = useState<AttachmentItem[]>(INITIAL_PANEL_ATTACHMENTS);
  const [photos, setPhotos] = useState<AttachmentItem[]>(SAMPLE_PHOTOS);
  const [sharedPeople, setSharedPeople] = useState(INITIAL_SHARED_PEOPLE);

  const simulateFileProgress = (id: string) => {
    setStateFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'uploading', progress: 18 } : f)));
    window.setTimeout(() => {
      setStateFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'uploading', progress: 72 } : f)));
    }, 420);
    window.setTimeout(() => {
      setStateFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'processing', progress: 100 } : f)));
    }, 900);
    window.setTimeout(() => {
      setStateFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'uploaded', progress: 100 } : f)));
    }, 1500);
  };


  const show = (id: string) => visibleIds.has(id);

  return (
    <>
      {show('accordion') && (
        <KitCard item={byId('accordion')}>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="space-y-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Interactive Editorial (size=&quot;lg&quot;)
                </div>
                <p className="text-xs text-muted">
                  Vòng tròn số thứ tự bung spring, tiêu đề trượt phải +4px, dấu + xoay 45°, gạch chân chạy ngang — 100% GPU CSS.
                </p>
              </div>
              <InteractiveAccordion
                size="lg"
                defaultValue="design"
                items={[
                  {
                    id: 'design',
                    number: '01',
                    title: 'Design',
                    content:
                      'We craft pixel-perfect interfaces that blend aesthetics with functionality, creating memorable digital experiences.',
                  },
                  {
                    id: 'development',
                    number: '02',
                    title: 'Development',
                    content:
                      'Building robust, scalable solutions with modern technologies that stand the test of time and traffic.',
                  },
                  {
                    id: 'strategy',
                    number: '03',
                    title: 'Strategy',
                    content:
                      'Data-driven insights and creative thinking combine to position your brand for lasting success.',
                  },
                  {
                    id: 'growth',
                    number: '04',
                    title: 'Growth',
                    content:
                      'Sustainable scaling strategies that transform startups into industry leaders through measurable results.',
                  },
                ]}
              />
            </div>

            <div className="space-y-3 border-t border-border pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Compact Admin (size=&quot;default&quot;)
                </div>
                <p className="text-xs text-muted">
                  Cùng 1 primitive &amp; motion cho drawer / bảng cấu hình mật độ cao.
                </p>
              </div>
              <Accordion type="single" collapsible defaultValue="c1" size="default">
                <AccordionItem value="c1">
                  <AccordionTrigger number="01">GPU-composited motion</AccordionTrigger>
                  <AccordionContent inset>
                    Chạy mượt 60fps trên transform/opacity, không cài thêm framer-motion và tôn trọng prefers-reduced-motion.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="c2">
                  <AccordionTrigger number="02">Zero hardcoded colors</AccordionTrigger>
                  <AccordionContent inset>
                    Tự đồng bộ Light/Dark và 4 Accent Presets (neutral, blue, teal, violet) trên cả Admin và Monitoring.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="c3">
                  <AccordionTrigger>Without number badge</AccordionTrigger>
                  <AccordionContent>
                    Vẫn giữ nguyên gạch chân chạy ngang, dấu + xoay 45° và nội dung trượt mượt khi không cần đánh số.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </div>

          <div className="mt-6 border-t border-border pt-6">
            <FaqAccordion
              eyebrow="FAQ"
              title="Your Questions Answered"
              description="Need help with something? Here are some of the most common questions we get."
              defaultValue="secured"
              items={[
                {
                  id: 'account',
                  question: 'How do I create an account?',
                  answer:
                    'Click Sign Up on the portal header, verify your work email or sign in via SSO, and your workspace will be provisioned automatically.',
                },
                {
                  id: 'realtime',
                  question: 'Can I collaborate with my team in real time?',
                  answer:
                    'Yes. Changes to roles, workflows, and approval queues sync across active sessions with instant audit logging.',
                },
                {
                  id: 'offline',
                  question: 'Does the app work offline?',
                  answer:
                    'Cached views remain readable during brief disconnects, and pending actions queue safely until connectivity returns.',
                },
                {
                  id: 'secured',
                  question: 'How is my data secured?',
                  answer:
                    'All data is encrypted in transit and at rest. We follow industry-standard security practices and regularly perform backups to ensure your content is protected.',
                },
                {
                  id: 'storage',
                  question: 'Is there a storage limit?',
                  answer:
                    'Each tenant receives a configurable storage quota with automated cleanup policies and real-time usage alerts.',
                },
                {
                  id: 'billing',
                  question: 'How does billing work?',
                  answer:
                    'Usage is tracked transparently per active workspace with monthly invoices and exportable reconciliation reports.',
                },
              ]}
            />
          </div>
        </KitCard>
      )}

      {show('alert') && (
        <KitCard item={byId('alert')}>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Resolving Alert Banner (Interactive Async States)
              </span>
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setRetryAttempt(0);
                  setAlertDemoKey((k) => k + 1);
                }}
              >
                Reset Banners
              </Button>
            </div>

            <div key={alertDemoKey} className="space-y-3">
              <ResolvingAlertBanner
                tone="warning"
                title="Redis replica lag exceeded 2,500 ms"
                description="Re-syncing read replica pool restores normal p95 latency."
                successTitle="Replica pool synchronized cleanly"
                successDescription="All nodes are back within 15 ms lag threshold."
                expectedMs={1400}
                collapseOnSuccessMs={1800}
                dismissible
                action={{
                  label: 'Reconnect',
                  pendingLabel: 'Syncing…',
                  doneLabel: 'Synced',
                  onAction: () => new Promise((resolve) => setTimeout(resolve, 1200)),
                }}
              />

              <ResolvingAlertBanner
                tone="destructive"
                title="Webhook endpoint #44 failed 3 consecutive deliveries"
                description="First click simulates a network error (shake + Retry); second click succeeds."
                errorTitle="Retry failed — upstream returned 502"
                errorDescription="Click Retry again to replay through fallback route."
                successTitle="Webhook queue drained cleanly"
                successDescription="All 3 queued events acknowledged with HTTP 200."
                expectedMs={1100}
                collapseOnSuccessMs={false}
                dismissible
                action={{
                  label: 'Replay Now',
                  pendingLabel: 'Replaying…',
                  doneLabel: 'Delivered',
                  retryLabel: 'Retry',
                  onAction: () =>
                    new Promise<void>((resolve, reject) => {
                      const next = retryAttempt + 1;
                      setRetryAttempt(next);
                      setTimeout(() => {
                        if (next === 1) reject(new Error('502'));
                        else resolve();
                      }, 900);
                    }),
                }}
              />

              <ResolvingAlertBanner
                tone="info"
                title="New security audit export ready"
                description="Includes 14,280 immutable events verified with SHA-256."
                dismissible
                collapseOnSuccessMs={false}
              />
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Static Composable Alert (Same Stripe Language)
              </span>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                <Alert variant="info">
                  <Info />
                  <AlertTitle>Maintenance window</AlertTitle>
                  <AlertDescription>Database backup starts at 02:00 UTC.</AlertDescription>
                </Alert>
                <Alert variant="ok">
                  <CheckCircle2 />
                  <AlertTitle>All 16 core modules healthy</AlertTitle>
                  <AlertDescription>Zero degraded runtimes detected.</AlertDescription>
                </Alert>
                <Alert variant="warn">
                  <AlertCircle />
                  <AlertTitle>Storage quota at 84%</AlertTitle>
                  <AlertDescription>Schedule cleanup policy before reaching 90%.</AlertDescription>
                </Alert>
                <Alert variant="destructive">
                  <AlertCircle />
                  <AlertTitle>Certificate expires in 3 days</AlertTitle>
                  <AlertDescription>Rotate TLS secret on ingress gateway.</AlertDescription>
                  <AlertAction>
                    <Button size="xs" variant="destructive-outline">Rotate now</Button>
                  </AlertAction>
                </Alert>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('alert-dialog') && (
        <KitCard item={byId('alert-dialog')}>
          <div className="flex flex-wrap items-center gap-2.5">
            <AsyncAlertDialog
              tone="destructive"
              title="Are you absolutely sure?"
              description="This action cannot be undone. This will permanently delete your project repository, database records, and remove all associated API keys."
              cancelLabel="Cancel"
              confirmLabel="Delete repository"
              loadingLabel="Deleting…"
              successLabel="Deleted"
              onConfirm={async () => {
                await new Promise((resolve) => setTimeout(resolve, 1200));
                toast.success('Project repository deleted');
              }}
              trigger={
                <Button variant="destructive-soft" className="rounded-xl px-4">
                  Delete Project
                </Button>
              }
            />

            <AsyncAlertDialog
              tone="warn"
              title="Revoke active API tokens?"
              description="First click simulates a server error (shake + retry); second click succeeds with loading sweep."
              cancelLabel="Cancel"
              confirmLabel="Revoke tokens"
              loadingLabel="Revoking…"
              successLabel="Revoked"
              confirmVariant="default"
              onConfirm={async () => {
                const next = dialogFailOnce + 1;
                setDialogFailOnce(next);
                await new Promise((resolve) => setTimeout(resolve, 900));
                if (next % 2 === 1) {
                  throw new Error('Upstream gateway timeout — please try again.');
                }
                toast.success('All tokens revoked');
              }}
              trigger={
                <Button variant="outline" size="sm" className="rounded-xl">
                  Test Error Shake + Retry
                </Button>
              }
            />

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="sm">
                  <Trash2 />
                  Composable Mode
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent size="sm">
                <AlertDialogBody>
                  <AlertDialogMedia tone="destructive">
                    <AlertCircle />
                  </AlertDialogMedia>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete webhook secret?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Signed deliveries will fail until a new secret is configured.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                </AlertDialogBody>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => toast.success('Secret deleted')}>
                    Delete secret
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
          <p className="text-xs text-muted">
            Bấm &quot;Delete Project&quot; → bấm &quot;Delete repository&quot; để xem hiệu ứng thanh load mép trên, Spinner trong nút, tích xanh hoàn tất và tự đóng mượt.
          </p>
        </KitCard>
      )}

      {show('aspect-ratio') && (
        <KitCard item={byId('aspect-ratio')}>
          <div className="space-y-6">
            {/* Mode 1: Interactive Ratio Selector with Live Morphing Preview */}
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Interactive Ratio Selector (Live Morphing Preview)
              </div>
              <AspectRatioSelector defaultValue="1:1" />
            </div>

            {/* Mode 2: Equal-Height Media Ratio Gallery (1:1 · 4:3 · 16:9) */}
            <div className="space-y-3 border-t border-border pt-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Media Frames (1 : 1 · 4 : 3 · 16 : 9)
              </div>
              <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-12">
                <AspectRatioFrame ratio={1} caption="1 : 1" className="sm:col-span-3">
                  <div className="flex size-full flex-col justify-between bg-gradient-to-br from-pastel-amber-bg via-panel-2 to-pastel-rose-bg p-4">
                    <span className="size-8 rounded-full border border-border bg-panel/80 shadow-sm" />
                    <div className="space-y-1">
                      <div className="h-2 w-12 rounded-full bg-fg/20" />
                      <div className="h-1.5 w-8 rounded-full bg-fg/10" />
                    </div>
                  </div>
                </AspectRatioFrame>

                <AspectRatioFrame ratio={4 / 3} caption="4 : 3" className="sm:col-span-4">
                  <div className="flex size-full flex-col justify-between bg-gradient-to-br from-pastel-sky-bg via-panel-2 to-pastel-amber-bg p-4">
                    <span className="h-3 w-20 rounded-full bg-panel/80 shadow-sm" />
                    <div className="flex items-end justify-between">
                      <div className="space-y-1">
                        <div className="h-2 w-16 rounded-full bg-fg/20" />
                        <div className="h-1.5 w-10 rounded-full bg-fg/10" />
                      </div>
                      <span className="size-7 rounded-xl border border-border bg-panel/70" />
                    </div>
                  </div>
                </AspectRatioFrame>

                <AspectRatioFrame ratio={16 / 9} caption="16 : 9" className="sm:col-span-5">
                  <div className="flex size-full flex-col justify-between bg-gradient-to-br from-pastel-mint-bg via-panel-2 to-pastel-sky-bg p-4">
                    <div className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-pastel-mint-fg/60" />
                      <span className="size-2.5 rounded-full bg-pastel-sky-fg/60" />
                    </div>
                    <div className="flex items-end justify-between">
                      <div className="space-y-1">
                        <div className="h-2 w-24 rounded-full bg-fg/20" />
                        <div className="h-1.5 w-14 rounded-full bg-fg/10" />
                      </div>
                      <span className="rounded-lg border border-border bg-panel/80 px-2 py-0.5 font-mono text-2xs text-muted">
                        HD
                      </span>
                    </div>
                  </div>
                </AspectRatioFrame>
              </div>
            </div>
          </div>
        </KitCard>
      )}

      {show('attachment') && (
        <KitCard item={byId('attachment')}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: All 6 lifecycle states with circular ring, sweep fill, retry & built-in preview */}
            <div className="space-y-3 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Lifecycle States (Queued · Uploading · Processing · Error · Uploaded)
                </span>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setStateFiles(INITIAL_STATE_ATTACHMENTS);
                    setPanelFiles(INITIAL_PANEL_ATTACHMENTS);
                    setPhotos(SAMPLE_PHOTOS);
                    setSharedPeople(INITIAL_SHARED_PEOPLE);
                  }}
                >
                  Reset
                </Button>
              </div>
              <AttachmentList
                items={stateFiles}
                variant="card"
                onUpload={(it) => simulateFileProgress(it.id)}
                onRetry={(it) => simulateFileProgress(it.id)}
                onDownload={(it) => toast.info(`Downloading ${it.name}`)}
                onRemove={(it) => setStateFiles((prev) => prev.filter((f) => f.id !== it.id))}
              />
              <p className="text-xs text-muted">
                Bấm vào tên tệp hoặc biểu tượng mắt để xem trước (ảnh zoom, bảng CSV, tài liệu). Bấm tải lên hoặc thử lại để xem hiệu ứng chạy mượt.
              </p>
            </div>

            {/* Right: Dropzone + Grouped Attachment Panel (2-step safe delete + audio waveform) + Photo Grid + Shared With */}
            <div className="space-y-4 lg:col-span-6">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                Workspace (Dropzone · Safe Remove · Audio Waveform · Preview)
              </div>
              <AttachmentDropzone
                onFilesAdded={(files) => {
                  const created: AttachmentItem[] = files.map((file, idx) => ({
                    id: `drop-${Date.now()}-${idx}`,
                    name: file.name,
                    sizeBytes: file.size,
                    mimeType: file.type,
                    status: 'uploading',
                    progress: 24,
                  }));
                  setStateFiles((prev) => [...created, ...prev]);
                  for (const item of created) {
                    simulateFileProgress(item.id);
                  }
                  toast.success(`Uploading ${files.length} file(s)…`);
                }}
              />

              <AttachmentList
                items={panelFiles}
                variant="panel"
                confirmDelete
                onDownload={(it) => toast.info(`Downloading ${it.name}`)}
                onRemove={(it) => {
                  setPanelFiles((prev) => prev.filter((f) => f.id !== it.id));
                  toast.info(`Removed ${it.name}`);
                }}
              />

              <AttachmentPhotoGrid
                photos={photos}
                onAdd={() => {
                  const n = photos.length + 1;
                  const palette = [PHOTO_HARBOUR, PHOTO_HUTS, PHOTO_COAST, PHOTO_TEAM];
                  setPhotos((prev) => [
                    ...prev,
                    {
                      id: `ph-${Date.now()}`,
                      name: `capture-0${n}.png`,
                      kind: 'image',
                      sizeBytes: 320_000,
                      mimeType: 'image/png',
                      thumbnailUrl: palette[n % palette.length],
                    },
                  ]);
                }}
              />

              {sharedPeople.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-muted">Shared with</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {sharedPeople.map((person) => (
                      <span
                        key={person.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-panel py-1 pr-2 pl-1 text-xs font-medium text-fg shadow-sm animate-enter-up transition-colors hover:border-border-strong"
                      >
                        <Avatar size="xs">
                          <AvatarFallback className={person.tone}>{person.initials}</AvatarFallback>
                        </Avatar>
                        <span>{person.name}</span>
                        <button
                          type="button"
                          onClick={() => setSharedPeople((prev) => prev.filter((p) => p.id !== person.id))}
                          aria-label={`Remove ${person.name}`}
                          className="rounded-full p-0.5 text-muted transition-colors hover:bg-panel-2 hover:text-fg"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </KitCard>
      )}

    </>
  );
}
