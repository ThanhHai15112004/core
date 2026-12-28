import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  ChevronRight,
  Download,
  Eye,
  File as FileIcon,
  Folder,
  FolderOpen,
  FolderPlus,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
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
  type FileFolderItem,
} from '../../services/admin-files.api';
import { FileDetailDrawer } from './FileDetailDrawer';
import { FileEmptyCard } from './FileEmptyCard';
import { FolderFormDialog, UploadFileDialog } from './FilesDialogs';
import {
  ALL_FILTER,
  FILE_CATEGORY_KEYS,
  FILE_STATUS_KEYS,
  FILE_VISIBILITY_OPTIONS,
  fileStatusTone,
  fileVisibilityTone,
} from './file-helpers';

export const FilesLibraryTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canUpload = isSuperAdmin || hasPermission('files.upload');
  const canManage = isSuperAdmin || hasPermission('files.manage');
  const canDelete = isSuperAdmin || hasPermission('files.delete');
  const canDownload = isSuperAdmin || hasPermission('files.download');

  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [categoryFilter, setCategoryFilter] = useState<string>(ALL_FILTER);
  const [visibilityFilter, setVisibilityFilter] = useState<string>(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState<string>(ALL_FILTER);

  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<FileFolderItem | null>(null);
  const [deleteFolderTarget, setDeleteFolderTarget] = useState<FileFolderItem | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [detailFileId, setDetailFileId] = useState<number | null>(null);

  const { data: stats, refetch: refetchStats } = useLiveQuery(['admin', 'files', 'stats'], () =>
    adminFilesApi.getStats(),
  );

  const { data: foldersData, refetch: refetchFolders } = useLiveQuery(
    ['admin', 'files', 'folders'],
    () => adminFilesApi.listFolders(true),
  );

  const {
    data: filesData,
    isFetching,
    refetch: refetchFiles,
  } = useLiveQuery(['admin', 'files', 'list', selectedFolderId], () =>
    adminFilesApi.listFiles({
      limit: 100,
      ...(selectedFolderId !== null ? { folderId: selectedFolderId } : {}),
    }),
  );

  const folders = useMemo(() => foldersData ?? [], [foldersData]);
  const files = useMemo(() => filesData ?? [], [filesData]);

  const filteredFiles = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return files.filter((f) => {
      if (statusFilter === ALL_FILTER && f.statusName === 'TRASHED') return false;
      if (statusFilter !== ALL_FILTER && f.statusName !== statusFilter) return false;
      if (categoryFilter !== ALL_FILTER && f.categoryName !== categoryFilter) return false;
      if (visibilityFilter !== ALL_FILTER && f.visibilityName !== visibilityFilter) return false;
      if (!q) return true;
      return (
        f.displayName.toLowerCase().includes(q) ||
        f.originalName.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q) ||
        f.mimeType.toLowerCase().includes(q)
      );
    });
  }, [files, deferredSearch, categoryFilter, visibilityFilter, statusFilter]);

  const refreshAll = () => {
    void refetchFiles();
    void refetchFolders();
    void refetchStats();
  };

  const { mutate: runDeleteFolder, isPending: isDeletingFolder } = useAppMutation({
    mutationFn: (id: number) => adminFilesApi.deleteFolder(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.folderDeleted'));
      if (deleteFolderTarget && selectedFolderId === deleteFolderTarget.id) {
        setSelectedFolderId(null);
      }
      setDeleteFolderTarget(null);
      refreshAll();
    },
  });

  const kpiCards = [
    {
      label: t('admin.files.kpi.totalActiveFiles'),
      value: formatNumber(stats?.totalActiveFiles ?? files.length, locale),
      icon: FileIcon,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.files.kpi.totalFolders'),
      value: formatNumber(stats?.totalFolders ?? folders.length, locale),
      icon: Folder,
      toneClass: 'text-info',
    },
    {
      label: t('admin.files.kpi.referencedFiles'),
      value: formatNumber(stats?.totalReferencedFiles ?? 0, locale),
      icon: Link2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.files.kpi.totalVolume'),
      value: stats?.totalActiveFormatted ?? '0 B',
      icon: FolderOpen,
      toneClass: 'text-warn',
    },
  ];

  const renderFolderNode = (node: FileFolderItem, depth = 0) => {
    const active = selectedFolderId === node.id;
    return (
      <div key={node.id}>
        <div
          className={cn(
            'group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-surface-subtle/70',
            active && 'bg-primary/10 font-semibold text-primary',
          )}
          style={{ paddingLeft: `${10 + depth * 14}px` }}
        >
          <button
            type="button"
            onClick={() => setSelectedFolderId(node.id)}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            {depth > 0 && <ChevronRight className="size-3 shrink-0 text-muted" />}
            <Folder className="size-3.5 shrink-0" />
            <span className="truncate">{node.name}</span>
          </button>

          {canManage && (
            <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                title={t('admin.files.folders.rename')}
                aria-label={t('admin.files.folders.rename')}
                onClick={() => {
                  setEditingFolder(node);
                  setFolderDialogOpen(true);
                }}
                className="rounded p-1 text-muted hover:text-fg"
              >
                <Pencil className="size-3" />
              </button>
              <button
                type="button"
                title={t('admin.files.folders.delete')}
                aria-label={t('admin.files.folders.delete')}
                onClick={() => setDeleteFolderTarget(node)}
                className="rounded p-1 text-muted hover:text-crit"
              >
                <Trash2 className="size-3" />
              </button>
            </div>
          )}
        </div>

        {node.children && node.children.map((child) => renderFolderNode(child, depth + 1))}
      </div>
    );
  };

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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-border bg-surface p-3">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-fg">{t('admin.files.folders.title')}</span>
            {canManage && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                title={t('admin.files.folders.create')}
                aria-label={t('admin.files.folders.create')}
                onClick={() => {
                  setEditingFolder(null);
                  setFolderDialogOpen(true);
                }}
              >
                <FolderPlus className="size-3.5" />
              </Button>
            )}
          </div>

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => setSelectedFolderId(null)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-surface-subtle/70',
                selectedFolderId === null && 'bg-primary/10 font-semibold text-primary',
              )}
            >
              <FolderOpen className="size-3.5 shrink-0" />
              <span className="truncate">{t('admin.files.folders.allFiles')}</span>
            </button>

            {folders.length === 0 ? (
              <p className="px-2.5 py-3 text-[11px] text-muted">{t('admin.files.folders.empty')}</p>
            ) : (
              folders.map((folder) => renderFolderNode(folder))
            )}
          </div>
        </aside>

        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-60">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('admin.files.filters.searchPlaceholder')}
                  className="pl-8"
                />
              </div>

              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>
                    {t('admin.files.filters.allCategories')}
                  </SelectItem>
                  {FILE_CATEGORY_KEYS.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {t(`admin.files.categories.${cat}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={visibilityFilter} onValueChange={setVisibilityFilter}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>
                    {t('admin.files.filters.allVisibilities')}
                  </SelectItem>
                  {FILE_VISIBILITY_OPTIONS.map((vis) => (
                    <SelectItem key={vis.key} value={vis.key}>
                      {t(`admin.files.visibilities.${vis.key}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>
                    {t('admin.files.filters.allStatuses')}
                  </SelectItem>
                  {FILE_STATUS_KEYS.map((st) => (
                    <SelectItem key={st} value={st}>
                      {t(`admin.files.statuses.${st}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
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

              {canUpload && (
                <Button type="button" size="sm" onClick={() => setUploadOpen(true)}>
                  <Plus className="mr-1.5 size-3.5" />
                  {t('admin.files.actions.upload')}
                </Button>
              )}
            </div>
          </div>

          {filteredFiles.length === 0 ? (
            <FileEmptyCard
              bordered
              icon={<FileIcon className="size-6 text-muted" />}
              title={t('admin.files.library.emptyTitle')}
              description={t('admin.files.library.emptyDescription')}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-surface">
              <Table className="w-full table-fixed text-left text-xs">
                <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <TableRow>
                    <TableHead className="px-4 py-2.5">{t('admin.files.columns.file')}</TableHead>
                    <TableHead className="w-24 px-3 py-2.5">{t('admin.files.columns.category')}</TableHead>
                    <TableHead className="w-24 px-3 py-2.5">{t('admin.files.columns.size')}</TableHead>
                    <TableHead className="w-24 px-3 py-2.5">{t('admin.files.columns.visibility')}</TableHead>
                    <TableHead className="w-20 px-3 py-2.5 text-center">
                      {t('admin.files.columns.usages')}
                    </TableHead>
                    <TableHead className="w-32 px-3 py-2.5">{t('admin.files.columns.status')}</TableHead>
                    <TableHead className="w-24 px-4 py-2.5 text-right">
                      {t('admin.files.columns.actions')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {filteredFiles.map((file) => (
                    <TableRow key={file.id} className="transition-colors hover:bg-surface-subtle/40">
                      <TableCell className="overflow-hidden px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setDetailFileId(file.id)}
                          className="block w-full min-w-0 max-w-full overflow-hidden text-left font-medium text-fg hover:text-primary"
                        >
                          <div className="truncate font-semibold">{file.displayName}</div>
                          <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
                            {[file.code, file.folderName, file.mimeType].filter(Boolean).join(' · ')}
                          </div>
                        </button>
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap">
                        <Badge variant="outline" tone="unknown">
                          {t(`admin.files.categories.${file.categoryName}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-3 font-mono text-[11px] text-fg whitespace-nowrap">
                        {file.sizeFormatted}
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap">
                        <Badge variant="soft" tone={fileVisibilityTone(file.visibilityName)}>
                          {t(`admin.files.visibilities.${file.visibilityName}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-3 text-center font-mono text-fg">
                        {formatNumber(file.usageCount, locale)}
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap">
                        <Badge variant="soft" tone={fileStatusTone(file.statusName)}>
                          {t(`admin.files.statuses.${file.statusName}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title={t('admin.files.actions.view')}
                            aria-label={t('admin.files.actions.view')}
                            onClick={() => setDetailFileId(file.id)}
                          >
                            <Eye className="size-3.5" />
                          </Button>
                          {canDownload && file.statusName === 'ACTIVE' && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              title={t('admin.files.actions.download')}
                              aria-label={t('admin.files.actions.download')}
                              onClick={() => void adminFilesApi.downloadFileWithAuth(file)}
                            >
                              <Download className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      {folderDialogOpen && (
        <FolderFormDialog
          key={editingFolder ? `edit-folder-${editingFolder.id}` : 'create-folder'}
          open={folderDialogOpen}
          editingFolder={editingFolder}
          folders={folders}
          defaultParentId={selectedFolderId}
          onOpenChange={setFolderDialogOpen}
          onSaved={refreshAll}
        />
      )}

      {uploadOpen && (
        <UploadFileDialog
          open={uploadOpen}
          folders={folders}
          defaultFolderId={selectedFolderId}
          onOpenChange={setUploadOpen}
          onUploaded={refreshAll}
        />
      )}

      <FileDetailDrawer
        fileId={detailFileId}
        folders={folders}
        canManage={canManage}
        canDelete={canDelete}
        onClose={() => setDetailFileId(null)}
        onUpdated={refreshAll}
      />

      <ConfirmDialog
        open={deleteFolderTarget !== null}
        onOpenChange={(open) => !open && setDeleteFolderTarget(null)}
        title={t('admin.files.folders.confirmDeleteTitle')}
        description={t('admin.files.folders.confirmDeleteDesc', {
          name: deleteFolderTarget?.name ?? '',
        })}
        confirmLabel={t('admin.files.folders.confirmDeleteBtn')}
        tone="danger"
        loading={isDeletingFolder}
        onConfirm={() => {
          if (deleteFolderTarget) runDeleteFolder(deleteFolderTarget.id);
        }}
      />
    </div>
  );
};
