import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminFilesHubPage } from './AdminFilesHubPage';

const getStatsMock = vi.fn();
const listFoldersMock = vi.fn();
const listFilesMock = vi.fn();
const getFileByIdMock = vi.fn();
const listPermissionsMock = vi.fn();
const listUsagesMock = vi.fn();
const verifyIntegrityMock = vi.fn();
const createTemporaryLinkMock = vi.fn();
const restoreFromTrashMock = vi.fn();

vi.mock('../../services/admin-files.api', () => ({
  adminFilesApi: {
    getStats: () => getStatsMock(),
    listFolders: (tree?: boolean) => listFoldersMock(tree),
    createFolder: vi.fn(),
    updateFolder: vi.fn(),
    deleteFolder: vi.fn(),
    listFiles: (params: unknown) => listFilesMock(params),
    getFileById: (id: number) => getFileByIdMock(id),
    uploadBrowserFile: vi.fn(),
    updateFile: vi.fn(),
    moveToTrash: vi.fn(),
    restoreFromTrash: (id: number) => restoreFromTrashMock(id),
    purgeFile: vi.fn(),
    purgeExpiredTrash: vi.fn(),
    cleanupUnusedFiles: vi.fn(),
    publishFile: vi.fn(),
    quarantineFile: vi.fn(),
    verifyIntegrity: (id: number) => verifyIntegrityMock(id),
    listPermissions: (id: number) => listPermissionsMock(id),
    grantPermission: vi.fn(),
    revokePermission: vi.fn(),
    listUsages: (id: number) => listUsagesMock(id),
    attachUsage: vi.fn(),
    removeUsage: vi.fn(),
    createTemporaryLink: (id: number, payload: unknown) => createTemporaryLinkMock(id, payload),
    openFileWithAuth: vi.fn(),
    downloadFileWithAuth: vi.fn(),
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

function renderFilesHub(initialPath = '/admin/files') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/files/*" element={<AdminFilesHubPage />} />
            </Routes>
          </TooltipProvider>
        </DataProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

const SAMPLE_FILE = {
  id: 301,
  code: 'FILE-2026-001',
  folderId: 10,
  folderName: 'Tài liệu nội bộ',
  displayName: 'Quy trình vận hành Core.pdf',
  originalName: 'ops-manual.pdf',
  storageDriver: 'local',
  storageKey: 'files/ops-manual.pdf',
  mimeType: 'application/pdf',
  extension: 'pdf',
  category: 4,
  categoryName: 'DOCUMENT' as const,
  sizeBytes: 204800,
  sizeFormatted: '200 KB',
  checksumSha256: 'abc123def456',
  visibility: 2,
  visibilityName: 'INTERNAL' as const,
  status: 1,
  statusName: 'ACTIVE' as const,
  uploadedByUserId: 1,
  uploadedByUser: { id: 1, username: 'superadmin', email: 'admin@core.local', fullName: 'Super Admin' },
  organizationUnitId: null,
  usageCount: 1,
  canDelete: false,
  trashedAt: null,
  trashedByUserId: null,
  purgeAfterAt: null,
  metadata: null,
  downloadUrl: '/api/v1/files/301/download',
  streamUrl: '/api/v1/files/301/stream',
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
};

const TRASHED_FILE = {
  ...SAMPLE_FILE,
  id: 302,
  code: 'FILE-2026-002',
  displayName: 'Báo cáo cũ.xlsx',
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  category: 5,
  categoryName: 'SPREADSHEET' as const,
  status: 2,
  statusName: 'TRASHED' as const,
  trashedAt: '2026-12-07T08:00:00.000Z',
  purgeAfterAt: '2027-01-06T08:00:00.000Z',
  canDelete: true,
  usageCount: 0,
};

beforeEach(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  getStatsMock.mockResolvedValue({
    totalActiveFiles: 5,
    totalActiveBytes: 1024000,
    totalActiveFormatted: '1000 KB',
    totalTrashedFiles: 1,
    totalTrashedBytes: 204800,
    totalTrashedFormatted: '200 KB',
    totalReferencedFiles: 3,
    totalFolders: 2,
    byCategory: [
      { category: 4, categoryName: 'DOCUMENT', count: 5, bytes: 1024000, bytesFormatted: '1000 KB' },
    ],
    settings: {
      maxUploadSizeMb: 5120,
      allowedExtensions: ['pdf', 'png', 'xlsx'],
      trashRetentionDays: 30,
      maxBatchFiles: 20,
      verifyMagicBytes: true,
      storageQuotaMb: 102400,
      userStorageQuotaMb: 0,
      tempLinkDefaultTtlSec: 3600,
      tempLinkMaxTtlSec: 604800,
      malwareScanEnabled: true,
      stageBeforePublish: false,
      duplicatePolicy: 'ALLOW',
      thumbnailEnabled: true,
      optimizeImageEnabled: true,
      imageMaxWidth: 1920,
      imageMaxHeight: 1080,
      unusedRetentionDays: 0,
    },
  });

  listFoldersMock.mockResolvedValue([
    {
      id: 10,
      code: 'DOC-INTERNAL',
      name: 'Tài liệu nội bộ',
      slug: 'tai-lieu-noi-bo',
      parentId: null,
      folderPath: '/tai-lieu-noi-bo',
      organizationUnitId: null,
      createdByUserId: 1,
      description: 'Tài liệu chung',
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
      children: [],
    },
  ]);

  listFilesMock.mockImplementation((params: { status?: number } | undefined) => {
    if (params && params.status === 2) {
      return Promise.resolve([TRASHED_FILE]);
    }
    return Promise.resolve([SAMPLE_FILE]);
  });

  getFileByIdMock.mockResolvedValue(SAMPLE_FILE);
  listPermissionsMock.mockResolvedValue([]);
  listUsagesMock.mockResolvedValue([]);

  verifyIntegrityMock.mockResolvedValue({
    fileId: 301,
    expectedChecksumSha256: 'abc123def456',
    actualChecksumSha256: 'abc123def456',
    intact: true,
    status: 1,
    statusName: 'ACTIVE',
    duplicateFileIds: [],
    verifiedAt: '2026-12-08T02:00:00.000Z',
  });

  createTemporaryLinkMock.mockResolvedValue({
    fileId: 301,
    token: 'signed-tok-1',
    expiresInSeconds: 3600,
    expiresAt: '2026-12-08T03:00:00.000Z',
    disposition: 'attachment',
    downloadUrl: 'http://localhost:3006/api/v1/files/temporary-download/signed-tok-1',
  });

  restoreFromTrashMock.mockResolvedValue({ ...TRASHED_FILE, status: 1, statusName: 'ACTIVE' });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminFilesHubPage', () => {
  it('renders Library tab with folder tree, opens FileDetailDrawer, and runs SHA-256 + temp link', async () => {
    renderFilesHub('/admin/files');

    expect(await screen.findByText('Quy trình vận hành Core.pdf')).toBeTruthy();
    expect(await screen.findByText('Tài liệu nội bộ')).toBeTruthy();

    fireEvent.click(screen.getByText('Quy trình vận hành Core.pdf'));

    await waitFor(() => {
      expect(getFileByIdMock).toHaveBeenCalledWith(301);
    });

    fireEvent.click(await screen.findByText('admin.files.actions.verifyIntegrity'));
    expect(await screen.findByText('admin.files.detail.integrityOk')).toBeTruthy();

    fireEvent.click(screen.getByText('admin.files.detail.tabs.tempLink'));
    fireEvent.click(await screen.findByText('admin.files.detail.tempLink.generate'));
    expect(
      await screen.findByText(
        'http://localhost:3006/api/v1/files/temporary-download/signed-tok-1',
      ),
    ).toBeTruthy();
  });

  it('renders Trash tab and restores trashed file', async () => {
    renderFilesHub('/admin/files/trash');

    expect(await screen.findByText('Báo cáo cũ.xlsx')).toBeTruthy();
    fireEvent.click(screen.getByTitle('admin.files.actions.restore'));

    await waitFor(() => {
      expect(restoreFromTrashMock).toHaveBeenCalledWith(302);
    });
  });

  it('suggests 30 days in the cleanup dialog when automatic cleanup is off', async () => {
    renderFilesHub('/admin/files/trash');
    await screen.findByText('Báo cáo cũ.xlsx');

    fireEvent.click(screen.getByText('admin.files.actions.cleanupUnused'));

    expect(await screen.findByDisplayValue('30')).toBeTruthy();
  });

  it('renders Policies tab with upload quota, security settings, and allowed extensions', async () => {
    renderFilesHub('/admin/files/policies');

    expect(await screen.findByText('admin.files.policies.limitsCard')).toBeTruthy();
    expect(await screen.findByText('.pdf')).toBeTruthy();
    expect(await screen.findByText('admin.files.duplicatePolicies.ALLOW')).toBeTruthy();
  });
});
