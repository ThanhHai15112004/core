import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminWorkflowsHubPage } from './AdminWorkflowsHubPage';

const listInstancesMock = vi.fn();
const getInstanceByIdMock = vi.fn();
const listDefinitionsMock = vi.fn();
const listDelegationsMock = vi.fn();
const listOrgsMock = vi.fn();

vi.mock('../../services/admin-workflows.api', () => ({
  adminWorkflowsApi: {
    listInstances: () => listInstancesMock(),
    getInstanceById: (id: number) => getInstanceByIdMock(id),
    listDefinitions: () => listDefinitionsMock(),
    listDelegations: () => listDelegationsMock(),
    listOrganizationUnits: () => listOrgsMock(),
    startInstance: vi.fn(),
    executeTransition: vi.fn(),
    cancelInstance: vi.fn(),
    scanSlaOverdue: vi.fn(),
    decideApproval: vi.fn(),
    delegateApproval: vi.fn(),
    createDefinition: vi.fn(),
    updateDefinition: vi.fn(),
    createNewVersion: vi.fn(),
    createDelegation: vi.fn(),
    revokeDelegation: vi.fn(),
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
    formatDate: (v: string) => v.slice(0, 10),
    formatTime: () => '17:15',
    formatRelative: () => '1m',
  }),
}));

function renderWorkflowsHub(initialPath = '/admin/workflows') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/workflows/*" element={<AdminWorkflowsHubPage />} />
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
  listInstancesMock.mockResolvedValue([
    {
      id: 101,
      workflowDefinitionId: 1,
      workflowCode: 'leave_approval',
      workflowVersion: 1,
      workflowName: 'Phê duyệt nghỉ phép',
      entityType: 'leave_request',
      entityId: 'LR-99',
      title: 'Đơn xin nghỉ phép năm - Lan',
      currentStateCode: 'PENDING_MANAGER',
      currentStateName: 'Chờ quản lý duyệt',
      currentStateBadgeTone: 'warn',
      status: 1,
      statusName: 'RUNNING',
      initiatorUserId: 1,
      initiatorFullName: 'Nguyen Thai Son',
      organizationUnitId: 1,
      currentStepOrder: 1,
      dueAt: '2026-12-08T10:00:00Z',
      warningSentAt: null,
      overdueNotifiedAt: null,
      isOverdue: false,
      contextData: {},
      cancelReason: null,
      completedAt: null,
      createdAt: '2026-12-07T08:00:00Z',
      updatedAt: '2026-12-07T08:30:00Z',
    },
  ]);
  getInstanceByIdMock.mockResolvedValue({
    id: 101,
    workflowDefinitionId: 1,
    workflowCode: 'leave_approval',
    workflowVersion: 1,
    workflowName: 'Phê duyệt nghỉ phép',
    entityType: 'leave_request',
    entityId: 'LR-99',
    title: 'Đơn xin nghỉ phép năm - Lan',
    currentStateCode: 'PENDING_MANAGER',
    currentStateName: 'Chờ quản lý duyệt',
    currentStateBadgeTone: 'warn',
    status: 1,
    statusName: 'RUNNING',
    initiatorUserId: 1,
    initiatorFullName: 'Nguyen Thai Son',
    organizationUnitId: 1,
    currentStepOrder: 1,
    dueAt: '2026-12-08T10:00:00Z',
    warningSentAt: null,
    overdueNotifiedAt: null,
    isOverdue: false,
    contextData: {},
    cancelReason: null,
    completedAt: null,
    createdAt: '2026-12-07T08:00:00Z',
    updatedAt: '2026-12-07T08:30:00Z',
    availableTransitions: [
      {
        code: 'APPROVE_FINAL',
        name: 'Phê duyệt',
        fromStateCode: 'PENDING_MANAGER',
        toStateCode: 'APPROVED',
        allowed: true,
        blockedReasons: [],
        requireReason: false,
      },
    ],
    approvalSteps: [
      {
        id: 1,
        workflowInstanceId: 101,
        stateCode: 'PENDING_MANAGER',
        stepOrder: 1,
        approvalMode: 'SINGLE',
        approverUserId: 2,
        approverFullName: 'Truong phong',
        approverUsername: 'manager',
        delegatedFromUserId: null,
        approverRoleCode: 'MANAGER',
        decision: 'PENDING',
        comment: null,
        decidedAt: null,
        decidedByUserId: null,
      },
    ],
    histories: [],
  });
  listDefinitionsMock.mockResolvedValue([
    {
      id: 1,
      code: 'leave_approval',
      version: 1,
      name: 'Phê duyệt nghỉ phép',
      description: 'Quy trình duyệt đơn nghỉ phép 2 cấp',
      targetEntityType: 'leave_request',
      defaultSlaHours: 48,
      warningBeforeMinutes: 120,
      isSystem: true,
      status: 1,
      statusName: 'ACTIVE',
      states: [
        {
          code: 'DRAFT',
          name: 'Nháp',
          stateType: 'INITIAL',
          badgeTone: 'info',
          slaHours: null,
        },
        {
          code: 'PENDING_MANAGER',
          name: 'Chờ quản lý duyệt',
          stateType: 'INTERMEDIATE',
          badgeTone: 'warn',
          slaHours: 24,
        },
      ],
      transitions: [
        {
          code: 'SUBMIT',
          name: 'Trình duyệt',
          fromStateCode: 'DRAFT',
          toStateCode: 'PENDING_MANAGER',
          conditions: { allowedRoleCodes: ['USER'] },
          actions: [{ type: 'RECORD_HISTORY' }],
        },
      ],
      createdAt: '2026-12-07T08:00:00Z',
      updatedAt: '2026-12-07T08:00:00Z',
    },
  ]);
  listDelegationsMock.mockResolvedValue([
    {
      id: 7,
      fromUserId: 2,
      toUserId: 5,
      effectiveFrom: '2026-12-07T00:00:00Z',
      effectiveUntil: '2026-12-14T23:59:59Z',
      workflowCodes: ['leave_approval'],
      entityTypes: [],
      organizationUnitId: null,
      reason: 'Đi công tác',
      isActive: true,
      createdAt: '2026-12-07T08:00:00Z',
    },
  ]);
  listOrgsMock.mockResolvedValue([{ id: 1, name: 'Headquarters' }]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminWorkflowsHubPage', () => {
  it('renders instances table, switches to Kanban view, and opens Instance Detail Drawer', async () => {
    renderWorkflowsHub('/admin/workflows');

    expect(await screen.findByText('Đơn xin nghỉ phép năm - Lan')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'admin.workflows.actions.viewKanban' }));
    expect(await screen.findByText('Chờ quản lý duyệt')).toBeTruthy();

    fireEvent.click(screen.getByText('Đơn xin nghỉ phép năm - Lan'));
    expect(await screen.findByText('admin.workflows.drawer.transitionsTitle')).toBeTruthy();
    expect(screen.getByText('APPROVED')).toBeTruthy();
  });

  it('renders workflow definitions Master-Detail with states and transitions', async () => {
    renderWorkflowsHub('/admin/workflows/definitions');

    expect((await screen.findAllByText('Phê duyệt nghỉ phép')).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Trình duyệt')).toBeTruthy();
    expect(screen.getByText('DRAFT → PENDING_MANAGER')).toBeTruthy();
  });

  it('renders approval delegations table and opens Create Delegation dialog', async () => {
    renderWorkflowsHub('/admin/workflows/delegations');

    expect(await screen.findByText('Đi công tác')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.workflows.actions.createDelegation' }),
    );
    expect(await screen.findByText('admin.workflows.delegations.createTitle')).toBeTruthy();
  });
});
