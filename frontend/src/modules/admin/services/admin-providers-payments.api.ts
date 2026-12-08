import { fetchApi, fetchApiWithMeta } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import { organizationsApi } from '../../organizations/services/organizations.api';
import type { OrganizationUnitItem } from '../../organizations/types/organizations.types';
import { paymentsApi } from '../../payments/services/payments.api';
import {
  formatMinorMoney,
  type CreatePaymentResult,
  type PaymentCallbackItem,
  type PaymentDriverCode,
  type PaymentDriverMetadata,
  type PaymentEnvironment,
  type PaymentProviderItem,
  type PaymentReconciliationItem,
  type PaymentReconciliationLineItem,
  type PaymentReconciliationResolveAction,
  type PaymentReconciliationSource,
  type PaymentRefundItem,
  type PaymentTransactionItem,
  type ReceivePaymentCallbackResult,
  type RefundPaymentResult,
} from '../../payments/types/payments.types';
import { providerRegistryApi } from '../../provider-registry/services/provider-registry.api';
import type {
  ProviderCatalogView,
  ProviderConfigHistoryItem,
  ProviderDashboardRow,
  ProviderDashboardTypeSummary,
  ProviderDashboardView,
  ProviderDriverCatalogItem,
  ProviderHealthCheckItem,
  ProviderHealthStatusName,
  ProviderRegistryEntryItem,
  ProviderResolutionSource,
  ProviderResolvePreviewResult,
  ProviderRoleName,
  ProviderStatusName,
  ProviderTelemetrySummary,
  ProviderTypeName,
  ProviderUnitAssignmentItem,
} from '../../provider-registry/types/provider-registry.types';

export { formatMinorMoney };

export type {
  CreatePaymentResult,
  OrganizationUnitItem,
  PaymentCallbackItem,
  PaymentDriverCode,
  PaymentDriverMetadata,
  PaymentEnvironment,
  PaymentProviderItem,
  PaymentReconciliationItem,
  PaymentReconciliationLineItem,
  PaymentReconciliationResolveAction,
  PaymentReconciliationSource,
  PaymentRefundItem,
  PaymentTransactionItem,
  ProviderCatalogView,
  ProviderConfigHistoryItem,
  ProviderDashboardRow,
  ProviderDashboardTypeSummary,
  ProviderDashboardView,
  ProviderDriverCatalogItem,
  ProviderHealthCheckItem,
  ProviderHealthStatusName,
  ProviderRegistryEntryItem,
  ProviderResolutionSource,
  ProviderResolvePreviewResult,
  ProviderRoleName,
  ProviderStatusName,
  ProviderTelemetrySummary,
  ProviderTypeName,
  ProviderUnitAssignmentItem,
  ReceivePaymentCallbackResult,
  RefundPaymentResult,
};

function buildQueryString(params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === '') continue;
    sp.set(key, String(val));
  }
  return sp.toString();
}

