import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminCalendarTemplatesHubPage } from './AdminCalendarTemplatesHubPage';

const { syncExternalMock, toastMock } = vi.hoisted(() => ({
  syncExternalMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast: toastMock,
}));

const listEventsMock = vi.fn();
const getEventByIdMock = vi.fn();
const listProvidersMock = vi.fn();
const listTemplatesMock = vi.fn();
const listVersionsMock = vi.fn();
const listUsagesMock = vi.fn();
const previewTemplateMock = vi.fn();
const listCommentsMock = vi.fn();
const getTimelineMock = vi.fn();
const createCommentMock = vi.fn();

vi.mock('../../services/admin-calendar-templates.api', () => ({
  adminCalendarTemplatesApi: {
    listEvents: () => listEventsMock(),
    getEventById: (id: number) => getEventByIdMock(id),
    listProviders: () => listProvidersMock(),
    createEvent: vi.fn(),
    updateEvent: vi.fn(),
    cancelEvent: vi.fn(),
    updateRsvp: vi.fn(),
    checkConflicts: vi.fn(),
    scanReminders: vi.fn(),
    syncExternal: syncExternalMock,
    listTemplates: () => listTemplatesMock(),
    upsertTemplate: vi.fn(),
    deleteTemplate: vi.fn(),
    previewTemplate: (payload: unknown) => previewTemplateMock(payload),
    listVersions: (id: number) => listVersionsMock(id),
    createVersion: vi.fn(),
    publishVersion: vi.fn(),
    rollbackVersion: vi.fn(),
    listUsages: (id: number) => listUsagesMock(id),
    registerUsage: vi.fn(),
    unregisterUsage: vi.fn(),
    listComments: () => listCommentsMock(),
    createComment: (payload: unknown) => createCommentMock(payload),
    updateComment: vi.fn(),
    deleteComment: vi.fn(),
    getTimeline: (params: unknown) => getTimelineMock(params),
  },
}));

vi.mock('../../context/admin-auth-context', () => ({
  useAdminAuth: () => ({
    user: { id: 1, fullName: 'Super Admin', username: 'superadmin' },
    isSuperAdmin: true,
    hasPermission: () => true,
  }),
}));

vi.mock('@core/i18n/index', () => ({
  useLocale: () => ({
    locale: 'vi',
    setLocale: vi.fn(),
    toggleLocale: vi.fn(),
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
  }),
}));

