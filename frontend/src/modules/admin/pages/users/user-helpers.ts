import { USER_STATUS, type UserStatusName } from '../../../users/enum/users.enum';

export function resolveStatusName(status: number, statusName?: string): UserStatusName {
  if (
    statusName === 'ACTIVE' ||
    statusName === 'INACTIVE' ||
    statusName === 'LOCKED' ||
    statusName === 'ARCHIVED'
  ) {
    return statusName;
  }
  if (status === USER_STATUS.LOCKED) return 'LOCKED';
  if (status === USER_STATUS.INACTIVE) return 'INACTIVE';
  if (status === USER_STATUS.ARCHIVED) return 'ARCHIVED';
  return 'ACTIVE';
}

export function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}