/** Facade API thống nhất cho phân hệ Nhà cung cấp & Thanh toán (`/admin/providers-payments/*`). */
export const adminProvidersPaymentsApi = {
  // ── Provider Registry ──────────────────────────────────────────────
  getCatalog: (): Promise<ProviderCatalogView> => providerRegistryApi.getCatalog(),

  getDashboard: (params?: { providerType?: ProviderTypeName; windowMinutes?: number }) =>
    providerRegistryApi.getDashboard(buildQueryString(params)),

  listProviders: async (params?: {
    providerType?: ProviderTypeName;
    status?: string;
    healthStatus?: string;
    isPrimary?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<ProviderRegistryEntryItem[]> => {
    const res = await providerRegistryApi.listProviders(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  createProvider: (payload: Record<string, unknown>): Promise<ProviderRegistryEntryItem> =>
    providerRegistryApi.createProvider(payload),

  updateProvider: (
    id: number,
    payload: Record<string, unknown>,
  ): Promise<ProviderRegistryEntryItem> => providerRegistryApi.updateProvider(id, payload),

  deleteProvider: (id: number): Promise<{ deleted: true; id: number }> =>
    providerRegistryApi.deleteProvider(id),

  setPrimaryProvider: (id: number, reason?: string): Promise<ProviderRegistryEntryItem> =>
    providerRegistryApi.setPrimary(id, reason),

  pauseProvider: (id: number, reason?: string): Promise<ProviderRegistryEntryItem> =>
    providerRegistryApi.pauseProvider(id, reason),

  resumeProvider: (id: number, reason?: string): Promise<ProviderRegistryEntryItem> =>
    providerRegistryApi.resumeProvider(id, reason),

  checkProviderHealth: (id: number): Promise<ProviderHealthCheckItem> =>
    providerRegistryApi.checkProviderHealth(id),

  checkAllProvidersHealth: (providerType?: ProviderTypeName): Promise<ProviderHealthCheckItem[]> =>
    providerRegistryApi.checkAllProvidersHealth(providerType),

  listHealthChecks: async (
    id: number,
    params?: { healthStatus?: string; page?: number; limit?: number },
  ): Promise<ProviderHealthCheckItem[]> => {
    const res = await providerRegistryApi.listHealthChecks(
      id,
      buildQueryString({ limit: 30, ...params }),
    );
    return res.data;
  },

  resolvePreview: (payload: {
    providerType: ProviderTypeName;
    organizationUnitId?: number | null;
    allowFallbackOverride?: boolean | null;
  }): Promise<ProviderResolvePreviewResult> => providerRegistryApi.resolvePreview(payload),

  listUnitAssignments: async (params?: {
    providerType?: ProviderTypeName;
    organizationUnitId?: number;
    isEnabled?: boolean;
    limit?: number;
  }): Promise<ProviderUnitAssignmentItem[]> => {
    const res = await providerRegistryApi.listUnitAssignments(
      buildQueryString({ limit: 100, ...params }),
    );
    return res.data;
  },

  upsertUnitAssignment: (payload: {
    providerType: ProviderTypeName;
    organizationUnitId: number;
    primaryProviderId: number;
    fallbackProviderId?: number | null;
    allowFallbackOverride?: boolean | null;
    isEnabled?: boolean;
    notes?: string | null;
    reason?: string;
  }): Promise<ProviderUnitAssignmentItem> => providerRegistryApi.upsertUnitAssignment(payload),

  deleteUnitAssignment: (id: number): Promise<{ deleted: true; id: number }> =>
    providerRegistryApi.deleteUnitAssignment(id),

  listHistories: async (params?: {
    providerId?: number;
    providerType?: ProviderTypeName;
    action?: string;
    search?: string;
    limit?: number;
  }): Promise<ProviderConfigHistoryItem[]> => {
    const res = await providerRegistryApi.listHistories(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  listOrganizationUnits: (): Promise<OrganizationUnitItem[]> => organizationsApi.list(),

  // ── Payments Gateway & Transactions ────────────────────────────────
  listPaymentDrivers: (): Promise<PaymentDriverMetadata[]> => paymentsApi.listDrivers(),

  listPaymentProviders: async (params?: {
    driverCode?: string;
    status?: string;
    isEnabled?: boolean;
    search?: string;
    limit?: number;
  }): Promise<PaymentProviderItem[]> => {
    const res = await paymentsApi.listProviders(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  createPaymentProvider: (payload: Record<string, unknown>): Promise<PaymentProviderItem> =>
    paymentsApi.createProvider(payload),

  updatePaymentProvider: (
    id: number,
    payload: Record<string, unknown>,
  ): Promise<PaymentProviderItem> => paymentsApi.updateProvider(id, payload),

  deletePaymentProvider: (id: number): Promise<{ deleted: true; id: number }> =>
    paymentsApi.deleteProvider(id),

  listTransactions: async (params?: {
    providerCode?: string;
    status?: string;
    currency?: string;
    search?: string;
    limit?: number;
  }): Promise<PaymentTransactionItem[]> => {
    const res = await paymentsApi.listTransactions(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  getTransactionById: (id: number): Promise<PaymentTransactionItem> =>
    paymentsApi.getTransactionById(id),

  createPayment: (
    payload: Record<string, unknown>,
    idempotencyKey?: string,
  ): Promise<CreatePaymentResult> => paymentsApi.createPayment(payload, idempotencyKey),

  refundPayment: (
    transactionId: number,
    payload: { idempotencyKey?: string; amount?: number; reason?: string },
    idempotencyKey?: string,
  ): Promise<RefundPaymentResult> =>
    paymentsApi.refundPayment(transactionId, payload, idempotencyKey),

  simulateSandboxCallback: (
    transactionId: number,
    payload: {
      status?: number;
      tamperSignature?: boolean;
      failureCode?: string;
      failureMessage?: string;
    },
  ): Promise<ReceivePaymentCallbackResult> =>
    paymentsApi.simulateSandboxCallback(transactionId, payload),

  listRefunds: async (params?: {
    paymentTransactionId?: number;
    providerCode?: string;
    status?: number;
    search?: string;
    limit?: number;
  }): Promise<PaymentRefundItem[]> => {
    const res = await fetchApiWithMeta<PaymentRefundItem[]>(
      API_ROUTES.PAYMENTS.REFUNDS(buildQueryString({ limit: 100, ...params })),
    );
    return res.data;
  },

  listCallbacks: async (params?: {
    providerCode?: string;
    paymentTransactionId?: number;
    verificationStatus?: number;
    search?: string;
    limit?: number;
  }): Promise<PaymentCallbackItem[]> => {
    const res = await paymentsApi.listCallbacks(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  getCallbackById: (id: number): Promise<PaymentCallbackItem> =>
    fetchApi<PaymentCallbackItem>(API_ROUTES.PAYMENTS.CALLBACK_LOG_BY_ID(id)),

  listReconciliations: async (params?: {
    providerCode?: string;
    sourceMode?: PaymentReconciliationSource;
    status?: number;
    limit?: number;
  }): Promise<PaymentReconciliationItem[]> => {
    const res = await paymentsApi.listReconciliations(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  getReconciliationById: (
    id: number,
    params?: { discrepancyStatus?: number; resolutionStatus?: number },
  ): Promise<PaymentReconciliationItem> =>
    paymentsApi.getReconciliationById(id, buildQueryString(params)),

  runReconciliation: (payload: {
    providerCode: string;
    sourceMode: PaymentReconciliationSource;
    periodStart: string;
    periodEnd: string;
    statementCsv?: string;
  }): Promise<PaymentReconciliationItem> => paymentsApi.runReconciliation(payload),

  resolveReconciliationItem: (
    reconciliationId: number,
    itemId: number,
    payload: { action: PaymentReconciliationResolveAction; note?: string },
  ): Promise<PaymentReconciliationLineItem> =>
    paymentsApi.resolveReconciliationItem(reconciliationId, itemId, payload),
};
