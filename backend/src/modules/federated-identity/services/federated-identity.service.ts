import { Injectable, Optional } from '@nestjs/common';
import type { PaginatedResult } from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { IFederatedIdentityPublicService } from '../contracts/index.js';
import { FEDERATED_DRIVER_CODE, FEDERATED_FLOW_TYPE } from '../enum/federated-identity.enum.js';
import type {
  ListMonitoringErrorsQuery,
  UpsertFederatedProviderRequest,
} from '../requests/federated-identity.requests.js';
import type {
  FederatedAuthEventView,
  FederatedDriverMetadata,
  FederatedIdentityView,
  FederatedMonitoringSummaryView,
  FederatedPolicyView,
  FederatedProviderView,
  InitiateOAuthAuthorizeResult,
  OAuthCallbackResult,
  OidcDiscoveryTestResult,
  PublicFederatedProviderView,
  TestProviderConnectionResult,
  UnlinkFederatedIdentityResult,
} from '../types/federated-identity.types.js';
import {
  type AuthorizeRequestContext,
  type CallbackRequestContext,
  FederatedAuthFlowService,
} from './federated-auth-flow.service.js';
import { FederatedMonitoringService } from './federated-monitoring.service.js';
import { FederatedProvidersService } from './federated-providers.service.js';
import { SamlSsoService } from './saml-sso.service.js';

@Injectable()
export class FederatedIdentityService implements IFederatedIdentityPublicService {
  constructor(
    private readonly providersService: FederatedProvidersService,
    private readonly flowService: FederatedAuthFlowService,
    private readonly monitoringService: FederatedMonitoringService,
    @Optional() private readonly samlSsoService?: SamlSsoService,
  ) {}

  /** Liệt kê các kiểu nhà cung cấp đăng nhập được hỗ trợ (Google, Microsoft, OIDC, SAML) */
  public listDrivers(): FederatedDriverMetadata[] {
    return this.providersService.listDrivers();
  }

  /** Lấy chính sách đăng nhập bên ngoài đang áp dụng */
  public async getPolicy(): Promise<FederatedPolicyView> {
    return this.providersService.getPolicy();
  }

  /** Lấy các nhà cung cấp hiện trên trang đăng nhập, chỉ gồm cái đang bật và cấu hình đủ */
  public async listPublicProviders(): Promise<PublicFederatedProviderView[]> {
    return this.providersService.listPublicProviders();
  }

  /** Liệt kê tất cả nhà cung cấp đăng nhập cho trang quản trị */
  public async listProviders(): Promise<FederatedProviderView[]> {
    return this.providersService.listProviders();
  }

  /** Lấy chi tiết một nhà cung cấp đăng nhập theo mã; không có thì báo lỗi 404 */
  public async getProviderByCode(providerCode: string): Promise<FederatedProviderView> {
    return this.providersService.getProviderByCode(providerCode);
  }

  /** Thêm mới hoặc cập nhật cấu hình một nhà cung cấp đăng nhập */
  public async upsertProvider(
    providerCode: string,
    input: UpsertFederatedProviderRequest,
    actor?: UserIdentity,
  ): Promise<FederatedProviderView> {
    return this.providersService.upsertProvider(providerCode, input, actor);
  }

  /** Tắt và xóa mềm một nhà cung cấp đăng nhập */
  public async deleteProvider(
    providerCode: string,
    actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly providerCode: string }> {
    return this.providersService.deleteProvider(providerCode, actor);
  }

  /** Thử kết nối tới nhà cung cấp đăng nhập và trả về kết quả */
  public async testProviderConnection(providerCode: string): Promise<TestProviderConnectionResult> {
    return this.providersService.testProviderConnection(providerCode);
  }

  /** Hỏi nhà cung cấp OIDC để lấy các địa chỉ đăng nhập, dùng khi kiểm tra cấu hình */
  public async discoverProviderConfiguration(
    providerCode: string,
  ): Promise<OidcDiscoveryTestResult> {
    return this.providersService.discoverProviderConfiguration(providerCode);
  }

