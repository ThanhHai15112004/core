import { BadRequestAppException, defaultCodeRegistry } from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';

export const FILE_STATUS = {
  ACTIVE: 1,
  TRASHED: 2,
  PURGED: 3,
  MISSING: 4,
  PENDING_SCAN: 5,
  QUARANTINED: 6,
} as const;

export type FileStatusCode = (typeof FILE_STATUS)[keyof typeof FILE_STATUS];
export type FileStatusName = keyof typeof FILE_STATUS;

export const FILE_CATEGORY = {
  IMAGE: 1,
  VIDEO: 2,
  AUDIO: 3,
  DOCUMENT: 4,
  SPREADSHEET: 5,
  ARCHIVE: 6,
  OTHER: 7,
} as const;

export type FileCategoryCode = (typeof FILE_CATEGORY)[keyof typeof FILE_CATEGORY];
export type FileCategoryName = keyof typeof FILE_CATEGORY;

export const FILE_VISIBILITY = {
  PRIVATE: 1,
  INTERNAL: 2,
  PUBLIC: 3,
} as const;

export type FileVisibilityCode = (typeof FILE_VISIBILITY)[keyof typeof FILE_VISIBILITY];
export type FileVisibilityName = keyof typeof FILE_VISIBILITY;

export const FILE_PERMISSION_SUBJECT = {
  USER: 1,
  ROLE: 2,
  ORG_UNIT: 3,
} as const;

export type FilePermissionSubjectCode =
  (typeof FILE_PERMISSION_SUBJECT)[keyof typeof FILE_PERMISSION_SUBJECT];
export type FilePermissionSubjectName = keyof typeof FILE_PERMISSION_SUBJECT;

/** Phân giải trạng thái tệp tin thông qua CodeRegistryService (`files.status`) */
export function parseFileStatus(val: unknown): FileStatusCode {
  if (typeof val === 'string') {
    const upper = val.trim().toUpperCase();
    if (upper === 'PENDING_SCAN' || upper === 'PENDING' || upper === '5') {
      return FILE_STATUS.PENDING_SCAN;
    }
    if (upper === 'QUARANTINED' || upper === 'QUARANTINE' || upper === '6') {
      return FILE_STATUS.QUARANTINED;
    }
  }
  const resolved = defaultCodeRegistry.parseToNumericCode('files.status', val, FILE_STATUS.ACTIVE);
  if (
    resolved === FILE_STATUS.TRASHED ||
    resolved === FILE_STATUS.PURGED ||
    resolved === FILE_STATUS.MISSING ||
    resolved === FILE_STATUS.PENDING_SCAN ||
    resolved === FILE_STATUS.QUARANTINED
  ) {
    return resolved;
  }
  return FILE_STATUS.ACTIVE;
}

/** Tra cứu tên trạng thái tệp tin từ `files.status` */
export function getFileStatusName(code: number): FileStatusName {
  if (code === FILE_STATUS.MISSING) return 'MISSING';
  if (code === FILE_STATUS.PENDING_SCAN) return 'PENDING_SCAN';
  if (code === FILE_STATUS.QUARANTINED) return 'QUARANTINED';
  const name = defaultCodeRegistry.getCodeName('files.status', code, 'ACTIVE');
  if (
    name === 'TRASHED' ||
    name === 'PURGED' ||
    name === 'MISSING' ||
    name === 'PENDING_SCAN' ||
    name === 'QUARANTINED'
  ) {
    return name;
  }
  return 'ACTIVE';
}

/** Phân giải phân loại nhóm tệp tin qua CodeRegistryService (`files.category`) */
export function parseFileCategory(val: unknown): FileCategoryCode {
  const resolved = defaultCodeRegistry.parseToNumericCode(
    'files.category',
    val,
    FILE_CATEGORY.OTHER,
  );
  if (resolved >= 1 && resolved <= 7) {
    return resolved as FileCategoryCode;
  }
  return FILE_CATEGORY.OTHER;
}

/** Tra cứu tên nhóm tệp tin từ `files.category` */
export function getFileCategoryName(code: number): FileCategoryName {
  const name = defaultCodeRegistry.getCodeName('files.category', code, 'OTHER');
  if (
    name === 'IMAGE' ||
    name === 'VIDEO' ||
    name === 'AUDIO' ||
    name === 'DOCUMENT' ||
    name === 'SPREADSHEET' ||
    name === 'ARCHIVE'
  ) {
    return name;
  }
  return 'OTHER';
}

/** Phân giải mức độ hiển thị tệp tin qua CodeRegistryService (`files.visibility`) */
export function parseFileVisibility(val: unknown): FileVisibilityCode {
  const resolved = defaultCodeRegistry.parseToNumericCode(
    'files.visibility',
    val,
    FILE_VISIBILITY.PRIVATE,
  );
  if (resolved === FILE_VISIBILITY.INTERNAL || resolved === FILE_VISIBILITY.PUBLIC) {
    return resolved;
  }
  return FILE_VISIBILITY.PRIVATE;
}

/** Tra cứu tên mức độ hiển thị tệp tin từ `files.visibility` */
export function getFileVisibilityName(code: number): FileVisibilityName {
  const name = defaultCodeRegistry.getCodeName('files.visibility', code, 'PRIVATE');
  if (name === 'INTERNAL' || name === 'PUBLIC') {
    return name;
  }
  return 'PRIVATE';
}

