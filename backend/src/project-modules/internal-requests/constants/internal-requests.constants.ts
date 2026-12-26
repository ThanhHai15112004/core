export const INTERNAL_REQUEST_CATEGORY = {
  IT_SUPPORT: 'IT_SUPPORT',
  PROCUREMENT: 'PROCUREMENT',
  HR_ADMIN: 'HR_ADMIN',
  ACCESS_REQUEST: 'ACCESS_REQUEST',
  FACILITY: 'FACILITY',
} as const;

export type InternalRequestCategoryCode =
  (typeof INTERNAL_REQUEST_CATEGORY)[keyof typeof INTERNAL_REQUEST_CATEGORY];

export const INTERNAL_REQUEST_CATEGORIES = [
  INTERNAL_REQUEST_CATEGORY.IT_SUPPORT,
  INTERNAL_REQUEST_CATEGORY.PROCUREMENT,
  INTERNAL_REQUEST_CATEGORY.HR_ADMIN,
  INTERNAL_REQUEST_CATEGORY.ACCESS_REQUEST,
  INTERNAL_REQUEST_CATEGORY.FACILITY,
] as const;

export const INTERNAL_REQUEST_PRIORITY = {
  LOW: 'LOW',
  NORMAL: 'NORMAL',
  HIGH: 'HIGH',
  URGENT: 'URGENT',
} as const;

export type InternalRequestPriorityCode =
  (typeof INTERNAL_REQUEST_PRIORITY)[keyof typeof INTERNAL_REQUEST_PRIORITY];

export const INTERNAL_REQUEST_PRIORITIES = [
  INTERNAL_REQUEST_PRIORITY.LOW,
  INTERNAL_REQUEST_PRIORITY.NORMAL,
  INTERNAL_REQUEST_PRIORITY.HIGH,
  INTERNAL_REQUEST_PRIORITY.URGENT,
] as const;

export const INTERNAL_REQUEST_STATUS = {
  DRAFT: 'DRAFT',
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;

export type InternalRequestStatusCode =
  (typeof INTERNAL_REQUEST_STATUS)[keyof typeof INTERNAL_REQUEST_STATUS];

export const INTERNAL_REQUEST_STATUSES = [
  INTERNAL_REQUEST_STATUS.DRAFT,
  INTERNAL_REQUEST_STATUS.PENDING_APPROVAL,
  INTERNAL_REQUEST_STATUS.APPROVED,
  INTERNAL_REQUEST_STATUS.REJECTED,
  INTERNAL_REQUEST_STATUS.CANCELLED,
] as const;

export const INTERNAL_REQUESTS_SEQUENCE_KEY = 'internal_requests.code';
export const INTERNAL_REQUESTS_EXPORT_MAX_ROWS_SETTING = 'internal_requests.export.max_rows';
export const INTERNAL_REQUESTS_NOTIFY_SETTING = 'internal_requests.notify_on_status_change';

export const INTERNAL_REQUESTS_PERMISSIONS = {
  READ: 'internal-requests.read',
  CREATE: 'internal-requests.create',
  UPDATE: 'internal-requests.update',
  APPROVE: 'internal-requests.approve',
  DELETE: 'internal-requests.delete',
  IMPORT: 'internal-requests.import',
  EXPORT: 'internal-requests.export',
} as const;

export const INTERNAL_REQUEST_ALLOWED_TRANSITIONS: Readonly<
  Record<InternalRequestStatusCode, readonly InternalRequestStatusCode[]>
> = {
  DRAFT: ['PENDING_APPROVAL', 'CANCELLED'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: [],
  REJECTED: ['PENDING_APPROVAL', 'CANCELLED'],
  CANCELLED: [],
};

/** Đổi tên nhóm yêu cầu người dùng gõ (kể cả tiếng Việt) sang mã chuẩn; không nhận ra thì là IT */
export function normalizeCategoryCode(raw?: string | null): InternalRequestCategoryCode {
  const upper = (raw ?? '').trim().toUpperCase();
  if ((INTERNAL_REQUEST_CATEGORIES as readonly string[]).includes(upper)) {
    return upper as InternalRequestCategoryCode;
  }
  if (upper.includes('MUA') || upper === 'PROCUREMENT')
    return INTERNAL_REQUEST_CATEGORY.PROCUREMENT;
  if (upper.includes('HR') || upper.includes('NHAN SU') || upper.includes('NHÂN SỰ')) {
    return INTERNAL_REQUEST_CATEGORY.HR_ADMIN;
  }
  if (upper.includes('ACCESS') || upper.includes('QUYEN') || upper.includes('QUYỀN')) {
    return INTERNAL_REQUEST_CATEGORY.ACCESS_REQUEST;
  }
  if (upper.includes('FACILITY') || upper.includes('CSVC')) {
    return INTERNAL_REQUEST_CATEGORY.FACILITY;
  }
  return INTERNAL_REQUEST_CATEGORY.IT_SUPPORT;
}

/** Đổi mức ưu tiên người dùng gõ (THẤP, CAO, KHẨN…) sang mã chuẩn; không nhận ra thì là bình thường */
export function normalizePriorityCode(raw?: string | null): InternalRequestPriorityCode {
  const upper = (raw ?? '').trim().toUpperCase();
  if ((INTERNAL_REQUEST_PRIORITIES as readonly string[]).includes(upper)) {
    return upper as InternalRequestPriorityCode;
  }
  if (upper === 'THAP' || upper === 'THẤP') return INTERNAL_REQUEST_PRIORITY.LOW;
  if (upper === 'CAO') return INTERNAL_REQUEST_PRIORITY.HIGH;
  if (upper.includes('KHAN') || upper.includes('KHẨN')) return INTERNAL_REQUEST_PRIORITY.URGENT;
  return INTERNAL_REQUEST_PRIORITY.NORMAL;
}
