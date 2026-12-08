import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminWebhooksHubPage } from './AdminWebhooksHubPage';

const listEventCatalogMock = vi.fn();
const listEndpointsMock = vi.fn();
const reactivateEndpointMock = vi.fn();
const listDeliveriesMock = vi.fn();
const replayDeliveryMock = vi.fn();
const listInboundProvidersMock = vi.fn();
const listInboundEventsMock = vi.fn();
const reprocessInboundEventMock = vi.fn();

vi.mock('../../services/admin-webhooks.api', () => ({
  adminWebhooksApi: {
    listEventCatalog: () => listEventCatalogMock(),
    listEndpoints: () => listEndpointsMock(),
    createEndpoint: vi.fn(),
    updateEndpoint: vi.fn(),
    deleteEndpoint: vi.fn(),
    rotateEndpointSecret: vi.fn(),
    reactivateEndpoint: (id: number) => reactivateEndpointMock(id),
    sendTestEvent: vi.fn(),
    listDeliveries: () => listDeliveriesMock(),
    getDeliveryById: vi.fn(),
    replayDelivery: (id: number) => replayDeliveryMock(id),
    listInboundProviders: () => listInboundProvidersMock(),
    createInboundProvider: vi.fn(),
    updateInboundProvider: vi.fn(),
    deleteInboundProvider: vi.fn(),
    rotateInboundSecret: vi.fn(),
    simulateInboundWebhook: vi.fn(),
    listInboundEvents: () => listInboundEventsMock(),
    getInboundEventById: vi.fn(),
    reprocessInboundEvent: (id: number) => reprocessInboundEventMock(id),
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

function renderWebhooksHub(initialPath = '/admin/webhooks') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/webhooks/*" element={<AdminWebhooksHubPage />} />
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

  listEventCatalogMock.mockResolvedValue([
    {
      eventName: 'user.created',
      module: 'users',
      moduleDisplayName: 'Users',
      description: 'User created event',
    },
  ]);

  listEndpointsMock.mockResolvedValue([
    {
      id: 1,
      name: 'ERP Sync Endpoint',
      description: 'Sync orders to ERP',
      url: 'https://hooks.erp.local/events',
      events: ['user.created'],
      status: 2,
      statusName: 'PAUSED',
      signingSecretPrefix: 'whsec_1234',
      customHeaders: {},
      timeoutMs: 10000,
      maxRetries: 5,
      failureThreshold: 10,
      consecutiveFailures: 0,
      disabledReason: null,
      disabledAt: null,
      lastTriggeredAt: '2026-12-08T02:00:00.000Z',
      lastSuccessAt: '2026-12-08T02:00:00.000Z',
      lastFailureAt: null,
      createdAt: '2026-12-08T01:00:00.000Z',
      updatedAt: '2026-12-08T02:00:00.000Z',
    },
  ]);

  reactivateEndpointMock.mockResolvedValue({
    id: 1,
    status: 1,
    statusName: 'ACTIVE',
  });

  listDeliveriesMock.mockResolvedValue([
    {
      id: 101,
      deliveryUid: 'dlv-uid-101',
      endpointId: 1,
      endpointName: 'ERP Sync Endpoint',
      endpointUrl: 'https://hooks.erp.local/events',
      eventName: 'user.created',
      eventId: 'evt-1',
      payload: { id: 9 },
      status: 4,
      statusName: 'FAILED',
      triggerSource: 'EVENT',
      replayedFromDeliveryId: null,
      attemptCount: 3,
      maxAttempts: 5,
      lastHttpStatus: 500,
      lastErrorCode: 'HTTP_500',
      lastErrorMessage: 'Internal Error',
      nextRetryAt: null,
      deliveredAt: null,
      correlationId: 'corr-1',
      requestedBy: null,
      createdAt: '2026-12-08T02:10:00.000Z',
      updatedAt: '2026-12-08T02:11:00.000Z',
    },
  ]);

  replayDeliveryMock.mockResolvedValue({ id: 102, deliveryUid: 'dlv-uid-102' });

  listInboundProvidersMock.mockResolvedValue([
    {
      id: 11,
      providerCode: 'partner-crm',
      name: 'Partner CRM Hook',
      description: 'Inbound partner updates',
      status: 1,
      statusName: 'ACTIVE',
      authType: 'HMAC_SHA256',
      signingSecretPrefix: 'insec_abc',
      signatureHeader: 'x-webhook-signature',
      signaturePrefix: null,
      signatureFormat: 'TIMESTAMP_DOT_BODY',
      timestampHeader: 'x-webhook-timestamp',
      requireTimestamp: true,
      toleranceSec: 300,
      eventIdHeader: 'x-webhook-id',
      eventIdPayloadPath: 'id',
      eventTypeHeader: 'x-webhook-event',
      eventTypePayloadPath: 'type',
      sensitiveFields: ['secret'],
      maxRetries: 5,
      receivePath: '/api/v1/inbound-webhooks/receive/partner-crm',
      lastReceivedAt: '2026-12-08T03:00:00.000Z',
      lastProcessedAt: '2026-12-08T03:00:01.000Z',
      lastRejectedAt: null,
      createdAt: '2026-12-08T01:00:00.000Z',
      updatedAt: '2026-12-08T03:00:00.000Z',
    },
  ]);

  listInboundEventsMock.mockResolvedValue([
    {
      id: 201,
      eventUid: 'inevt-201',
      providerId: 11,
      providerCode: 'partner-crm',
      providerName: 'Partner CRM Hook',
      externalEventId: 'ext-900',
      eventType: 'crm.lead.updated',
      eventTimestamp: '2026-12-08T03:00:00.000Z',
      payloadHash: 'hash-1',
      headers: {},
      payload: {},
      payloadSizeBytes: 120,
      payloadTruncated: false,
      sourceIpMasked: '10.0.0.*',
      status: 4,
      statusName: 'FAILED',
      rejectionReason: null,
      attemptCount: 1,
      maxAttempts: 5,
      duplicateCount: 0,
      lastDuplicateAt: null,
      lastHandlerName: 'crmHandler',
      lastErrorCode: 'ERR',
      lastErrorMessage: 'Temporary failure',
      receivedAt: '2026-12-08T03:00:00.000Z',
      processedAt: null,
      correlationId: null,
      createdAt: '2026-12-08T03:00:00.000Z',
      updatedAt: '2026-12-08T03:01:00.000Z',
    },
  ]);

  reprocessInboundEventMock.mockResolvedValue({ id: 201, statusName: 'QUEUED' });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminWebhooksHubPage', () => {
  it('renders outbound endpoints tab and reactivates paused endpoint', async () => {
    renderWebhooksHub('/admin/webhooks');

    expect(await screen.findByText('ERP Sync Endpoint')).toBeTruthy();
    expect(screen.getByText('https://hooks.erp.local/events')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.webhooks.endpoints.actions.reactivate' }),
    );
    await waitFor(() => expect(reactivateEndpointMock).toHaveBeenCalledWith(1));
  });

  it('renders outbound deliveries tab and triggers replay', async () => {
    renderWebhooksHub('/admin/webhooks/deliveries');

    expect(await screen.findByText('dlv-uid-101')).toBeTruthy();
    expect(screen.getByText('user.created')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.webhooks.deliveries.replayAction' }),
    );
    await waitFor(() => expect(replayDeliveryMock).toHaveBeenCalledWith(101));
  });

  it('renders inbound providers tab with receive path', async () => {
    renderWebhooksHub('/admin/webhooks/inbound-providers');

    expect(await screen.findByText('Partner CRM Hook')).toBeTruthy();
    expect(screen.getByText('/api/v1/inbound-webhooks/receive/partner-crm')).toBeTruthy();
  });

  it('renders inbound events tab and reprocesses failed event', async () => {
    renderWebhooksHub('/admin/webhooks/inbound-events');

    expect(await screen.findByText('inevt-201')).toBeTruthy();
    expect(screen.getByText('crm.lead.updated')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.webhooks.inboundEvents.reprocessAction' }),
    );
    await waitFor(() => expect(reprocessInboundEventMock).toHaveBeenCalledWith(201));
  });
});