function renderHub(initialPath = '/admin/calendar-templates') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route
                path="/admin/calendar-templates/*"
                element={<AdminCalendarTemplatesHubPage />}
              />
            </Routes>
          </TooltipProvider>
        </DataProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  listEventsMock.mockResolvedValue([
    {
      id: 11,
      code: 'EVT-Q2-SYNC',
      title: 'Họp đồng bộ vận hành Q2',
      description: 'Rà soát SLA và nhân sự',
      eventType: 'MEETING',
      status: 1,
      statusName: 'SCHEDULED',
      visibility: 'PUBLIC',
      startAt: '2026-12-10T02:00:00.000Z',
      endAt: '2026-12-10T03:00:00.000Z',
      location: 'Phòng A2',
      resourceCode: 'ROOM-A2',
      ownerUserId: 1,
      ownerFullName: 'Super Admin',
      isRecurring: false,
      recurrenceRule: null,
      externalBindings: {},
      participantCount: 3,
    },
  ]);

  getEventByIdMock.mockResolvedValue({
    id: 11,
    code: 'EVT-Q2-SYNC',
    title: 'Họp đồng bộ vận hành Q2',
    description: 'Rà soát SLA và nhân sự',
    eventType: 'MEETING',
    status: 1,
    statusName: 'SCHEDULED',
    visibility: 'PUBLIC',
    startAt: '2026-12-10T02:00:00.000Z',
    endAt: '2026-12-10T03:00:00.000Z',
    location: 'Phòng A2',
    resourceCode: 'ROOM-A2',
    ownerUserId: 1,
    ownerFullName: 'Super Admin',
    isRecurring: false,
    recurrenceRule: null,
    externalBindings: {},
    participantCount: 1,
    participants: [
      {
        id: 501,
        participantType: 'USER',
        userId: 1,
        userFullName: 'Super Admin',
        organizationUnitId: null,
        organizationUnitName: null,
        role: 'ORGANIZER',
        canEdit: true,
        rsvpStatus: 'ACCEPTED',
      },
    ],
    upcomingOccurrences: [],
    histories: [
      {
        id: 701,
        actionType: 'CREATED',
        changeSource: 'WEB_UI',
        actorUserId: 1,
        actorFullName: 'Super Admin',
        changedFields: ['title'],
        reason: null,
        createdAt: '2026-12-08T01:00:00.000Z',
      },
    ],
    viewerAccess: {
      accessRole: 'OWNER',
      canView: true,
      canEdit: true,
      canDelete: true,
      canRsvp: true,
    },
  });

  listProvidersMock.mockResolvedValue([
    {
      provider: 'GOOGLE',
      displayName: 'Google Calendar',
      enabled: false,
      defaultCalendarId: 'primary',
    },
  ]);

  listTemplatesMock.mockResolvedValue([
    {
      id: 21,
      code: 'invoice.notice',
      name: 'Thông báo phát hành hóa đơn',
      channel: 2,
      channelName: 'EMAIL',
      category: 2,
      categoryName: 'WORK',
      locale: 'vi',
      templateType: 'EMAIL',
      documentFormat: null,
      version: 2,
      publishedVersion: 2,
      latestDraftVersion: null,
      status: 'PUBLISHED',
      publishedAt: '2026-12-07T10:00:00.000Z',
      subjectTemplate: 'Hóa đơn {{code}}',
      bodyTemplate: 'Xin chào {{name}}, hóa đơn {{code}} đã phát hành.',
      htmlTemplate: null,
      variables: ['name', 'code'],
      usedByModules: ['billing'],
      usageCount: 1,
      isActive: true,
      isSystem: false,
      organizationUnitId: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z',
    },
  ]);

  listVersionsMock.mockResolvedValue([
    {
      id: 301,
      templateId: 21,
      code: 'invoice.notice',
      channel: 2,
      channelName: 'EMAIL',
      locale: 'vi',
      version: 2,
      status: 'PUBLISHED',
      name: 'Thông báo phát hành hóa đơn',
      templateType: 'EMAIL',
      documentFormat: null,
      subjectTemplate: 'Hóa đơn {{code}}',
      bodyTemplate: 'Xin chào {{name}}',
      htmlTemplate: null,
      variables: ['name'],
      changeNote: 'Phát hành bản chuẩn',
      createdByUserId: 1,
      publishedAt: '2026-12-07T10:00:00.000Z',
      publishedByUserId: 1,
      createdAt: '2026-12-07T10:00:00.000Z',
    },
  ]);

  listUsagesMock.mockResolvedValue([
    {
      id: 401,
      templateCode: 'invoice.notice',
      channel: 2,
      channelName: 'EMAIL',
      moduleName: 'billing',
      featureCode: 'invoice_issued',
      entityType: 'invoice',
      entityId: null,
      description: 'Gửi khi xuất hóa đơn',
      isActive: true,
      createdByUserId: 1,
      createdAt: '2026-12-07T10:00:00.000Z',
    },
  ]);

  previewTemplateMock.mockResolvedValue({
    code: 'invoice.notice',
    channel: 2,
    channelName: 'EMAIL',
    locale: 'vi',
    renderedSubject: 'Hóa đơn INV-01',
    renderedBody: 'Xin chào Lan, hóa đơn INV-01 đã phát hành.',
    renderedHtml: null,
    missingVariables: [],
    smsSegmentsCount: 1,
  });

  listCommentsMock.mockResolvedValue([
    {
      id: 801,
      entityType: 'workflow_instance',
      entityId: '101',
      workflowInstanceId: 101,
      parentCommentId: null,
      content: 'Đã xác minh chứng từ hợp lệ.',
      isInternal: true,
      authorUserId: 1,
      authorFullName: 'Super Admin',
      authorUsername: 'superadmin',
      mentions: [],
      attachmentFileIds: [],
      attachments: [],
      editHistories: [],
      replies: [],
      isEdited: false,
      isDeleted: false,
      deletedAt: null,
      createdAt: '2026-12-08T01:30:00.000Z',
      updatedAt: '2026-12-08T01:30:00.000Z',
    },
  ]);

  getTimelineMock.mockResolvedValue({
    entityType: 'workflow_instance',
    entityId: '101',
    totalItems: 2,
    items: [
      {
        id: 'c-801',
        source: 'COMMENT',
        actionType: 'COMMENT_ADDED',
        title: 'Ghi chú nội bộ bởi Super Admin',
        summary: 'Đã xác minh chứng từ hợp lệ.',
        isInternal: true,
        actorUserId: 1,
        actorFullName: 'Super Admin',
        actorUsername: 'superadmin',
        occurredAt: '2026-12-08T01:30:00.000Z',
        metadata: null,
      },
      {
        id: 'w-10',
        source: 'WORKFLOW',
        actionType: 'TRANSITION',
        title: 'Chuyển bước sang Chờ giám đốc duyệt',
        summary: null,
        isInternal: false,
        actorUserId: 1,
        actorFullName: 'Super Admin',
        actorUsername: 'superadmin',
        occurredAt: '2026-12-08T01:00:00.000Z',
        metadata: null,
      },
    ],
  });

  createCommentMock.mockResolvedValue({
    id: 802,
    entityType: 'workflow_instance',
    entityId: '101',
    workflowInstanceId: 101,
    parentCommentId: null,
    content: 'Bình luận kiểm thử mới',
    isInternal: false,
    authorUserId: 1,
    authorFullName: 'Super Admin',
    authorUsername: 'superadmin',
    mentions: [],
    attachmentFileIds: [],
    attachments: [],
    editHistories: [],
    replies: [],
    isEdited: false,
    isDeleted: false,
    deletedAt: null,
    createdAt: '2026-12-08T02:00:00.000Z',
    updatedAt: '2026-12-08T02:00:00.000Z',
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminCalendarTemplatesHubPage', () => {
  it('renders Calendar events tab, provider status, and opens event detail drawer', async () => {
    renderHub('/admin/calendar-templates');

    expect(await screen.findByText('Họp đồng bộ vận hành Q2')).toBeTruthy();
    expect(screen.getByText(/Google Calendar/)).toBeTruthy();

    fireEvent.click(screen.getByText('Họp đồng bộ vận hành Q2'));

    await waitFor(() => {
      expect(getEventByIdMock).toHaveBeenCalledWith(11);
    });
    expect(await screen.findByText(/CREATED/)).toBeTruthy();
  });

  it('báo lỗi, không báo đã đồng bộ, khi API trả syncStatus FAILED', async () => {
    syncExternalMock.mockResolvedValue({
      bindings: {
        GOOGLE: { provider: 'GOOGLE', syncStatus: 'FAILED', lastError: 'missing access token' },
      },
    });
    listProvidersMock.mockResolvedValue([
      { provider: 'GOOGLE', displayName: 'Google Calendar', enabled: true, defaultCalendarId: 'primary' },
    ]);
    renderHub('/admin/calendar-templates');
    fireEvent.click(await screen.findByText('Họp đồng bộ vận hành Q2'));
    fireEvent.click((await screen.findAllByText(/actions\.syncProvider.*Google/i))[0]!);

    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(
        'admin.calendarTemplates.calendar.toast.syncFailed:{"provider":"GOOGLE"}',
        { description: 'missing access token' },
      ),
    );
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it('renders Templates Master-Detail tab, switches versions tab, and previews template', async () => {
    renderHub('/admin/calendar-templates/templates');

    const matches = await screen.findAllByText('Thông báo phát hành hóa đơn');
    expect(matches.length).toBeGreaterThanOrEqual(2);

    const versionsTab = await screen.findByText(
      'admin.calendarTemplates.templates.detailTabs.versions:{"count":"1"}',
    );
    fireEvent.click(versionsTab);
    expect(await screen.findByText('Phát hành bản chuẩn')).toBeTruthy();

    fireEvent.click(screen.getByText('admin.calendarTemplates.templates.preview'));
    fireEvent.click(screen.getByText('admin.calendarTemplates.templates.previewDialog.runPreview'));

    await waitFor(() => {
      expect(previewTemplateMock).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText('Xin chào Lan, hóa đơn INV-01 đã phát hành.'),
    ).toBeTruthy();
  });

  it('renders Comments & Unified Timeline tab and creates a comment', async () => {
    renderHub('/admin/calendar-templates/comments');

    const commentTexts = await screen.findAllByText('Đã xác minh chứng từ hợp lệ.');
    expect(commentTexts.length).toBeGreaterThanOrEqual(1);

    await waitFor(() => {
      expect(getTimelineMock).toHaveBeenCalled();
    });
    expect(await screen.findByText('Chuyển bước sang Chờ giám đốc duyệt')).toBeTruthy();

    fireEvent.click(screen.getByText('admin.calendarTemplates.comments.create'));
    const textarea = screen.getByPlaceholderText(
      'admin.calendarTemplates.comments.fields.contentPlaceholder',
    );
    fireEvent.change(textarea, { target: { value: 'Bình luận kiểm thử mới' } });
    fireEvent.click(screen.getByText('admin.calendarTemplates.comments.createDialog.submit'));

    await waitFor(() => {
      expect(createCommentMock).toHaveBeenCalledTimes(1);
    });
  });
});