/** Phân giải loại đối tượng phân quyền tệp tin qua CodeRegistryService (`files.permission_subject_type`) */
export function parseFilePermissionSubjectType(val: unknown): FilePermissionSubjectCode {
  if (typeof val === 'string') {
    const upper = val.trim().toUpperCase();
    if (upper === 'ROLE' || upper === '2') return FILE_PERMISSION_SUBJECT.ROLE;
    if (upper === 'ORG_UNIT' || upper === 'ORG' || upper === '3') {
      return FILE_PERMISSION_SUBJECT.ORG_UNIT;
    }
    if (upper === 'USER' || upper === '1') return FILE_PERMISSION_SUBJECT.USER;
  }
  const resolved = defaultCodeRegistry.parseToNumericCode(
    'files.permission_subject_type',
    val,
    FILE_PERMISSION_SUBJECT.USER,
  );
  if (resolved === FILE_PERMISSION_SUBJECT.ROLE || resolved === FILE_PERMISSION_SUBJECT.ORG_UNIT) {
    return resolved;
  }
  return FILE_PERMISSION_SUBJECT.USER;
}

/** Tra cứu tên loại đối tượng phân quyền tệp tin từ `files.permission_subject_type` */
export function getFilePermissionSubjectTypeName(code: number): FilePermissionSubjectName {
  if (code === FILE_PERMISSION_SUBJECT.ROLE) return 'ROLE';
  if (code === FILE_PERMISSION_SUBJECT.ORG_UNIT) return 'ORG_UNIT';
  const name = defaultCodeRegistry.getCodeName('files.permission_subject_type', code, 'USER');
  if (name === 'ROLE' || name === 'ORG_UNIT') {
    return name;
  }
  return 'USER';
}

export interface FileSummary {
  readonly id: number;
  readonly code: string;
  readonly displayName: string;
  readonly originalName: string;
  readonly mimeType: string;
  readonly extension: string;
  readonly category: FileCategoryCode;
  readonly categoryName: FileCategoryName;
  readonly sizeBytes: number;
  readonly sizeFormatted: string;
  readonly status: FileStatusCode;
  readonly statusName: FileStatusName;
  readonly visibility: FileVisibilityCode;
  readonly visibilityName: FileVisibilityName;
  readonly usageCount: number;
}

export interface AttachFileUsageInput {
  readonly fileId: number;
  readonly moduleName: string;
  readonly entityType: string;
  readonly entityId: string | number;
  readonly fieldName?: string;
  readonly note?: string | null;
  readonly actorId?: number | null;
}

export interface FileIntegrityVerificationSummary {
  readonly fileId: number;
  readonly expectedChecksumSha256: string;
  readonly actualChecksumSha256: string | null;
  readonly intact: boolean;
  readonly status: FileStatusCode;
  readonly statusName: FileStatusName;
  readonly duplicateFileIds: readonly number[];
  readonly verifiedAt: string;
}

export interface IFilesPublicService {
  findByIds(ids: readonly number[]): Promise<FileSummary[]>;
  ensureActiveFilesExist(ids: readonly number[]): Promise<FileSummary[]>;
  attachUsage(input: AttachFileUsageInput): Promise<void>;
  detachUsage(params: {
    readonly fileId: number;
    readonly moduleName: string;
    readonly entityType: string;
    readonly entityId: string | number;
    readonly fieldName?: string;
  }): Promise<void>;
  syncEntityFileUsages(params: {
    readonly moduleName: string;
    readonly entityType: string;
    readonly entityId: string | number;
    readonly fieldName?: string;
    readonly fileIds: readonly number[];
    readonly note?: string | null;
    readonly actorId?: number | null;
  }): Promise<void>;
  purgeExpiredTrash(
    actor?: UserIdentity,
    options?: { readonly skipQueuePublish?: boolean },
  ): Promise<{ purgedCount: number; purgedIds: number[]; skippedLegalHoldCount?: number }>;
  verifyFileIntegrity(id: number, actor?: UserIdentity): Promise<FileIntegrityVerificationSummary>;
  cleanupUnusedFiles(
    input?: {
      readonly olderThanDays?: number;
      readonly action?: 'trash' | 'purge';
      readonly organizationUnitId?: number;
    },
    actor?: UserIdentity,
  ): Promise<{
    readonly retentionDays: number;
    readonly action: 'trash' | 'purge';
    readonly cleanedCount: number;
    readonly skippedLegalHoldCount?: number;
    readonly cleanedIds: readonly number[];
  }>;
}

export const FILES_PUBLIC_SERVICE = Symbol('FILES_PUBLIC_SERVICE');

/** Báo lỗi khi file đính kèm không có thật; dự án chưa cài module files thì cũng từ chối */
export async function ensureAttachedFilesExist(
  filesService: IFilesPublicService | null | undefined,
  fileIds: readonly number[],
): Promise<void> {
  if (fileIds.length === 0) return;
  if (!filesService) {
    throw new BadRequestAppException(
      'settings.moduleNotInstalled',
      undefined,
      { module: 'files' },
      'MODULE_NOT_INSTALLED',
    );
  }
  await filesService.ensureActiveFilesExist(fileIds);
}
