import type { CoreConfigService } from '@packages/config/index.js';

/** Chỉ môi trường development hoặc test mới được trả mã OTP, mã đặt lại mật khẩu trong kết quả API */
export function canShowDevSecrets(config?: CoreConfigService): boolean {
  const environment = config?.app.env;
  return environment === 'development' || environment === 'test';
}
