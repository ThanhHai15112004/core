import { getStoredAccessToken } from '@core/services/api';
import { authApi } from '../../auth/services/auth.api';
import { federatedIdentityApi } from '../../auth/services/federated-identity.api';
import {
  scimProvisioningApi,
  type UpsertScimClientPayload,
} from '../../auth/services/scim-provisioning.api';
import type { SecuritySettingsState } from '../../auth/types/auth.types';

function token(): string {
  return getStoredAccessToken() ?? '';
}

/** Facade API thống nhất cho phân hệ Xác thực, M2M, SSO & SCIM (`/admin/access/*`). */
export const adminAccessApi = {
  // 1. Auth Policy & Login History
  getSecuritySettings: () => authApi.getSecuritySettings(token()),

  updateSecuritySettings: (payload: Partial<SecuritySettingsState>) =>
    authApi.updateSecuritySettings(token(), payload),

  listLoginHistory: (limit = 20) => authApi.listLoginHistory(token(), limit),

  // 2. Machine Identities (Service Accounts & API Clients)
  listServiceAccounts: () => authApi.listServiceAccounts(token()),

  createServiceAccount: (payload: {
    code: string;
    name: string;
    description?: string;
    scopes: string[];
    status?: 'ACTIVE' | 'DISABLED';
  }) => authApi.createServiceAccount(token(), payload),

  updateServiceAccount: (
    id: number,
    payload: {
      name?: string;
      description?: string | null;
      scopes?: string[];
      status?: 'ACTIVE' | 'DISABLED';
    },
  ) => authApi.updateServiceAccount(token(), id, payload),

  listApiClients: (serviceAccountId?: number) =>
    authApi.listApiClients(token(), serviceAccountId),

  createApiClient: (payload: {
    serviceAccountId: number;
    name: string;
    description?: string;
    scopes: string[];
    allowedIps: string[];
  }) => authApi.createApiClient(token(), payload),

  updateApiClientScopes: (id: number, scopes: string[]) =>
    authApi.updateApiClientScopes(token(), id, scopes),

  updateApiClientAllowedIps: (id: number, allowedIps: string[]) =>
    authApi.updateApiClientAllowedIps(token(), id, allowedIps),

  rotateApiClientSecret: (id: number, reason?: string) =>
    authApi.rotateApiClientSecret(token(), id, reason),

  revokeApiClient: (id: number, reason?: string) => authApi.revokeApiClient(token(), id, reason),

  getApiClientUsageLogs: (id: number) => authApi.getApiClientUsageLogs(token(), id),

  // 3. Federated SSO Providers & Linked Accounts
  listPublicProviders: () => federatedIdentityApi.listPublicProviders(),

  listMyAccounts: () => federatedIdentityApi.listMyAccounts(token()),

  unlinkMyAccount: (id: number) => federatedIdentityApi.unlinkMyAccount(token(), id),

  listDrivers: () => federatedIdentityApi.listDrivers(token()),

  getFederatedPolicy: () => federatedIdentityApi.getPolicy(token()),

  listProviders: () => federatedIdentityApi.listProviders(token()),

  upsertProvider: (
    providerCode: string,
    payload: Parameters<typeof federatedIdentityApi.upsertProvider>[2],
  ) => federatedIdentityApi.upsertProvider(token(), providerCode, payload),

  deleteProvider: (providerCode: string) =>
    federatedIdentityApi.deleteProvider(token(), providerCode),

  testProvider: (providerCode: string) =>
    federatedIdentityApi.testProvider(token(), providerCode),

  discoverProvider: (providerCode: string) =>
    federatedIdentityApi.discoverProvider(token(), providerCode),

  getSsoMonitoringSummary: (windowHours = 24) =>
    federatedIdentityApi.getMonitoringSummary(token(), windowHours),

  listSsoMonitoringEvents: (limit = 20) =>
    federatedIdentityApi.listMonitoringEvents(token(), { limit }),

  getSamlMetadataUrl: federatedIdentityApi.getSamlMetadataUrl,

  getSamlAcsUrl: federatedIdentityApi.getSamlAcsUrl,

  // 4. SCIM 2.0 Provisioning
  listScimClients: () => scimProvisioningApi.listClients(token()),

  createScimClient: (payload: UpsertScimClientPayload) =>
    scimProvisioningApi.createClient(token(), payload),

  updateScimClient: (clientId: number, payload: UpsertScimClientPayload) =>
    scimProvisioningApi.updateClient(token(), clientId, payload),

  rotateScimToken: (clientId: number) => scimProvisioningApi.rotateClientToken(token(), clientId),

  deleteScimClient: (clientId: number) => scimProvisioningApi.deleteClient(token(), clientId),

  listScimUserLinks: (params?: { clientId?: number; search?: string }) =>
    scimProvisioningApi.listUserLinks(token(), params),

  listScimGroups: (params?: { clientId?: number; search?: string }) =>
    scimProvisioningApi.listGroups(token(), params),

  listScimSyncLogs: (params?: { clientId?: number; outcome?: string }) =>
    scimProvisioningApi.listSyncLogs(token(), params),

  listScimReconciliations: (clientId?: number) =>
    scimProvisioningApi.listReconciliations(token(), clientId),
};
