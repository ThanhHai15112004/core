import React, { useState } from 'react';
import { FolderPlus, Sparkles, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatNumber } from '@core/lib/format';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import {
  adminFilesApi,
  type FileFolderItem,
} from '../../services/admin-files.api';
import {
  FILE_VISIBILITY_OPTIONS,
  ROOT_FOLDER_VALUE,
  flattenFolderTree,
} from './file-helpers';

/** Dialog tạo hoặc sửa tên thư mục ảo. */
export const FolderFormDialog: React.FC<{
  open: boolean;
  editingFolder: FileFolderItem | null;
  folders: readonly FileFolderItem[];
  defaultParentId: number | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ open, editingFolder, folders, defaultParentId, onOpenChange, onSaved }) => {
  const { t } = useLocale();
  const [name, setName] = useState(editingFolder?.name ?? '');
  const [parentValue, setParentValue] = useState<string>(
    editingFolder?.parentId
      ? String(editingFolder.parentId)
      : defaultParentId
        ? String(defaultParentId)
        : ROOT_FOLDER_VALUE,
  );
  const [description, setDescription] = useState(editingFolder?.description ?? '');

  const flatFolders = flattenFolderTree(folders).filter(
    (opt) => opt.id !== editingFolder?.id,
  );

  const { mutate: runSave, isPending } = useAppMutation({
    mutationFn: () => {
      const parentId = parentValue === ROOT_FOLDER_VALUE ? null : Number(parentValue);
      if (editingFolder) {
        return adminFilesApi.updateFolder(editingFolder.id, {
          name: name.trim(),
          parentId,
          description: description.trim() || null,
        });
      }
      return adminFilesApi.createFolder({
        name: name.trim(),
        parentId,
        description: description.trim() || null,
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(
        editingFolder
          ? t('admin.files.toast.folderUpdated')
          : t('admin.files.toast.folderCreated'),
      );
      onOpenChange(false);
      onSaved();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderPlus className="size-4 text-primary" />
            <span>
              {editingFolder ? t('admin.files.folders.rename') : t('admin.files.folders.create')}
            </span>
          </DialogTitle>
          <DialogDescription>{t('admin.files.folders.descriptionLabel')}</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && !isPending) runSave();
          }}
        >
          <DialogBody className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.files.folders.nameLabel')}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('admin.files.folders.namePlaceholder')}
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.files.folders.parentLabel')}
              </label>
              <Select value={parentValue} onValueChange={setParentValue}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ROOT_FOLDER_VALUE}>
                    {t('admin.files.folders.rootOption')}
                  </SelectItem>
                  {flatFolders.map((opt) => (
                    <SelectItem key={opt.id} value={String(opt.id)}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.files.folders.descriptionLabel')}
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('admin.files.folders.descriptionPlaceholder')}
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.files.actions.close')}
            </Button>
            <Button type="submit" disabled={!name.trim() || isPending}>
              {isPending ? t('admin.files.folders.saving') : t('admin.files.folders.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog tải tệp lên hệ thống (tự động cắt mảnh với tệp > 4MB). */
export const UploadFileDialog: React.FC<{
  open: boolean;
  folders: readonly FileFolderItem[];
  defaultFolderId: number | null;
  onOpenChange: (open: boolean) => void;
  onUploaded: () => void;
}> = ({ open, folders, defaultFolderId, onOpenChange, onUploaded }) => {
  const { t, locale } = useLocale();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [folderValue, setFolderValue] = useState<string>(
    defaultFolderId ? String(defaultFolderId) : ROOT_FOLDER_VALUE,
  );
  const [visibility, setVisibility] = useState('1');
  const [optimizeImage, setOptimizeImage] = useState(true);
  const [generateThumbnail, setGenerateThumbnail] = useState(true);
  const [stageForScan, setStageForScan] = useState(false);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);

  const flatFolders = flattenFolderTree(folders);

  const { mutate: runUpload, isPending } = useAppMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error('No file selected');
      setProgressPercent(0);
      try {
        return await adminFilesApi.uploadBrowserFile(
          selectedFile,
          {
            folderId: folderValue === ROOT_FOLDER_VALUE ? null : Number(folderValue),
            visibility: Number(visibility),
            optimizeImage,
            generateThumbnail,
            stageForScan,
          },
          (p) => setProgressPercent(p.percent),
        );
      } finally {
        setProgressPercent(null);
      }
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.fileUploaded'));
      onOpenChange(false);
      onUploaded();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="size-4 text-primary" />
            <span>{t('admin.files.uploadDialog.title')}</span>
          </DialogTitle>
          <DialogDescription>{t('admin.files.uploadDialog.description')}</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (selectedFile && !isPending) runUpload();
          }}
        >
          <DialogBody className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.files.uploadDialog.fileLabel')}
              </label>
              <input
                type="file"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-primary"
                required
              />
              {!selectedFile && (
                <p className="mt-1 text-[11px] text-muted">
                  {t('admin.files.uploadDialog.noFileSelected')}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.files.uploadDialog.folderLabel')}
                </label>
                <Select value={folderValue} onValueChange={setFolderValue}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ROOT_FOLDER_VALUE}>
                      {t('admin.files.folders.rootOption')}
                    </SelectItem>
                    {flatFolders.map((opt) => (
                      <SelectItem key={opt.id} value={String(opt.id)}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.files.uploadDialog.visibilityLabel')}
                </label>
                <Select value={visibility} onValueChange={setVisibility}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FILE_VISIBILITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.code} value={String(opt.code)}>
                        {t(`admin.files.visibilities.${opt.key}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-border bg-surface-subtle/40 p-3 text-xs">
              <label className="flex items-center gap-2 text-fg">
                <input
                  type="checkbox"
                  checked={optimizeImage}
                  onChange={(e) => setOptimizeImage(e.target.checked)}
                  className="size-3.5 rounded border-border accent-primary"
                />
                <span>{t('admin.files.uploadDialog.optimizeImage')}</span>
              </label>

              <label className="flex items-center gap-2 text-fg">
                <input
                  type="checkbox"
                  checked={generateThumbnail}
                  onChange={(e) => setGenerateThumbnail(e.target.checked)}
                  className="size-3.5 rounded border-border accent-primary"
                />
                <span>{t('admin.files.uploadDialog.generateThumbnail')}</span>
              </label>

              <label className="flex items-center gap-2 text-fg">
                <input
                  type="checkbox"
                  checked={stageForScan}
                  onChange={(e) => setStageForScan(e.target.checked)}
                  className="size-3.5 rounded border-border accent-primary"
                />
                <span>{t('admin.files.uploadDialog.stageForScan')}</span>
              </label>
            </div>

            {progressPercent !== null && (
              <div className="space-y-1">
                <div className="text-xs font-medium text-primary">
                  {t('admin.files.uploadDialog.uploadingProgress', {
                    percent: formatNumber(progressPercent, locale),
                  })}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.files.actions.close')}
            </Button>
            <Button type="submit" disabled={!selectedFile || isPending}>
              {t('admin.files.uploadDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog dọn tệp không gắn liên kết sử dụng. */
export const CleanupUnusedDialog: React.FC<{
  open: boolean;
  defaultDays: number;
  onOpenChange: (open: boolean) => void;
  onCleaned: () => void;
}> = ({ open, defaultDays, onOpenChange, onCleaned }) => {
  const { t, locale } = useLocale();
  const [days, setDays] = useState(String(defaultDays));
  const [action, setAction] = useState<'trash' | 'purge'>('trash');

  const { mutate: runCleanup, isPending } = useAppMutation({
    mutationFn: () =>
      adminFilesApi.cleanupUnusedFiles({
        olderThanDays: Math.max(0, Number(days) || 0),
        action,
      }),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.files.toast.cleanedUnused', {
          count: formatNumber(res.cleanedCount, locale),
        }),
      );
      onOpenChange(false);
      onCleaned();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <span>{t('admin.files.cleanupDialog.title')}</span>
          </DialogTitle>
          <DialogDescription>{t('admin.files.cleanupDialog.description')}</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!isPending) runCleanup();
          }}
        >
          <DialogBody className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.files.cleanupDialog.olderThanDays')}
              </label>
              <Input
                type="number"
                min={0}
                max={3650}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.files.cleanupDialog.actionLabel')}
              </label>
              <Select
                value={action}
                onValueChange={(v) => setAction(v as 'trash' | 'purge')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="trash">
                    {t('admin.files.cleanupDialog.actionTrash')}
                  </SelectItem>
                  <SelectItem value="purge">
                    {t('admin.files.cleanupDialog.actionPurge')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.files.actions.close')}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? t('admin.files.cleanupDialog.running')
                : t('admin.files.cleanupDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
