import { inboundWebhooksApi } from '../../webhooks/services/inbound-webhooks.api';
import { webhooksApi } from '../../webhooks/services/webhooks.api';
import type {
  InboundWebhookAttemptItem,
  InboundWebhookAuthType,
  InboundWebhookEventItem,
  InboundWebhookEventStatusName,
  InboundWebhookProviderItem,
  InboundWebhookProviderStatusName,
  InboundWebhookProviderWithSecretItem,
  InboundWebhookSignatureFormat,
  SimulateInboundWebhookResponse,
} from '../../webhooks/types/inbound-webhooks.types';
import type {
  WebhookDeliveryAttemptItem,
  WebhookDeliveryItem,
  WebhookDeliveryStatusName,
  WebhookEndpointItem,
  WebhookEndpointStatusName,
  WebhookEndpointWithSecretItem,
  WebhookEventCatalogItem,
  WebhookTriggerSource,
} from '../../webhooks/types/webhooks.types';

export type {
  InboundWebhookAttemptItem,
  InboundWebhookAuthType,
  InboundWebhookEventItem,
  InboundWebhookEventStatusName,
  InboundWebhookProviderItem,
  InboundWebhookProviderStatusName,
  InboundWebhookProviderWithSecretItem,
  InboundWebhookSignatureFormat,
  SimulateInboundWebhookResponse,
  WebhookDeliveryAttemptItem,
  WebhookDeliveryItem,
  WebhookDeliveryStatusName,
  WebhookEndpointItem,
  WebhookEndpointStatusName,
  WebhookEndpointWithSecretItem,
  WebhookEventCatalogItem,
  WebhookTriggerSource,
};

function buildQueryString(params?: Record<string, string | number | undefined | null>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === '') continue;
    sp.set(key, String(val));
  }
  return sp.toString();
}

/** Facade API thống nhất cho phân hệ Webhooks (`/admin/webhooks/*`). */
export const adminWebhooksApi = {
  // ── Outbound Webhooks ──────────────────────────────────────────────
  listEventCatalog: (): Promise<WebhookEventCatalogItem[]> => webhooksApi.listEvents(),

  listEndpoints: async (params?: {
    status?: WebhookEndpointStatusName;
    search?: string;
    limit?: number;
  }): Promise<WebhookEndpointItem[]> => {
    const res = await webhooksApi.listEndpoints(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  createEndpoint: (payload: Record<string, unknown>): Promise<WebhookEndpointWithSecretItem> =>
    webhooksApi.createEndpoint(payload),

  updateEndpoint: (
    id: number,
    payload: Record<string, unknown>,
  ): Promise<WebhookEndpointItem> => webhooksApi.updateEndpoint(id, payload),

  deleteEndpoint: (id: number): Promise<{ deleted: true; id: number }> =>
    webhooksApi.deleteEndpoint(id),

  rotateEndpointSecret: (id: number): Promise<WebhookEndpointWithSecretItem> =>
    webhooksApi.rotateSecret(id),

  reactivateEndpoint: (id: number, reason?: string | null): Promise<WebhookEndpointItem> =>
    webhooksApi.reactivateEndpoint(id, reason),

  sendTestEvent: (
    id: number,
    payload: { eventName?: string; payload?: Record<string, unknown> },
  ): Promise<WebhookDeliveryItem> => webhooksApi.sendTestEvent(id, payload),

  listDeliveries: async (params?: {
    endpointId?: number;
    eventName?: string;
    status?: WebhookDeliveryStatusName;
    triggerSource?: WebhookTriggerSource;
    search?: string;
    limit?: number;
  }): Promise<WebhookDeliveryItem[]> => {
    const res = await webhooksApi.listDeliveries(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  getDeliveryById: (id: number): Promise<WebhookDeliveryItem> => webhooksApi.getDeliveryById(id),

  replayDelivery: (id: number, reason?: string | null): Promise<WebhookDeliveryItem> =>
    webhooksApi.replayDelivery(id, reason),

  // ── Inbound Webhooks ───────────────────────────────────────────────
  listInboundProviders: async (params?: {
    status?: InboundWebhookProviderStatusName;
    search?: string;
    limit?: number;
  }): Promise<InboundWebhookProviderItem[]> => {
    const res = await inboundWebhooksApi.listProviders(
      buildQueryString({ limit: 100, ...params }),
    );
    return res.data;
  },

  createInboundProvider: (
    payload: Record<string, unknown>,
  ): Promise<InboundWebhookProviderWithSecretItem> => inboundWebhooksApi.createProvider(payload),

  updateInboundProvider: (
    id: number,
    payload: Record<string, unknown>,
  ): Promise<InboundWebhookProviderItem> => inboundWebhooksApi.updateProvider(id, payload),

  deleteInboundProvider: (id: number): Promise<{ deleted: true; id: number }> =>
    inboundWebhooksApi.deleteProvider(id),

  rotateInboundSecret: (
    id: number,
    payload: { signingSecret?: string; reason?: string } = {},
  ): Promise<InboundWebhookProviderWithSecretItem> =>
    inboundWebhooksApi.rotateSecret(id, payload),

  simulateInboundWebhook: (
    id: number,
    payload: { externalEventId?: string; eventType?: string; payload?: Record<string, unknown> } = {},
  ): Promise<SimulateInboundWebhookResponse> => inboundWebhooksApi.simulateWebhook(id, payload),

  listInboundEvents: async (params?: {
    providerCode?: string;
    eventType?: string;
    status?: InboundWebhookEventStatusName;
    search?: string;
    limit?: number;
  }): Promise<InboundWebhookEventItem[]> => {
    const res = await inboundWebhooksApi.listEvents(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  getInboundEventById: (id: number): Promise<InboundWebhookEventItem> =>
    inboundWebhooksApi.getEventById(id),

  reprocessInboundEvent: (id: number, reason?: string | null): Promise<InboundWebhookEventItem> =>
    inboundWebhooksApi.reprocessEvent(id, reason),
};
