import { Injectable, Optional } from '@nestjs/common';
import { BadRequestAppException } from '@packages/kernel/index.js';
import type { IOAuthProviderAdapter } from '../contracts/index.js';
import type { FederatedDriverMetadata } from '../types/federated-identity.types.js';
import { GenericOidcAdapter } from '../adapters/generic-oidc.adapter.js';
import { GoogleOAuthAdapter } from '../adapters/google-oauth.adapter.js';
import { MicrosoftOAuthAdapter } from '../adapters/microsoft-oauth.adapter.js';
import { SamlProviderAdapter } from '../adapters/saml.adapter.js';

@Injectable()
export class OAuthProviderRegistryService {
  private readonly adapters = new Map<string, IOAuthProviderAdapter>();

  constructor(
    googleAdapter: GoogleOAuthAdapter,
    microsoftAdapter: MicrosoftOAuthAdapter,
    @Optional() genericOidcAdapter?: GenericOidcAdapter,
    @Optional() samlAdapter?: SamlProviderAdapter,
  ) {
    this.register(googleAdapter);
    this.register(microsoftAdapter);
    this.register(genericOidcAdapter ?? new GenericOidcAdapter());
    this.register(samlAdapter ?? new SamlProviderAdapter());
  }

  /** Đăng ký một kiểu nhà cung cấp đăng nhập để hệ thống dùng được */
  public register(adapter: IOAuthProviderAdapter): void {
    this.adapters.set(adapter.driverCode.trim().toLowerCase(), adapter);
  }

  /** Kiểm tra một kiểu nhà cung cấp đăng nhập đã được hỗ trợ chưa */
  public has(driverCode: string): boolean {
    return this.adapters.has(driverCode.trim().toLowerCase());
  }

  /** Lấy bộ xử lý của một kiểu nhà cung cấp đăng nhập; chưa hỗ trợ thì báo lỗi 400 */
  public get(driverCode: string): IOAuthProviderAdapter {
    const normalized = driverCode.trim().toLowerCase();
    const adapter = this.adapters.get(normalized);
    if (!adapter) {
      throw new BadRequestAppException('federated-identity.unsupportedDriver', [
        { driverCode: normalized },
      ]);
    }
    return adapter;
  }

  /** Lấy thông tin các kiểu nhà cung cấp đăng nhập đã đăng ký */
  public listDrivers(): FederatedDriverMetadata[] {
    return Array.from(this.adapters.values()).map((adapter) => adapter.getMetadata());
  }
}
