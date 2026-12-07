import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { Injectable, type OnModuleInit, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { SecretService } from './secret.service.js';

export const DB_ENCRYPTION_ALGORITHMS = [
  'AES_256_GCM',
  'CHACHA20_POLY1305',
  'AES_256_CBC_HMAC',
] as const;

export type DbEncryptionAlgorithm = (typeof DB_ENCRYPTION_ALGORITHMS)[number];

const ENCRYPTED_PREFIX = 'enc:v1:';
const FALLBACK_DEV_MASTER_SECRET = 'core-default-db-field-encryption-master-key-2026';
const SECRET_KEY_PRIMARY = 'FIELD_ENCRYPTION_KEY';
const SECRET_KEY_PREVIOUS = 'FIELD_ENCRYPTION_PREVIOUS_KEYS';

function parseSecretCsv(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/**
 * Dịch vụ Mã hóa Trường Dữ liệu Nhạy cảm xuống Database (Encrypt-at-Rest):
 * Hỗ trợ 3 thuật toán AEAD / Encrypt-then-MAC:
 * 1. `AES_256_GCM` (Mặc định - NIST AEAD 256-bit, IV 12 bytes, AuthTag 16 bytes)
 * 2. `CHACHA20_POLY1305` (RFC 8439 AEAD 256-bit, IV 12 bytes, AuthTag 16 bytes)
 * 3. `AES_256_CBC_HMAC` (AES-256-CBC IV 16 bytes + HMAC-SHA256 Encrypt-then-MAC)
 *
 * Khóa mã hóa (`FIELD_ENCRYPTION_KEY`) được tách hoàn toàn khỏi `JWT_ACCESS_SECRET` và hỗ trợ:
 * - Nạp qua `SecretService` (env hoặc file secret) hoặc `CoreConfigService.auth.encryption.masterKey`.
 * - Xoay vòng khóa không gián đoạn qua `FIELD_ENCRYPTION_PREVIOUS_KEYS`.
 * - Giải mã tương thích ngược với ciphertext cũ (khi `allowLegacyJwtKeyFallback = true`) và `reencrypt()`.
 *
 * Định dạng lưu trữ tự mô tả: `enc:v1:<ALGO>:<ivHex>:<tagOrMacHex>:<cipherHex>`
 * giúp giải mã chính xác dữ liệu cũ ngay cả khi Admin chuyển đổi thuật toán mặc định.
 */
@Injectable()
export class FieldEncryptionService implements OnModuleInit {
  private defaultAlgorithm: DbEncryptionAlgorithm = 'AES_256_GCM';
  private cachedPrimarySecret: string | null = null;
  private cachedPreviousSecrets: string[] = [];

  constructor(
    @Optional() private readonly configService?: CoreConfigService,
    @Optional() private readonly secretService?: SecretService,
  ) {}

  public async onModuleInit(): Promise<void> {
    await this.reloadKeysFromSecretService();
  }

  /**
   * Nạp lại khóa mã hóa chính & khóa cũ từ `SecretService` (phục vụ khởi động với `SECRET_DRIVER=file`
   * hoặc xoay vòng khóa nóng không cần khởi động lại tiến trình).
   */
  public async reloadKeysFromSecretService(): Promise<void> {
    if (!this.secretService) {
      return;
    }
    const primary = (await this.secretService.getSecret(SECRET_KEY_PRIMARY))?.trim() || null;
    const previousRaw = await this.secretService.getSecret(SECRET_KEY_PREVIOUS);
    this.cachedPrimarySecret = primary;
    this.cachedPreviousSecrets = parseSecretCsv(previousRaw);
  }

  /** Lấy thuật toán mã hóa DB mặc định hiện hành */
  public getDefaultAlgorithm(): DbEncryptionAlgorithm {
    return this.defaultAlgorithm;
  }

  /** Cập nhật thuật toán mã hóa DB mặc định (được đồng bộ từ SecuritySettingsService) */
  public setDefaultAlgorithm(algorithm: DbEncryptionAlgorithm): void {
    if (DB_ENCRYPTION_ALGORITHMS.includes(algorithm)) {
      this.defaultAlgorithm = algorithm;
    }
  }

  /** Kiểm tra một chuỗi có đang ở định dạng đã mã hóa `enc:v1:...` hay không */
  public isEncrypted(value: string | null | undefined): boolean {
    return typeof value === 'string' && value.startsWith(ENCRYPTED_PREFIX);
  }

  /** Mã hóa chuỗi nhạy cảm trước khi lưu xuống DB bằng khóa chuyên biệt `FIELD_ENCRYPTION_KEY` */
  public encrypt(plainText: string, algorithm?: DbEncryptionAlgorithm): string {
    if (!plainText) {
      return plainText;
    }

    const algo = algorithm ?? this.defaultAlgorithm;
    const { encKey, macKey } = this.deriveKeysForSecret(this.resolvePrimarySecret());

    if (algo === 'AES_256_GCM') {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', encKey, iv);
      const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
      const authTag = cipher.getAuthTag();
      return `${ENCRYPTED_PREFIX}${algo}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
    }

    if (algo === 'CHACHA20_POLY1305') {
      const iv = randomBytes(12);
      const cipher = createCipheriv('chacha20-poly1305', encKey, iv, { authTagLength: 16 });
      const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
      const authTag = cipher.getAuthTag();
      return `${ENCRYPTED_PREFIX}${algo}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
    }

    // AES_256_CBC_HMAC (Encrypt-then-MAC)
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-cbc', encKey, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const mac = createHmac('sha256', macKey).update(iv).update(encrypted).digest();
    return `${ENCRYPTED_PREFIX}AES_256_CBC_HMAC:${iv.toString('hex')}:${mac.toString('hex')}:${encrypted.toString('hex')}`;
  }

  /**
   * Giải mã chuỗi nhạy cảm đọc từ DB.
   * Thứ tự thử khóa: khóa chính (`FIELD_ENCRYPTION_KEY`) -> khóa cũ (`FIELD_ENCRYPTION_PREVIOUS_KEYS`)
   * -> khóa legacy (`JWT_ACCESS_SECRET`, chỉ khi `allowLegacyJwtKeyFallback` bật).
   * Nếu chuỗi chưa mã hóa (dữ liệu lịch sử trước khi bật mã hóa), trả về nguyên bản để tương thích ngược.
   */
  public decrypt(payload: string): string {
    if (!payload || !payload.startsWith(ENCRYPTED_PREFIX)) {
      return payload;
    }

    const parsed = this.parseEncryptedPayload(payload);
    const candidates = this.resolveDecryptionSecretCandidates();
    let lastError: unknown;

    for (const secret of candidates) {
      try {
        return this.decryptWithSecret(parsed, secret);
      } catch (err: unknown) {
        lastError = err;
      }
    }

    throw lastError instanceof Error ? lastError : new Error('Failed to decrypt field payload');
  }

  /**
   * Kiểm tra ciphertext có đang dùng khóa cũ (previous key hoặc legacy JWT key)
   * hoặc thuật toán khác mặc định để phục vụ xoay vòng khóa/tái mã hóa nền hay không.
   */
  public needsReencryption(payload: string, targetAlgorithm?: DbEncryptionAlgorithm): boolean {
    if (!payload || !payload.startsWith(ENCRYPTED_PREFIX)) {
      return false;
    }
    const parsed = this.parseEncryptedPayload(payload);
    const primarySecret = this.resolvePrimarySecret();
    try {
      this.decryptWithSecret(parsed, primarySecret);
    } catch {
      return true;
    }
    const expectedAlgo = targetAlgorithm ?? this.defaultAlgorithm;
    return parsed.algo !== expectedAlgo;
  }

  /** Giải mã bằng chuỗi khóa tương thích và mã hóa lại bằng khóa `FIELD_ENCRYPTION_KEY` hiện hành */
  public reencrypt(payload: string, algorithm?: DbEncryptionAlgorithm): string {
    if (!payload || !payload.startsWith(ENCRYPTED_PREFIX)) {
      return payload;
    }
    const plainText = this.decrypt(payload);
    return this.encrypt(plainText, algorithm);
  }

  private parseEncryptedPayload(payload: string): {
    readonly algo: DbEncryptionAlgorithm;
    readonly iv: Buffer;
    readonly tagOrMac: Buffer;
    readonly encrypted: Buffer;
  } {
    const body = payload.slice(ENCRYPTED_PREFIX.length);
    const parts = body.split(':');
    if (parts.length !== 4) {
      throw new Error('Invalid encrypted field format');
    }

    const [algo, ivHex, tagOrMacHex, cipherHex] = parts as [
      DbEncryptionAlgorithm,
      string,
      string,
      string,
    ];
    if (!DB_ENCRYPTION_ALGORITHMS.includes(algo)) {
      throw new Error(`Unsupported DB encryption algorithm: ${String(algo)}`);
    }

    return {
      algo,
      iv: Buffer.from(ivHex, 'hex'),
      tagOrMac: Buffer.from(tagOrMacHex, 'hex'),
      encrypted: Buffer.from(cipherHex, 'hex'),
    };
  }

  private decryptWithSecret(
    parsed: {
      readonly algo: DbEncryptionAlgorithm;
      readonly iv: Buffer;
      readonly tagOrMac: Buffer;
      readonly encrypted: Buffer;
    },
    secret: string,
  ): string {
    const { encKey, macKey } = this.deriveKeysForSecret(secret);

    if (parsed.algo === 'AES_256_GCM') {
      const decipher = createDecipheriv('aes-256-gcm', encKey, parsed.iv);
      decipher.setAuthTag(parsed.tagOrMac);
      return Buffer.concat([decipher.update(parsed.encrypted), decipher.final()]).toString('utf8');
    }

    if (parsed.algo === 'CHACHA20_POLY1305') {
      const decipher = createDecipheriv('chacha20-poly1305', encKey, parsed.iv, {
        authTagLength: 16,
      });
      decipher.setAuthTag(parsed.tagOrMac);
      return Buffer.concat([decipher.update(parsed.encrypted), decipher.final()]).toString('utf8');
    }

    const expectedMac = createHmac('sha256', macKey)
      .update(parsed.iv)
      .update(parsed.encrypted)
      .digest();
    if (
      expectedMac.length !== parsed.tagOrMac.length ||
      !timingSafeEqual(expectedMac, parsed.tagOrMac)
    ) {
      throw new Error('Encrypted field HMAC verification failed');
    }
    const decipher = createDecipheriv('aes-256-cbc', encKey, parsed.iv);
    return Buffer.concat([decipher.update(parsed.encrypted), decipher.final()]).toString('utf8');
  }

  /**
   * Xác định khóa chủ chuyên biệt cho mã hóa DB (tuyệt đối không dùng `JWT_ACCESS_SECRET`).
   * Ở môi trường production bắt buộc phải cấu hình `FIELD_ENCRYPTION_KEY` (>= 32 ký tự, khác JWT secret).
   */
  private resolvePrimarySecret(): string {
    const configured =
      this.cachedPrimarySecret || this.configService?.auth.encryption?.masterKey?.trim() || '';
    const jwtAccessSecret = this.configService?.auth.jwt.accessSecret?.trim() || '';
    const jwtRefreshSecret = this.configService?.auth.jwt.refreshSecret?.trim() || '';

    if (configured) {
      if (
        (jwtAccessSecret && configured === jwtAccessSecret) ||
        (jwtRefreshSecret && configured === jwtRefreshSecret)
      ) {
        throw new Error(
          '[SecurityError] FIELD_ENCRYPTION_KEY must be distinct from JWT_ACCESS_SECRET and JWT_REFRESH_SECRET.',
        );
      }
      if (this.configService?.isProduction && configured.length < 32) {
        throw new Error(
          '[SecurityError] FIELD_ENCRYPTION_KEY must be at least 32 characters long in production.',
        );
      }
      return configured;
    }

    if (this.configService?.isProduction) {
      throw new Error(
        '[SecurityError] FIELD_ENCRYPTION_KEY is required in production and cannot fall back to JWT_ACCESS_SECRET.',
      );
    }

    return FALLBACK_DEV_MASTER_SECRET;
  }

  /** Tạo danh sách ứng viên khóa giải mã (ưu tiên khóa chính -> khóa cũ -> khóa JWT legacy nếu bật) */
  private resolveDecryptionSecretCandidates(): string[] {
    const ordered: string[] = [];
    const seen = new Set<string>();
    const pushUnique = (candidate: string | null | undefined): void => {
      const normalized = candidate?.trim();
      if (!normalized || seen.has(normalized)) return;
      seen.add(normalized);
      ordered.push(normalized);
    };

    pushUnique(this.resolvePrimarySecret());

    for (const prev of this.cachedPreviousSecrets) {
      pushUnique(prev);
    }
    for (const prev of this.configService?.auth.encryption?.previousKeys ?? []) {
      pushUnique(prev);
    }

    const allowLegacyJwtFallback =
      this.configService?.auth.encryption?.allowLegacyJwtKeyFallback ?? true;
    if (allowLegacyJwtFallback) {
      pushUnique(this.configService?.auth.jwt.accessSecret);
    }

    return ordered;
  }

  /** Dẫn xuất cặp khóa 256-bit (Encryption Key & MAC Key) độc lập từ một master secret */
  private deriveKeysForSecret(rawSecret: string): { encKey: Buffer; macKey: Buffer } {
    const encKey = createHash('sha256').update(`core:db:enc:v1:${rawSecret}`, 'utf8').digest();
    const macKey = createHash('sha256').update(`core:db:mac:v1:${rawSecret}`, 'utf8').digest();

    return { encKey, macKey };
  }
}

export const defaultFieldEncryptionService = new FieldEncryptionService();
