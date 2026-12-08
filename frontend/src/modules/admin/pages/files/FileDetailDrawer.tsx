import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Link2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { CopyButton } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@core/ui/primitives';
import {
  adminFilesApi,
  type FileFolderItem,
  type FileIntegrityVerificationItem,
  type FileRecordItem,
  type TemporaryDownloadLinkItem,
} from '../../services/admin-files.api';
import {
  FILE_SUBJECT_OPTIONS,
  FILE_VISIBILITY_OPTIONS,
  ROOT_FOLDER_VALUE,
  fileStatusTone,
  flattenFolderTree,
} from './file-helpers';

type DrawerTab = 'overview' | 'temp-link' | 'permissions' | 'usages';

export const FileDetailDrawer: React.FC<{
  fileId: number | null;
  folders: readonly FileFolderItem[];
  canManage: boolean;
  canDelete: boolean;
  onClose: () => void;
  onUpdated: () => void;
}> = ({ fileId, folders, canManage, canDelete, onClose, onUpdated }) => {
  const { t } = useLocale();

  const {
    data: file,
    isLoading,
    refetch,
  } = useLiveQuery(
    ['admin', 'files', 'detail', fileId],
    () => adminFilesApi.getFileById(fileId ?? 0),
    { enabled: fileId !== null },
  );

  return (
    <Sheet open={fileId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full max-w-2xl overflow-y-auto p-6">
        <div className="space-y-1 border-b border-border pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle>{file?.displayName ?? t('admin.files.actions.view')}</SheetTitle>
            {file && (
              <Badge variant="soft" tone={fileStatusTone(file.statusName)}>
                {t(`admin.files.statuses.${file.statusName}`)}
              </Badge>
            )}
          </div>
          <SheetDescription>{t('admin.files.detail.subtitle')}</SheetDescription>
        </div>

        {isLoading || !file ? (
          <div className="flex min-h-[200px] items-center justify-center text-xs text-muted">
            {t('admin.files.detail.loading')}
          </div>
        ) : (
          <FileDetailBody
            key={`${file.id}-${file.updatedAt}`}
            file={file}
            folders={folders}
            canManage={canManage}
            canDelete={canDelete}
            onClose={onClose}
            onRefresh={() => {
              void refetch();
              onUpdated();
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};

const FileDetailBody: React.FC<{
  file: FileRecordItem;
  folders: readonly FileFolderItem[];
  canManage: boolean;
  canDelete: boolean;
  onClose: () => void;
  onRefresh: () => void;
}> = ({ file, folders, canManage, canDelete, onClose, onRefresh }) => {
  const { t, locale } = useLocale();
  const [activeTab, setActiveTab] = useState<DrawerTab>('overview');

  const [displayName, setDisplayName] = useState(file.displayName);
  const [folderValue, setFolderValue] = useState(
    file.folderId ? String(file.folderId) : ROOT_FOLDER_VALUE,
  );
  const [visibility, setVisibility] = useState(String(file.visibility));
  const [quarantineReason, setQuarantineReason] = useState('');
  const [integrity, setIntegrity] = useState<FileIntegrityVerificationItem | null>(null);

  const [ttlSec, setTtlSec] = useState('3600');
  const [disposition, setDisposition] = useState<'attachment' | 'inline'>('attachment');
  const [tempLink, setTempLink] = useState<TemporaryDownloadLinkItem | null>(null);

  const [subjectType, setSubjectType] = useState<'USER' | 'ROLE' | 'ORG_UNIT'>('USER');
  const [subjectId, setSubjectId] = useState('');
  const [canViewPerm, setCanViewPerm] = useState(true);
  const [canDownloadPerm, setCanDownloadPerm] = useState(false);
  const [permNote, setPermNote] = useState('');

  const [usageModule, setUsageModule] = useState('');
  const [usageEntityType, setUsageEntityType] = useState('');
  const [usageEntityId, setUsageEntityId] = useState('');
  const [usageField, setUsageField] = useState('');

  const flatFolders = flattenFolderTree(folders);

  const { data: permissionsData, refetch: refetchPerms } = useLiveQuery(
    ['admin', 'files', 'permissions', file.id],
    () => adminFilesApi.listPermissions(file.id),
  );
  const { data: usagesData, refetch: refetchUsages } = useLiveQuery(
    ['admin', 'files', 'usages', file.id],
    () => adminFilesApi.listUsages(file.id),
  );

  const permissions = permissionsData ?? file.permissions ?? [];
  const usages = usagesData ?? file.usages ?? [];

  const { mutate: runUpdate, isPending: isUpdating } = useAppMutation({
    mutationFn: () =>
      adminFilesApi.updateFile(file.id, {
        displayName: displayName.trim(),
        folderId: folderValue === ROOT_FOLDER_VALUE ? null : Number(folderValue),
        visibility: Number(visibility),
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.fileUpdated'));
      onRefresh();
    },
  });

  const { mutate: runVerify, isPending: isVerifying } = useAppMutation({
    mutationFn: () => adminFilesApi.verifyIntegrity(file.id),
    success: false,
    onSuccess: (res) => setIntegrity(res),
  });

  const { mutate: runPublish, isPending: isPublishing } = useAppMutation({
    mutationFn: () => adminFilesApi.publishFile(file.id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.published'));
      onRefresh();
    },
  });

  const { mutate: runQuarantine, isPending: isQuarantining } = useAppMutation({
    mutationFn: () => adminFilesApi.quarantineFile(file.id, quarantineReason.trim() || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.quarantined'));
      setQuarantineReason('');
      onRefresh();
    },
  });

  const { mutate: runTrash, isPending: isTrashing } = useAppMutation({
    mutationFn: () => adminFilesApi.moveToTrash(file.id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.movedToTrash'));
      onRefresh();
      onClose();
    },
  });

  const { mutate: runTempLink, isPending: isGeneratingLink } = useAppMutation({
    mutationFn: () =>
      adminFilesApi.createTemporaryLink(file.id, {
        expiresInSeconds: Number(ttlSec),
        disposition,
      }),
    success: false,
    onSuccess: (res) => {
      toast.success(t('admin.files.toast.tempLinkCreated'));
      setTempLink(res);
    },
  });

  const { mutate: runGrantPerm, isPending: isGranting } = useAppMutation({
    mutationFn: () =>
      adminFilesApi.grantPermission(file.id, {
        subjectType,
        subjectId: subjectId.trim(),
        canView: canViewPerm,
        canDownload: canDownloadPerm,
        note: permNote.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.permissionGranted'));
      setSubjectId('');
      setPermNote('');
      void refetchPerms();
      onRefresh();
    },
  });

  const { mutate: runRevokePerm } = useAppMutation({
    mutationFn: (permId: number) => adminFilesApi.revokePermission(file.id, permId),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.permissionRevoked'));
      void refetchPerms();
      onRefresh();
    },
  });

  const { mutate: runAttachUsage, isPending: isAttaching } = useAppMutation({
    mutationFn: () =>
      adminFilesApi.attachUsage(file.id, {
        moduleName: usageModule.trim(),
        entityType: usageEntityType.trim(),
        entityId: usageEntityId.trim(),
        fieldName: usageField.trim() || 'default',
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.usageAttached'));
      setUsageModule('');
      setUsageEntityType('');
      setUsageEntityId('');
      setUsageField('');
      void refetchUsages();
      onRefresh();
    },
  });

  const { mutate: runRemoveUsage } = useAppMutation({
    mutationFn: (usageId: number) => adminFilesApi.removeUsage(file.id, usageId),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.files.toast.usageRemoved'));
      void refetchUsages();
      onRefresh();
    },
  });

  const innerTabs: ReadonlyArray<{ id: DrawerTab; label: string }> = [
    { id: 'overview', label: t('admin.files.detail.tabs.overview') },
    { id: 'temp-link', label: t('admin.files.detail.tabs.tempLink') },
    {
      id: 'permissions',
      label: t('admin.files.detail.tabs.permissions', {
        count: formatNumber(permissions.length, locale),
      }),
    },
    {
      id: 'usages',
      label: t('admin.files.detail.tabs.usages', {
        count: formatNumber(usages.length, locale),
      }),
    },
  ];

  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void adminFilesApi.downloadFileWithAuth(file)}
        >
          <Download className="mr-1.5 size-3.5" />
          {t('admin.files.actions.download')}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void adminFilesApi.openFileWithAuth(file)}
        >
          <ExternalLink className="mr-1.5 size-3.5" />
          {t('admin.files.actions.openPreview')}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isVerifying}
          onClick={() => runVerify()}
        >
          <ShieldCheck className="mr-1.5 size-3.5" />
          {isVerifying
            ? t('admin.files.actions.verifying')
            : t('admin.files.actions.verifyIntegrity')}
        </Button>

        {canManage &&
          (file.statusName === 'PENDING_SCAN' || file.statusName === 'QUARANTINED') && (
            <Button
              type="button"
              size="sm"
              disabled={isPublishing}
              onClick={() => runPublish()}
            >
              <CheckCircle2 className="mr-1.5 size-3.5" />
              {t('admin.files.actions.publish')}
            </Button>
          )}
      </div>

      {integrity && (
        <div
          className={cn(
            'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs',
            integrity.intact
              ? 'border-ok/30 bg-ok/5 text-ok'
              : 'border-crit/30 bg-crit/5 text-crit',
          )}
        >
          {integrity.intact ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertTriangle className="size-4 shrink-0" />
          )}
          <span>
            {integrity.intact
              ? t('admin.files.detail.integrityOk')
              : t('admin.files.detail.integrityMismatch')}
          </span>
        </div>
      )}

      <nav className="flex items-center gap-4 overflow-x-auto border-b border-border text-xs font-medium whitespace-nowrap">
        {innerTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'border-b-2 pb-2 transition-colors',
              activeTab === tab.id
                ? 'border-primary font-semibold text-fg'
                : 'border-transparent text-muted hover:text-fg',
            )}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface-subtle/50 p-3">
              <div className="text-[11px] font-medium text-muted">
                {t('admin.files.detail.fields.code')}
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-fg">
                <span className="truncate">{file.code}</span>
                <CopyButton value={file.code} />
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-subtle/50 p-3">
              <div className="text-[11px] font-medium text-muted">
                {t('admin.files.detail.fields.sizeAndMime')}
              </div>
              <div className="mt-1 font-mono text-xs text-fg">
                {`${file.sizeFormatted} · ${file.mimeType}`}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-subtle/50 p-3">
              <div className="text-[11px] font-medium text-muted">
                {t('admin.files.detail.fields.checksum')}
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-fg">
                <span className="truncate">{file.checksumSha256}</span>
                <CopyButton value={file.checksumSha256} />
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-subtle/50 p-3">
              <div className="text-[11px] font-medium text-muted">
                {t('admin.files.detail.fields.uploader')}
              </div>
              <div className="mt-1 text-xs text-fg">
                {file.uploadedByUser?.fullName ?? file.uploadedByUser?.username ?? file.storageDriver}
              </div>
            </div>
          </div>

          {canManage && (
            <form
              className="space-y-3 rounded-lg border border-border bg-surface p-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (displayName.trim() && !isUpdating) runUpdate();
              }}
            >
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.files.detail.fields.displayName')}
                </label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-fg">
                    {t('admin.files.detail.fields.folder')}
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
                    {t('admin.files.detail.fields.visibility')}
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

              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={!displayName.trim() || isUpdating}>
                  {isUpdating ? t('admin.files.actions.saving') : t('admin.files.actions.saveChanges')}
                </Button>
              </div>
            </form>
          )}

          {canManage && file.statusName === 'ACTIVE' && (
            <div className="space-y-2 rounded-lg border border-warn/30 bg-warn/5 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-warn">
                <ShieldAlert className="size-3.5" />
                <span>{t('admin.files.actions.quarantine')}</span>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={quarantineReason}
                  onChange={(e) => setQuarantineReason(e.target.value)}
                  placeholder={t('admin.files.detail.fields.quarantinePlaceholder')}
                  className="flex-1"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isQuarantining}
                  onClick={() => runQuarantine()}
                >
                  {t('admin.files.actions.quarantine')}
                </Button>
              </div>
            </div>
          )}

          {canDelete && file.statusName !== 'TRASHED' && (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isTrashing}
                onClick={() => runTrash()}
              >
                <Trash2 className="mr-1.5 size-3.5 text-crit" />
                {t('admin.files.actions.moveToTrash')}
              </Button>
            </div>
          )}
        </div>
      )}

      {activeTab === 'temp-link' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.files.detail.tempLink.ttlLabel')}
              </label>
              <Select value={ttlSec} onValueChange={setTtlSec}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="300">{t('admin.files.detail.tempLink.ttl5m')}</SelectItem>
                  <SelectItem value="900">{t('admin.files.detail.tempLink.ttl15m')}</SelectItem>
                  <SelectItem value="3600">{t('admin.files.detail.tempLink.ttl1h')}</SelectItem>
                  <SelectItem value="86400">{t('admin.files.detail.tempLink.ttl24h')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.files.detail.tempLink.dispositionLabel')}
              </label>
              <Select
                value={disposition}
                onValueChange={(v) => setDisposition(v as 'attachment' | 'inline')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="attachment">
                    {t('admin.files.detail.tempLink.attachment')}
                  </SelectItem>
                  <SelectItem value="inline">
                    {t('admin.files.detail.tempLink.inline')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button type="button" size="sm" disabled={isGeneratingLink} onClick={() => runTempLink()}>
            <Link2 className="mr-1.5 size-3.5" />
            {isGeneratingLink
              ? t('admin.files.detail.tempLink.generating')
              : t('admin.files.detail.tempLink.generate')}
          </Button>

          {tempLink && (
            <div className="space-y-1.5 rounded-lg border border-border bg-surface-subtle/50 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-fg">{tempLink.downloadUrl}</span>
                <CopyButton value={tempLink.downloadUrl} />
              </div>
              <div className="text-[11px] text-muted">
                {t('admin.files.detail.tempLink.expiresAt', {
                  time: formatDateTime(tempLink.expiresAt, locale),
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'permissions' && (
        <div className="space-y-4">
          {permissions.length === 0 ? (
            <p className="text-xs text-muted">{t('admin.files.detail.permissions.empty')}</p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {permissions.map((perm) => (
                <div
                  key={perm.id}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-fg">
                      <UserCheck className="size-3.5 text-primary" />
                      <Badge variant="outline" tone="unknown">
                        {t(`admin.files.subjects.${perm.subjectTypeName}`)}
                      </Badge>
                      <span className="font-mono">{perm.subjectId}</span>
                    </div>
                    {perm.note && <div className="text-[11px] text-muted">{perm.note}</div>}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {perm.canView && (
                      <Badge variant="soft" tone="info">
                        {t('admin.files.detail.permissions.viewBadge')}
                      </Badge>
                    )}
                    {perm.canDownload && (
                      <Badge variant="soft" tone="ok">
                        {t('admin.files.detail.permissions.downloadBadge')}
                      </Badge>
                    )}
                    {canManage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        title={t('admin.files.detail.permissions.revoke')}
                        aria-label={t('admin.files.detail.permissions.revoke')}
                        onClick={() => runRevokePerm(perm.id)}
                      >
                        <Trash2 className="size-3.5 text-crit" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {canManage && (
            <form
              className="space-y-2.5 rounded-lg border border-border bg-surface-subtle/40 p-3 text-xs"
              onSubmit={(e) => {
                e.preventDefault();
                if (subjectId.trim() && !isGranting) runGrantPerm();
              }}
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Select
                  value={subjectType}
                  onValueChange={(v) => setSubjectType(v as 'USER' | 'ROLE' | 'ORG_UNIT')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FILE_SUBJECT_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {t(`admin.files.subjects.${opt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Input
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  placeholder={t('admin.files.detail.permissions.subjectIdPlaceholder')}
                  required
                />
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1.5 text-fg">
                  <input
                    type="checkbox"
                    checked={canViewPerm}
                    onChange={(e) => setCanViewPerm(e.target.checked)}
                    className="size-3.5 rounded border-border accent-primary"
                  />
                  <span>{t('admin.files.detail.permissions.canView')}</span>
                </label>

                <label className="flex items-center gap-1.5 text-fg">
                  <input
                    type="checkbox"
                    checked={canDownloadPerm}
                    onChange={(e) => setCanDownloadPerm(e.target.checked)}
                    className="size-3.5 rounded border-border accent-primary"
                  />
                  <span>{t('admin.files.detail.permissions.canDownload')}</span>
                </label>
              </div>

              <div className="flex gap-2">
                <Input
                  value={permNote}
                  onChange={(e) => setPermNote(e.target.value)}
                  placeholder={t('admin.files.detail.permissions.notePlaceholder')}
                  className="flex-1"
                />
                <Button type="submit" size="sm" disabled={!subjectId.trim() || isGranting}>
                  {isGranting
                    ? t('admin.files.detail.permissions.granting')
                    : t('admin.files.detail.permissions.grant')}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {activeTab === 'usages' && (
        <div className="space-y-4">
          {usages.length === 0 ? (
            <p className="text-xs text-muted">{t('admin.files.detail.usages.empty')}</p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {usages.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-mono font-medium text-fg">
                      {`${u.moduleName} · ${u.entityType} #${u.entityId}`}
                    </div>
                    <div className="text-[11px] text-muted">{u.fieldName}</div>
                  </div>
                  {canManage && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      title={t('admin.files.detail.usages.remove')}
                      aria-label={t('admin.files.detail.usages.remove')}
                      onClick={() => runRemoveUsage(u.id)}
                    >
                      <Trash2 className="size-3.5 text-crit" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {canManage && (
            <form
              className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface-subtle/40 p-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  usageModule.trim() &&
                  usageEntityType.trim() &&
                  usageEntityId.trim() &&
                  !isAttaching
                ) {
                  runAttachUsage();
                }
              }}
            >
              <Input
                value={usageModule}
                onChange={(e) => setUsageModule(e.target.value)}
                placeholder={t('admin.files.detail.usages.modulePlaceholder')}
                required
              />
              <Input
                value={usageEntityType}
                onChange={(e) => setUsageEntityType(e.target.value)}
                placeholder={t('admin.files.detail.usages.entityTypePlaceholder')}
                required
              />
              <Input
                value={usageEntityId}
                onChange={(e) => setUsageEntityId(e.target.value)}
                placeholder={t('admin.files.detail.usages.entityIdPlaceholder')}
                required
              />
              <div className="flex gap-1.5">
                <Input
                  value={usageField}
                  onChange={(e) => setUsageField(e.target.value)}
                  placeholder={t('admin.files.detail.usages.fieldPlaceholder')}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    !usageModule.trim() ||
                    !usageEntityType.trim() ||
                    !usageEntityId.trim() ||
                    isAttaching
                  }
                >
                  {isAttaching
                    ? t('admin.files.detail.usages.attaching')
                    : t('admin.files.detail.usages.attach')}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