  /** Bắt đầu đăng nhập bằng tài khoản ngoài, tự chọn luồng SAML hoặc OAuth theo nhà cung cấp */
  public async initiateLoginAuthorize(
    providerCode: string,
    input: {
      readonly redirectUri: string;
      readonly loginHint?: string | undefined;
      readonly deviceName?: string | undefined;
    },
    meta?: AuthorizeRequestContext,
  ): Promise<InitiateOAuthAuthorizeResult> {
    const provider = await this.providersService.findByCodeOrNull(providerCode);
    if (provider?.driverCode === FEDERATED_DRIVER_CODE.SAML && this.samlSsoService) {
      return this.samlSsoService.initiateAuthorize(
        providerCode,
        FEDERATED_FLOW_TYPE.LOGIN,
        input,
        meta,
      );
    }
    return this.flowService.initiateAuthorize(providerCode, FEDERATED_FLOW_TYPE.LOGIN, input, meta);
  }

  /** Bắt đầu liên kết tài khoản ngoài cho người dùng đang đăng nhập, qua SAML hoặc OAuth */
  public async initiateLinkAuthorize(
    providerCode: string,
    userId: number,
    input: {
      readonly redirectUri: string;
      readonly loginHint?: string | undefined;
      readonly deviceName?: string | undefined;
    },
    meta?: Omit<AuthorizeRequestContext, 'actorUserId'>,
  ): Promise<InitiateOAuthAuthorizeResult> {
    const provider = await this.providersService.findByCodeOrNull(providerCode);
    if (provider?.driverCode === FEDERATED_DRIVER_CODE.SAML && this.samlSsoService) {
      return this.samlSsoService.initiateAuthorize(providerCode, FEDERATED_FLOW_TYPE.LINK, input, {
        ...meta,
        actorUserId: userId,
      });
    }
    return this.flowService.initiateAuthorize(providerCode, FEDERATED_FLOW_TYPE.LINK, input, {
      ...meta,
      actorUserId: userId,
    });
  }

  /** Nhận kết quả đăng nhập OAuth trả về rồi hoàn tất đăng nhập hoặc liên kết */
  public async handleCallback(
    providerCode: string,
    input: {
      readonly code?: string | undefined;
      readonly state: string;
      readonly redirectUri?: string | undefined;
      readonly error?: string | undefined;
      readonly errorDescription?: string | undefined;
      readonly deviceName?: string | undefined;
      readonly trustedDeviceToken?: string | undefined;
    },
    context?: CallbackRequestContext,
  ): Promise<OAuthCallbackResult> {
    return this.flowService.handleCallback(providerCode, input, context);
  }

  /** Lấy các tài khoản ngoài mà người dùng đã liên kết */
  public async listUserIdentities(userId: number): Promise<FederatedIdentityView[]> {
    return this.flowService.listUserIdentities(userId);
  }

  /** Xóa mọi liên kết tài khoản ngoài của người dùng khi xóa dữ liệu cá nhân */
  public async eraseUserIdentities(userId: number): Promise<number> {
    return this.flowService.eraseUserIdentities(userId);
  }

  /** Gỡ liên kết một tài khoản ngoài của người dùng */
  public async unlinkUserIdentity(
    targetUserId: number,
    identityId: number,
    options?: {
      readonly actorUserId?: number | undefined;
      readonly stepUpToken?: string | undefined;
      readonly enforceSelfStepUp?: boolean | undefined;
      readonly ipAddress?: string | null | undefined;
      readonly userAgent?: string | null | undefined;
    },
  ): Promise<UnlinkFederatedIdentityResult> {
    return this.flowService.unlinkUserIdentity(targetUserId, identityId, options);
  }

  /** Lấy số liệu tổng hợp đăng nhập bên ngoài trong số giờ gần đây, mặc định 24 giờ */
  public async getMonitoringSummary(
    windowHours = 24,
    providerCode?: string,
  ): Promise<FederatedMonitoringSummaryView> {
    return this.monitoringService.getSummary(windowHours, providerCode);
  }

  /** Liệt kê nhật ký đăng nhập bên ngoài theo bộ lọc, có phân trang */
  public async listAuthEvents(
    query: Partial<ListMonitoringErrorsQuery> = {},
  ): Promise<PaginatedResult<FederatedAuthEventView>> {
    return this.monitoringService.listEvents(query);
  }
}
