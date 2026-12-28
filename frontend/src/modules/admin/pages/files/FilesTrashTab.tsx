import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  Clock,
  FileWarning,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminFilesApi,
  type FileRecordItem,
} from '../../services/admin-files.api';
import { FileEmptyCard } from './FileEmptyCard';
import { CleanupUnusedDialog } from './FilesDialogs';

export const FilesTrashTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canDelete = isSuperAdmin || hasPermission('files.delete');
  const canManage = isSuperAdmin || hasPermission('files.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [purgeOneTarget, setPurgeOneTarget] = useState<FileRecordItem | null>(null);
  const [purgeExpiredOpen, setPurgeExpiredOpen] = useState(false);

  const { data: stats, refetch: refetchStats } = useLiveQuery(['admin', 'files', 'stats'], () =>
    adminFilesApi.getStats(),
  );

  const {
    data: trashedData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'files', 'trashed'], () =>
    adminFilesApi.listFiles({ limit: 100, status: 2 }),
  );

  const { data: unusedData, refetch: refetchUnused } = useLiveQuery(
    ['admin', 'files', 'unused-count'],
    () => adminFilesApi.listFiles({ limit: 100, onlyUnused: true }),
  );

  const trashedFiles = useMemo(() => trashedData ?? [], [trashedData]);
  const unusedFiles = useMemo(() => unusedData ?? [], [unusedData]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return trashedFiles;
    return trashedFiles.filter(
      (f) =>
        f.displayName.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q) ||
        f.mimeType.toLowerCase().includes(q),
    );
  }, [trashedFiles, deferredSearch]);

  const refreshAll = () => {
    void refetch();
    void refetchStats();
    void refetchUnused();
  };

  const { mutate: runRestore, isPending: isRestoring } = useAppMutation({
    mutationFn: (id: number) => adminFilesApi.restoreFromTrash(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.restored'));
      refreshAll();
    },
  });

  const { mutate: runPurgeOne, isPending: isPurgingOne } = useAppMutation({
    mutationFn: (id: number) => adminFilesApi.purgeFile(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.purgedOne'));
      setPurgeOneTarget(null);
      refreshAll();
    },
  });

  const { mutate: runPurgeExpired, isPending: isPurgingExpired } = useAppMutation({
    mutationFn: () => adminFilesApi.purgeExpiredTrash(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.files.toast.purgedExpired', {
          count: formatNumber(res.purgedCount, locale),
        }),
      );
      setPurgeExpiredOpen(false);
      refreshAll();
    },
  });

  const kpiCards = [
    {
      label: t('admin.files.kpi.trashedFiles'),
      value: formatNumber(stats?.totalTrashedFiles ?? trashedFiles.length, locale),
      icon: Trash2,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.files.kpi.trashedSize'),
      value: stats?.totalTrashedFormatted ?? '0 B',
      icon: HardDrive,
      toneClass: 'text-crit',
    },
    {
      label: t('admin.files.kpi.retentionDays'),
      value: formatNumber(stats?.settings.trashRetentionDays ?? 30, locale),
      icon: Clock,
      toneClass: 'text-info',
    },
    {
      label: t('admin.files.kpi.unusedFiles'),
      value: formatNumber(unusedFiles.length, locale),
      icon: FileWarning,
      toneClass: 'text-primary',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-border bg-surface p-3.5 shadow-xs"
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{card.label}</span>
                <Icon className={`size-4 ${card.toneClass}`} />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">{card.value}</div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="relative w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.files.filters.searchPlaceholder')}
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={refreshAll}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            {t('admin.files.filters.refresh')}
          </Button>

          {canManage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCleanupOpen(true)}
            >
              <Sparkles className="mr-1.5 size-3.5" />
              {t('admin.files.actions.cleanupUnused')}
            </Button>
          )}

          {canDelete && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPurgeExpiredOpen(true)}
            >
              <Trash2 className="mr-1.5 size-3.5 text-crit" />
              {t('admin.files.actions.purgeExpired')}
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <FileEmptyCard
          bordered
          icon={<Trash2 className="size-6 text-muted" />}
          title={t('admin.files.trash.emptyTitle')}
          description={t('admin.files.trash.emptyDescription')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <Table className="w-full table-fixed text-left text-xs">
            <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <TableRow>
                <TableHead className="px-4 py-2.5">{t('admin.files.columns.file')}</TableHead>
                <TableHead className="w-24 px-3 py-2.5">{t('admin.files.columns.category')}</TableHead>
                <TableHead className="w-24 px-3 py-2.5">{t('admin.files.columns.size')}</TableHead>
                <TableHead className="w-40 px-3 py-2.5">{t('admin.files.columns.trashedAt')}</TableHead>
                <TableHead className="w-40 px-3 py-2.5">{t('admin.files.columns.purgeAfterAt')}</TableHead>
                <TableHead className="w-28 px-4 py-2.5 text-right">{t('admin.files.columns.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((file) => (
                <TableRow key={file.id} className="transition-colors hover:bg-surface-subtle/40">
                  <TableCell className="overflow-hidden px-4 py-3">
                    <div className="truncate font-semibold text-fg">{file.displayName}</div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
                      {[file.code, file.mimeType].filter(Boolean).join(' · ')}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="outline" tone="unknown">
                      {t(`admin.files.categories.${file.categoryName}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 font-mono text-[11px] text-fg whitespace-nowrap">
                    {file.sizeFormatted}
                  </TableCell>
                  <TableCell className="px-3 py-3 font-mono text-[11px] text-muted">
                    {file.trashedAt ? formatDateTime(file.trashedAt, locale) : '—'}
                  </TableCell>
                  <TableCell className="px-3 py-3 font-mono text-[11px] text-muted">
                    {file.purgeAfterAt ? formatDateTime(file.purgeAfterAt, locale) : '—'}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {canDelete && (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isRestoring}
                            title={t('admin.files.actions.restore')}
                            aria-label={t('admin.files.actions.restore')}
                            onClick={() => runRestore(file.id)}
                          >
                            <RotateCcw className="size-3.5 text-primary" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title={t('admin.files.actions.purgePermanent')}
                            aria-label={t('admin.files.actions.purgePermanent')}
                            onClick={() => setPurgeOneTarget(file)}
                          >
                            <Trash2 className="size-3.5 text-crit" />
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {cleanupOpen && (
        <CleanupUnusedDialog
          open={cleanupOpen}
          // Cài đặt là 0 (tắt tự dọn) thì vẫn gợi ý 30 ngày, để không dọn nhầm cả file vừa tải lên
          defaultDays={stats?.settings.unusedRetentionDays || 30}
          onOpenChange={setCleanupOpen}
          onCleaned={refreshAll}
        />
      )}

      <ConfirmDialog
        open={purgeOneTarget !== null}
        onOpenChange={(open) => !open && setPurgeOneTarget(null)}
        title={t('admin.files.trash.confirmPurgeOneTitle')}
        description={t('admin.files.trash.confirmPurgeOneDesc', {
          name: purgeOneTarget?.displayName ?? '',
        })}
        confirmLabel={t('admin.files.trash.confirmPurgeOneBtn')}
        tone="danger"
        loading={isPurgingOne}
        onConfirm={() => {
          if (purgeOneTarget) runPurgeOne(purgeOneTarget.id);
        }}
      />

      <ConfirmDialog
        open={purgeExpiredOpen}
        onOpenChange={setPurgeExpiredOpen}
        title={t('admin.files.trash.confirmPurgeExpiredTitle')}
        description={t('admin.files.trash.confirmPurgeExpiredDesc')}
        confirmLabel={t('admin.files.trash.confirmPurgeExpiredBtn')}
        tone="danger"
        loading={isPurgingExpired}
        onConfirm={() => runPurgeExpired()}
      />
    </div>
  );
};
