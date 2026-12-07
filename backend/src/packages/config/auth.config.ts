import { env } from './env.js';

function parseSecretList(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/** Lấy thông tin cấu hình xác thực và bảo mật */
export const authConfig = () => ({
  /** Nguồn đọc secret: `env` (mặc định) hoặc `file` (Docker secrets / mount). */
  secretDriver: ((env('SECRET_DRIVER', false) || 'env').toLowerCase() === 'file'
    ? 'file'
    : 'env') as 'env' | 'file',
  /** Thư mục secret của driver `file`; trống = `/run/secrets` (nếu có) hoặc `./secrets`. */
  secretDir: env('SECRET_DIR', false) || '',
  jwt: {
    accessSecret: env('JWT_ACCESS_SECRET'),
    refreshSecret: env('JWT_REFRESH_SECRET'),
    accessExpiration: env('JWT_ACCESS_EXPIRATION'),
    refreshExpiration: env('JWT_REFRESH_EXPIRATION'),
  },
  /** Khóa mã hóa trường nhạy cảm trong DB (tách biệt hoàn toàn khỏi JWT_ACCESS_SECRET) */
  encryption: {
    masterKey: env('FIELD_ENCRYPTION_KEY', false) || '',
    previousKeys: parseSecretList(env('FIELD_ENCRYPTION_PREVIOUS_KEYS', false) || ''),
    allowLegacyJwtKeyFallback:
      (env('FIELD_ENCRYPTION_ALLOW_LEGACY_JWT_FALLBACK', false) || 'true').toLowerCase() !==
      'false',
  },
});

export type AuthConfig = ReturnType<typeof authConfig>;
