import type { FileFolderItem } from '../../services/admin-files.api';

export const ALL_FILTER = '__all__';
export const ROOT_FOLDER_VALUE = '__root__';

export const FILE_CATEGORY_KEYS = [
  'IMAGE',
  'VIDEO',
  'AUDIO',
  'DOCUMENT',
  'SPREADSHEET',
  'ARCHIVE',
  'OTHER',
] as const;

export const FILE_VISIBILITY_OPTIONS: ReadonlyArray<{
  readonly code: 1 | 2 | 3;
  readonly key: 'PRIVATE' | 'INTERNAL' | 'PUBLIC';
}> = [
  { code: 1, key: 'PRIVATE' },
  { code: 2, key: 'INTERNAL' },
  { code: 3, key: 'PUBLIC' },
];

export const FILE_STATUS_KEYS = [
  'ACTIVE',
  'PENDING_SCAN',
  'QUARANTINED',
  'TRASHED',
  'MISSING',
] as const;

export const FILE_SUBJECT_OPTIONS = ['USER', 'ROLE', 'ORG_UNIT'] as const;

export type BadgeTone = 'ok' | 'warn' | 'crit' | 'info' | 'unknown';

export function fileStatusTone(statusName: string): BadgeTone {
  switch (statusName.toUpperCase()) {
    case 'ACTIVE':
      return 'ok';
    case 'PENDING_SCAN':
      return 'info';
    case 'TRASHED':
      return 'warn';
    case 'QUARANTINED':
    case 'MISSING':
    case 'PURGED':
      return 'crit';
    default:
      return 'unknown';
  }
}

export function fileVisibilityTone(visibilityName: string): BadgeTone {
  switch (visibilityName.toUpperCase()) {
    case 'PUBLIC':
      return 'ok';
    case 'INTERNAL':
      return 'info';
    case 'PRIVATE':
      return 'unknown';
    default:
      return 'unknown';
  }
}

export interface FlattenedFolderOption {
  readonly id: number;
  readonly label: string;
  readonly folder: FileFolderItem;
}

export function flattenFolderTree(
  folders: readonly FileFolderItem[],
  depth = 0,
): FlattenedFolderOption[] {
  const result: FlattenedFolderOption[] = [];
  for (const folder of folders) {
    const prefix = depth > 0 ? `${'— '.repeat(depth)}` : '';
    result.push({
      id: folder.id,
      label: `${prefix}${folder.name}`,
      folder,
    });
    if (folder.children && folder.children.length > 0) {
      result.push(...flattenFolderTree(folder.children, depth + 1));
    }
  }
  return result;
}
