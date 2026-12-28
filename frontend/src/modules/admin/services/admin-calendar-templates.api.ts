import { fetchApi, fetchApiWithMeta } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import type {
  CalendarEventDetail,
  CalendarEventItem,
  CalendarHistoryItem,
  CalendarOccurrenceItem,
  CalendarParticipantItem,
  CalendarProviderStatus,
  CalendarRecurrenceRuleItem,
} from '../../calendar/types/calendar.types';

export type {
  CalendarEventDetail,
  CalendarEventItem,
  CalendarHistoryItem,
  CalendarOccurrenceItem,
  CalendarParticipantItem,
  CalendarProviderStatus,
  CalendarRecurrenceRuleItem,
};

export type CalendarConflictItem = {
  readonly conflictType: string;
  readonly conflictingEventId: number;
  readonly conflictingEventCode: string;
  readonly conflictingEventTitle: string;
  readonly overlapStartAt: string;
  readonly overlapEndAt: string;
  readonly resourceCode: string | null;
  readonly userId: number | null;
  readonly organizationUnitId: number | null;
  readonly message: string;
};

export interface CalendarConflictCheckResult {
  readonly hasConflict: boolean;
  readonly resourceConflictCount: number;
  readonly participantConflictCount: number;
  readonly conflicts: readonly CalendarConflictItem[];
}

export interface CalendarReminderScanResult {
  readonly scannedAt: string;
  readonly dueReminderCount: number;
  readonly dispatchedCount: number;
  readonly skippedCount: number;
  readonly failedCount: number;
}

export interface CreateCalendarEventPayload {
  readonly code?: string;
  readonly title: string;
  readonly description?: string | null;
  readonly eventType: string;
  readonly visibility: 'PUBLIC' | 'INTERNAL' | 'PRIVATE';
  readonly startAt: string;
  readonly endAt: string;
  readonly timezone?: string;
  readonly isAllDay?: boolean;
  readonly location?: string | null;
  readonly resourceCode?: string | null;
  readonly recurrenceRule?: {
    readonly frequency: 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
    readonly interval: number;
    readonly count?: number | null;
    readonly until?: string | null;
  } | null;
  readonly allowConflictOverride?: boolean;
  readonly reason?: string | null;
}

export interface UpdateCalendarEventPayload {
  readonly title?: string;
  readonly description?: string | null;
  readonly eventType?: string;
  readonly visibility?: 'PUBLIC' | 'INTERNAL' | 'PRIVATE';
  readonly startAt?: string;
  readonly endAt?: string;
  readonly isAllDay?: boolean;
  readonly location?: string | null;
  readonly resourceCode?: string | null;
  readonly recurrenceRule?: {
    readonly frequency: 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
    readonly interval: number;
    readonly count?: number | null;
    readonly until?: string | null;
  } | null;
  readonly allowConflictOverride?: boolean;
  readonly reason?: string | null;
}

export interface CheckCalendarConflictsPayload {
  readonly startAt: string;
  readonly endAt: string;
  readonly resourceCode?: string | null;
  readonly excludeEventId?: number | null;
  readonly recurrenceRule?: {
    readonly frequency: 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
    readonly interval: number;
  } | null;
}

export interface UpdateCalendarRsvpPayload {
  readonly rsvpStatus: 'ACCEPTED' | 'DECLINED' | 'TENTATIVE';
  readonly responseNote?: string | null;
}

export interface CancelCalendarEventPayload {
  readonly reason: string;
}

export interface SyncCalendarExternalPayload {
  readonly providers: readonly ('GOOGLE' | 'MICROSOFT')[];
}

export interface SyncCalendarExternalResult {
  readonly bindings: Record<
    string,
    { readonly provider: string; readonly syncStatus: string; readonly lastError?: string | null }
  >;
}

