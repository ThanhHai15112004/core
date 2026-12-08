import { filesApi } from '../../files/services/files.api';
import type {
  CleanupUnusedFilesItem,
  FileFolderItem,
  FileIntegrityVerificationItem,
  FilePermissionItem,
  FileRecordItem,
  FileStatsItem,
  FileUsageItem,
  ListFilesFilterParams,
  TemporaryDownloadLinkItem,
} from '../../files/types/files.types';

export type {
  CleanupUnusedFilesItem,
  FileFolderItem,
  FileIntegrityVerificationItem,
  FilePermissionItem,
  FileRecordItem,
  FileStatsItem,
  FileUsageItem,
  ListFilesFilterParams,
  TemporaryDownloadLinkItem,
};

/** Facade API thống nhất cho phân hệ Tệp & Media (`/admin/files/*`). */
export const adminFilesApi = {
  getStats: (): Promise<FileStatsItem> => filesApi.getStats(),

  listFolders: (tree = true): Promise<FileFolderItem[]> => filesApi.listFolders(tree),

  createFolder: (payload: {
    name: string;
    parentId?: number | null;
    description?: string | null;
  }): Promise<FileFolderItem> => filesApi.createFolder(payload),

  updateFolder: (
    id: number,
    payload: { name?: string; parentId?: number | null; description?: string | null },
  ): Promise<FileFolderItem> => filesApi.updateFolder(id, payload),

  deleteFolder: (id: number): Promise<{ deleted: boolean; id: number }> =>
    filesApi.deleteFolder(id),

  listFiles: async (params: ListFilesFilterParams = {}): Promise<FileRecordItem[]> => {
    const res = await filesApi.listFiles({ limit: 100, ...params });
    return res.data;
  },

  getFileById: (id: number): Promise<FileRecordItem> => filesApi.getFileById(id),

  uploadBrowserFile: filesApi.uploadBrowserFile,

  updateFile: (
    id: number,
    payload: {
      displayName?: string;
      folderId?: number | null;
      visibility?: number;
    },
  ): Promise<FileRecordItem> => filesApi.updateFile(id, payload),

  moveToTrash: (id: number): Promise<FileRecordItem> => filesApi.moveToTrash(id),

  restoreFromTrash: (id: number): Promise<FileRecordItem> => filesApi.restoreFromTrash(id),

  purgeFile: (id: number): Promise<{ purged: boolean; id: number; storageKey: string }> =>
    filesApi.purgeFile(id),

  purgeExpiredTrash: (): Promise<{ purgedCount: number; purgedIds: number[] }> =>
    filesApi.purgeExpiredTrash(),

  cleanupUnusedFiles: (payload: {
    olderThanDays?: number;
    action?: 'trash' | 'purge';
  }): Promise<CleanupUnusedFilesItem> => filesApi.cleanupUnusedFiles(payload),

  publishFile: (id: number): Promise<FileRecordItem> => filesApi.publishFile(id),

  quarantineFile: (id: number, reason?: string): Promise<FileRecordItem> =>
    filesApi.quarantineFile(id, reason),

  verifyIntegrity: (id: number): Promise<FileIntegrityVerificationItem> =>
    filesApi.verifyIntegrity(id),

  listPermissions: (fileId: number): Promise<FilePermissionItem[]> =>
    filesApi.listPermissions(fileId),

  grantPermission: (
    fileId: number,
    payload: {
      subjectType: 'USER' | 'ROLE' | 'ORG_UNIT';
      subjectId: string | number;
      canView?: boolean;
      canDownload?: boolean;
      note?: string | null;
    },
  ): Promise<FilePermissionItem> => filesApi.grantPermission(fileId, payload),

  revokePermission: (
    fileId: number,
    permissionId: number,
  ): Promise<{ revoked: boolean; permissionId: number }> =>
    filesApi.revokePermission(fileId, permissionId),

  listUsages: (fileId: number): Promise<FileUsageItem[]> => filesApi.listUsages(fileId),

  attachUsage: (
    fileId: number,
    payload: {
      moduleName: string;
      entityType: string;
      entityId: string | number;
      fieldName?: string | null;
      note?: string | null;
    },
  ): Promise<FileUsageItem> => filesApi.attachUsage(fileId, payload),

  removeUsage: (
    fileId: number,
    usageId: number,
  ): Promise<{ removed: boolean; usageId: number; usageCount: number }> =>
    filesApi.removeUsage(fileId, usageId),

  createTemporaryLink: (
    fileId: number,
    payload: { expiresInSeconds?: number; disposition?: 'attachment' | 'inline' },
  ): Promise<TemporaryDownloadLinkItem> => filesApi.createTemporaryLink(fileId, payload),

  openFileWithAuth: (file: FileRecordItem): Promise<void> => filesApi.openFileWithAuth(file),

  downloadFileWithAuth: (file: FileRecordItem): Promise<void> => filesApi.downloadFileWithAuth(file),
};