export interface TemplateItem {
  readonly id: number;
  readonly code: string;
  readonly name: string;
  readonly channel: number;
  readonly channelName: string;
  readonly category: number;
  readonly categoryName: string;
  readonly locale: string;
  readonly templateType: 'NOTIFICATION' | 'EMAIL' | 'DOCUMENT';
  readonly documentFormat: 'HTML' | 'PDF' | 'MARKDOWN' | 'TXT' | null;
  readonly version: number;
  readonly publishedVersion: number;
  readonly latestDraftVersion: number | null;
  readonly status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  readonly publishedAt: string | null;
  readonly subjectTemplate: string | null;
  readonly bodyTemplate: string;
  readonly htmlTemplate: string | null;
  readonly variables: readonly string[];
  readonly usedByModules: readonly string[];
  readonly usageCount: number;
  readonly isActive: boolean;
  readonly isSystem: boolean;
  readonly organizationUnitId: number | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TemplateVersionItem {
  readonly id: number;
  readonly templateId: number;
  readonly code: string;
  readonly channel: number;
  readonly channelName: string;
  readonly locale: string;
  readonly version: number;
  readonly status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  readonly name: string;
  readonly templateType: 'NOTIFICATION' | 'EMAIL' | 'DOCUMENT';
  readonly documentFormat: 'HTML' | 'PDF' | 'MARKDOWN' | 'TXT' | null;
  readonly subjectTemplate: string | null;
  readonly bodyTemplate: string;
  readonly htmlTemplate: string | null;
  readonly variables: readonly string[];
  readonly changeNote: string | null;
  readonly createdByUserId: number | null;
  readonly publishedAt: string | null;
  readonly publishedByUserId: number | null;
  readonly createdAt: string;
}

export interface TemplateUsageItem {
  readonly id: number;
  readonly templateCode: string;
  readonly channel: number | null;
  readonly channelName: string;
  readonly moduleName: string;
  readonly featureCode: string;
  readonly entityType: string | null;
  readonly entityId: string | null;
  readonly description: string | null;
  readonly isActive: boolean;
  readonly createdByUserId: number | null;
  readonly createdAt: string;
}

export interface TemplatePreviewResult {
  readonly code: string | null;
  readonly channel: number;
  readonly channelName: string;
  readonly locale: string;
  readonly renderedSubject: string | null;
  readonly renderedBody: string;
  readonly renderedHtml: string | null;
  readonly missingVariables: readonly string[];
  readonly extractedVariables?: readonly string[];
  readonly smsSegmentsCount: number;
}

export interface UpsertTemplatePayload {
  readonly code: string;
  readonly name: string;
  readonly channel: string;
  readonly category: string;
  readonly locale: string;
  readonly templateType: 'NOTIFICATION' | 'EMAIL' | 'DOCUMENT';
  readonly documentFormat?: 'HTML' | 'PDF' | 'MARKDOWN' | 'TXT' | null;
  readonly subjectTemplate?: string | null;
  readonly bodyTemplate: string;
  readonly htmlTemplate?: string | null;
  readonly variables?: readonly string[];
  readonly changeNote?: string | null;
  readonly autoPublish?: boolean;
  readonly isActive?: boolean;
}

export interface CreateTemplateVersionPayload {
  readonly name?: string;
  readonly subjectTemplate?: string | null;
  readonly bodyTemplate: string;
  readonly htmlTemplate?: string | null;
  readonly variables?: readonly string[];
  readonly changeNote?: string | null;
  readonly autoPublish?: boolean;
}

export interface PublishTemplateVersionPayload {
  readonly version: number;
  readonly changeNote?: string | null;
}

export interface RollbackTemplateVersionPayload {
  readonly targetVersion: number;
  readonly reason?: string | null;
}

export interface PreviewTemplatePayload {
  readonly templateId?: number;
  readonly templateCode?: string;
  readonly channel?: string;
  readonly locale?: string;
  readonly version?: number;
  readonly subjectTemplate?: string | null;
  readonly bodyTemplate?: string;
  readonly htmlTemplate?: string | null;
  readonly declaredVariables?: readonly string[];
  readonly variables?: Record<string, unknown>;
}

export interface RegisterTemplateUsagePayload {
  readonly moduleName: string;
  readonly featureCode: string;
  readonly entityType?: string | null;
  readonly entityId?: string | null;
  readonly description?: string | null;
}

export interface RecordCommentAttachmentItem {
  readonly fileId: number;
  readonly code: string;
  readonly displayName: string;
  readonly originalName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly sizeFormatted: string;
}

export interface RecordCommentMentionItem {
  readonly userId: number;
  readonly username: string | null;
  readonly fullName: string | null;
}

export interface RecordCommentEditHistoryItem {
  readonly previousContent: string;
  readonly editedByUserId: number | null;
  readonly editedByFullName: string | null;
  readonly editedAt: string;
  readonly editReason: string | null;
}

export interface RecordCommentItem {
  readonly id: number;
  readonly entityType: string;
  readonly entityId: string;
  readonly workflowInstanceId: number | null;
  readonly parentCommentId: number | null;
  readonly content: string;
  readonly isInternal: boolean;
  readonly authorUserId: number | null;
  readonly authorFullName: string | null;
  readonly authorUsername: string | null;
  readonly mentions: readonly RecordCommentMentionItem[];
  readonly attachmentFileIds: readonly number[];
  readonly attachments: readonly RecordCommentAttachmentItem[];
  readonly editHistories: readonly RecordCommentEditHistoryItem[];
  readonly replies: readonly RecordCommentItem[];
  readonly isEdited: boolean;
  readonly isDeleted: boolean;
  readonly deletedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RecordTimelineEntry {
  readonly id: string;
  readonly source: 'COMMENT' | 'WORKFLOW' | 'AUDIT';
  readonly actionType: string;
  readonly title: string;
  readonly summary: string | null;
  readonly isInternal: boolean;
  readonly actorUserId: number | null;
  readonly actorFullName: string | null;
  readonly actorUsername: string | null;
  readonly occurredAt: string;
  readonly metadata: Record<string, unknown> | null;
}

export interface RecordTimelineView {
  readonly entityType: string;
  readonly entityId: string;
  readonly totalItems: number;
  readonly items: readonly RecordTimelineEntry[];
}

export interface CreateCommentPayload {
  readonly entityType: string;
  readonly entityId: string;
  readonly parentCommentId?: number | null;
  readonly content: string;
  readonly isInternal?: boolean;
}

export interface UpdateCommentPayload {
  readonly content: string;
  readonly editReason?: string | null;
}

function toQueryString(params?: Record<string, string | number | boolean | undefined>): string {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  return searchParams.toString();
}

/** Facade API thống nhất cho phân hệ Lịch & Mẫu biểu (`/admin/calendar-templates/*`). */
export const adminCalendarTemplatesApi = {
  // Calendar
  listEvents: async (params?: {
    limit?: number;
    search?: string;
    eventType?: string;
    visibility?: string;
    status?: string;
  }): Promise<CalendarEventItem[]> => {
    const qs = toQueryString({ limit: 100, ...params });
    const res = await fetchApiWithMeta<CalendarEventItem[]>(API_ROUTES.CALENDAR.EVENTS(qs));
    return res.data;
  },

  getEventById: (id: number): Promise<CalendarEventDetail> =>
    fetchApi<CalendarEventDetail>(API_ROUTES.CALENDAR.EVENT_BY_ID(id)),

  createEvent: (payload: CreateCalendarEventPayload): Promise<CalendarEventDetail> =>
    fetchApi<CalendarEventDetail>(API_ROUTES.CALENDAR.EVENTS(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateEvent: (id: number, payload: UpdateCalendarEventPayload): Promise<CalendarEventDetail> =>
    fetchApi<CalendarEventDetail>(API_ROUTES.CALENDAR.EVENT_BY_ID(id), {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  cancelEvent: (id: number, payload: CancelCalendarEventPayload): Promise<CalendarEventDetail> =>
    fetchApi<CalendarEventDetail>(API_ROUTES.CALENDAR.EVENT_CANCEL(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRsvp: (id: number, payload: UpdateCalendarRsvpPayload): Promise<CalendarEventDetail> =>
    fetchApi<CalendarEventDetail>(API_ROUTES.CALENDAR.EVENT_RSVP(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkConflicts: (payload: CheckCalendarConflictsPayload): Promise<CalendarConflictCheckResult> =>
    fetchApi<CalendarConflictCheckResult>(API_ROUTES.CALENDAR.CONFLICTS_CHECK, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  scanReminders: (): Promise<CalendarReminderScanResult> =>
    fetchApi<CalendarReminderScanResult>(API_ROUTES.CALENDAR.REMINDERS_SCAN, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  listProviders: (): Promise<CalendarProviderStatus[]> =>
    fetchApi<CalendarProviderStatus[]>(API_ROUTES.CALENDAR.INTEGRATION_PROVIDERS),

  syncExternal: (id: number, payload: SyncCalendarExternalPayload): Promise<SyncCalendarExternalResult> =>
    fetchApi<SyncCalendarExternalResult>(API_ROUTES.CALENDAR.EVENT_SYNC_EXTERNAL(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Templates
  listTemplates: async (params?: {
    limit?: number;
    search?: string;
    templateType?: string;
    channel?: string;
    locale?: string;
  }): Promise<TemplateItem[]> => {
    const qs = toQueryString({ limit: 100, ...params });
    const res = await fetchApiWithMeta<TemplateItem[]>(API_ROUTES.TEMPLATES.LIST(qs));
    return res.data;
  },

  upsertTemplate: (payload: UpsertTemplatePayload): Promise<TemplateItem> =>
    fetchApi<TemplateItem>(API_ROUTES.TEMPLATES.LIST(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteTemplate: (id: number): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.TEMPLATES.BY_ID(id), {
      method: 'DELETE',
    }),

  previewTemplate: (payload: PreviewTemplatePayload): Promise<TemplatePreviewResult> =>
    fetchApi<TemplatePreviewResult>(API_ROUTES.TEMPLATES.PREVIEW, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listVersions: (id: number): Promise<TemplateVersionItem[]> =>
    fetchApi<TemplateVersionItem[]>(API_ROUTES.TEMPLATES.VERSIONS_BY_ID(id)),

  createVersion: (id: number, payload: CreateTemplateVersionPayload): Promise<TemplateVersionItem> =>
    fetchApi<TemplateVersionItem>(API_ROUTES.TEMPLATES.VERSIONS_BY_ID(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  publishVersion: (id: number, payload: PublishTemplateVersionPayload): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.TEMPLATES.PUBLISH_BY_ID(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  rollbackVersion: (id: number, payload: RollbackTemplateVersionPayload): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.TEMPLATES.ROLLBACK_BY_ID(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listUsages: (id: number): Promise<TemplateUsageItem[]> =>
    fetchApi<TemplateUsageItem[]>(API_ROUTES.TEMPLATES.USAGES_BY_ID(id)),

  registerUsage: (id: number, payload: RegisterTemplateUsagePayload): Promise<TemplateUsageItem> =>
    fetchApi<TemplateUsageItem>(API_ROUTES.TEMPLATES.USAGES_BY_ID(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  unregisterUsage: (usageId: number): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.TEMPLATES.USAGE_BY_USAGE_ID(usageId), {
      method: 'DELETE',
    }),

  // Comments & Timeline
  listComments: (params?: {
    entityType?: string;
    entityId?: string;
    includeInternal?: boolean;
    includeDeleted?: boolean;
  }): Promise<RecordCommentItem[]> => {
    const qs = toQueryString({ includeInternal: true, ...params });
    return fetchApi<RecordCommentItem[]>(API_ROUTES.COMMENTS.LIST(qs));
  },

  createComment: (payload: CreateCommentPayload): Promise<RecordCommentItem> =>
    fetchApi<RecordCommentItem>(API_ROUTES.COMMENTS.CREATE, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateComment: (id: number, payload: UpdateCommentPayload): Promise<RecordCommentItem> =>
    fetchApi<RecordCommentItem>(API_ROUTES.COMMENTS.BY_ID(id), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteComment: (id: number): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.COMMENTS.BY_ID(id), {
      method: 'DELETE',
    }),

  getTimeline: (params: {
    entityType: string;
    entityId: string;
    source?: 'ALL' | 'COMMENT' | 'WORKFLOW' | 'AUDIT';
    includeInternal?: boolean;
  }): Promise<RecordTimelineView> => {
    const qs = toQueryString({ includeInternal: true, sortOrder: 'DESC', limit: 100, ...params });
    return fetchApi<RecordTimelineView>(API_ROUTES.COMMENTS.TIMELINE(qs));
  },
};
