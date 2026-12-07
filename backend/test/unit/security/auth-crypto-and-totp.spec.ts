import { describe, it, expect } from '@jest/globals';
import { CoreConfigService } from '@packages/config/index.js';
import {
  FieldEncryptionService,
  PasswordHasherService,
  TokenService,
  TotpService,
  parseDurationSeconds,
  type IUserIdentityResolver,
} from '@packages/security/index.js';
import {
  HCMC_ORGANIZATION_UNITS,
  PRIVILEGED_ACCOUNTS,
  PRIVILEGED_DEFAULT_PASSWORD,
} from '../../../src/database/seeders/iam-master.seeder.js';
import {
  REGULAR_USER_DEFAULT_PASSWORD,
  generateRealisticUsersDataset,
} from '../../../src/database/seeders/iam-thousand-users.seeder.js';
import { applyTestEnv } from '../../fixtures/env.fixture.js';

describe('Unit: Security Package — PasswordHasher, FieldEncryption, TotpService, TokenService & Seeders', () => {
  const passwordHasher = new PasswordHasherService();
  const totpService = new TotpService();

  it('PasswordHasherService: hỗ trợ đa thuật toán (SCRYPT, PBKDF2_SHA512, PBKDF2_SHA256), needsRehash, OTP số và SHA-256', async () => {
    const plain = '!P@ssw0rd#';
    const hashScrypt = await passwordHasher.hash(plain, 'SCRYPT');
    const hashPbkdf2Sha512 = await passwordHasher.hash(plain, 'PBKDF2_SHA512');
    const hashPbkdf2Sha256 = await passwordHasher.hash(plain, 'PBKDF2_SHA256');

    expect(hashScrypt.startsWith('scrypt$')).toBe(true);
    expect(hashPbkdf2Sha512.startsWith('pbkdf2_sha512$')).toBe(true);
    expect(hashPbkdf2Sha256.startsWith('pbkdf2_sha256$')).toBe(true);

    expect(await passwordHasher.verify(plain, hashScrypt)).toBe(true);
    expect(await passwordHasher.verify(plain, hashPbkdf2Sha512)).toBe(true);
    expect(await passwordHasher.verify(plain, hashPbkdf2Sha256)).toBe(true);
    expect(await passwordHasher.verify('WrongPass#2026', hashScrypt)).toBe(false);
    expect(await passwordHasher.verify(plain, 'invalid-hash-format')).toBe(false);

    expect(passwordHasher.needsRehash(hashScrypt, 'SCRYPT')).toBe(false);
    expect(passwordHasher.needsRehash(hashScrypt, 'PBKDF2_SHA512')).toBe(true);
    expect(passwordHasher.needsRehash(hashPbkdf2Sha512, 'PBKDF2_SHA512')).toBe(false);

    const otp = passwordHasher.generateNumericOtp(6);
    expect(otp).toMatch(/^\d{6}$/);

    const digest1 = passwordHasher.sha256('sample-token');
    const digest2 = passwordHasher.sha256('sample-token');
    expect(digest1).toHaveLength(64);
    expect(digest1).toBe(digest2);
  });

  it('FieldEncryptionService: mã hóa & giải mã AEAD xuống DB với AES_256_GCM, CHACHA20_POLY1305 và AES_256_CBC_HMAC', () => {
    applyTestEnv({
      JWT_ACCESS_SECRET: 'test-access-secret-key-2026-at-least-32-chars',
      FIELD_ENCRYPTION_KEY: 'test-field-encryption-key-2026-at-least-32-chars',
    });
    const config = new CoreConfigService();
    const fieldEncryption = new FieldEncryptionService(config);
    const plainSecret = 'JBSWY3DPEHPK3PXP';

    for (const algo of ['AES_256_GCM', 'CHACHA20_POLY1305', 'AES_256_CBC_HMAC'] as const) {
      const cipher = fieldEncryption.encrypt(plainSecret, algo);
      expect(fieldEncryption.isEncrypted(cipher)).toBe(true);
      expect(cipher.startsWith(`enc:v1:${algo}:`)).toBe(true);
      expect(cipher).not.toContain(plainSecret);
      expect(fieldEncryption.decrypt(cipher)).toBe(plainSecret);
      expect(fieldEncryption.needsReencryption(cipher, algo)).toBe(false);
    }

    // Dữ liệu plaintext legacy vẫn đọc được bình thường
    expect(fieldEncryption.decrypt('PLAIN_LEGACY_SECRET')).toBe('PLAIN_LEGACY_SECRET');
  });

  it('FieldEncryptionService: tách biệt hoàn toàn khỏi JWT_ACCESS_SECRET, hỗ trợ xoay vòng khóa (FIELD_ENCRYPTION_PREVIOUS_KEYS), SecretService & fallback giải mã legacy', async () => {
    const oldJwtSecret = 'old-jwt-access-secret-key-at-least-32-characters!!';
    const newJwtSecret = 'rotated-jwt-access-secret-at-least-32-characters!!';
    const encKeyV1 = 'field-encryption-key-v1-at-least-32-characters!!';
    const encKeyV2 = 'field-encryption-key-v2-at-least-32-characters!!';

    // 1. Mã hóa bằng FIELD_ENCRYPTION_KEY v1 -> đổi JWT_ACCESS_SECRET không làm hỏng giải mã DB
    applyTestEnv({
      JWT_ACCESS_SECRET: oldJwtSecret,
      FIELD_ENCRYPTION_KEY: encKeyV1,
      FIELD_ENCRYPTION_PREVIOUS_KEYS: '',
    });
    const v1Service = new FieldEncryptionService(new CoreConfigService());
    const cipherV1 = v1Service.encrypt('TOTP_SECRET_V1');

    applyTestEnv({
      JWT_ACCESS_SECRET: newJwtSecret,
      FIELD_ENCRYPTION_KEY: encKeyV1,
      FIELD_ENCRYPTION_PREVIOUS_KEYS: '',
      FIELD_ENCRYPTION_ALLOW_LEGACY_JWT_FALLBACK: 'false',
    });
    const afterJwtRotateService = new FieldEncryptionService(new CoreConfigService());
    expect(afterJwtRotateService.decrypt(cipherV1)).toBe('TOTP_SECRET_V1');

    // 2. Xoay vòng FIELD_ENCRYPTION_KEY sang v2 với v1 trong FIELD_ENCRYPTION_PREVIOUS_KEYS
    applyTestEnv({
      JWT_ACCESS_SECRET: newJwtSecret,
      FIELD_ENCRYPTION_KEY: encKeyV2,
      FIELD_ENCRYPTION_PREVIOUS_KEYS: encKeyV1,
      FIELD_ENCRYPTION_ALLOW_LEGACY_JWT_FALLBACK: 'false',
    });
    const v2Service = new FieldEncryptionService(new CoreConfigService());
    expect(v2Service.decrypt(cipherV1)).toBe('TOTP_SECRET_V1');
    expect(v2Service.needsReencryption(cipherV1)).toBe(true);

    const reencryptedV2 = v2Service.reencrypt(cipherV1);
    expect(v2Service.needsReencryption(reencryptedV2)).toBe(false);
    expect(v2Service.decrypt(reencryptedV2)).toBe('TOTP_SECRET_V1');

    // 3. Giải mã tương thích ngược ciphertext cũ từng mã hóa bằng JWT_ACCESS_SECRET trước khi tách khóa
    const legacyEncKey = (await import('node:crypto'))
      .createHash('sha256')
      .update(`core:db:enc:v1:${oldJwtSecret}`, 'utf8')
      .digest();
    const cryptoMod = await import('node:crypto');
    const legacyIv = cryptoMod.randomBytes(12);
    const legacyCipher = cryptoMod.createCipheriv('aes-256-gcm', legacyEncKey, legacyIv);
    const legacyBuf = Buffer.concat([
      legacyCipher.update('LEGACY_DB_VAL', 'utf8'),
      legacyCipher.final(),
    ]);
    const legacyPayload = `enc:v1:AES_256_GCM:${legacyIv.toString('hex')}:${legacyCipher.getAuthTag().toString('hex')}:${legacyBuf.toString('hex')}`;

    applyTestEnv({
      JWT_ACCESS_SECRET: oldJwtSecret,
      FIELD_ENCRYPTION_KEY: encKeyV2,
      FIELD_ENCRYPTION_PREVIOUS_KEYS: '',
      FIELD_ENCRYPTION_ALLOW_LEGACY_JWT_FALLBACK: 'true',
    });
    const legacyCompatService = new FieldEncryptionService(new CoreConfigService());
    expect(legacyCompatService.decrypt(legacyPayload)).toBe('LEGACY_DB_VAL');
    expect(legacyCompatService.needsReencryption(legacyPayload)).toBe(true);

    applyTestEnv({
      JWT_ACCESS_SECRET: oldJwtSecret,
      FIELD_ENCRYPTION_KEY: encKeyV2,
      FIELD_ENCRYPTION_PREVIOUS_KEYS: '',
      FIELD_ENCRYPTION_ALLOW_LEGACY_JWT_FALLBACK: 'false',
    });
    const strictNoLegacyService = new FieldEncryptionService(new CoreConfigService());
    expect(() => strictNoLegacyService.decrypt(legacyPayload)).toThrow();

    // 4. Tích hợp SecretService (VD: Docker/K8s file secret) & chặn trùng khóa JWT hoặc thiếu khóa ở production
    const secretMap = new Map<string, string>([
      ['FIELD_ENCRYPTION_KEY', 'secret-store-field-key-at-least-32-characters!!'],
      ['FIELD_ENCRYPTION_PREVIOUS_KEYS', encKeyV2],
    ]);
    const fakeSecretService = {
      getSecret: async (k: string) => secretMap.get(k) ?? null,
    };
    const secretBackedService = new FieldEncryptionService(
      new CoreConfigService(),
      fakeSecretService as never,
    );
    await secretBackedService.reloadKeysFromSecretService();
    const cipherFromSecretStore = secretBackedService.encrypt('SECRET_STORE_DATA');
    expect(secretBackedService.decrypt(cipherFromSecretStore)).toBe('SECRET_STORE_DATA');
    expect(secretBackedService.decrypt(reencryptedV2)).toBe('TOTP_SECRET_V1');

    // Chặn trùng FIELD_ENCRYPTION_KEY với JWT_ACCESS_SECRET
    applyTestEnv({
      NODE_ENV: 'production',
      STORAGE_DRIVER: 's3',
      CACHE_DRIVER: 'redis',
      JWT_ACCESS_SECRET: oldJwtSecret,
      FIELD_ENCRYPTION_KEY: oldJwtSecret,
    });
    expect(() => new CoreConfigService()).toThrow(/FIELD_ENCRYPTION_KEY must not reuse/);

    // Chặn thiếu FIELD_ENCRYPTION_KEY ở production (khi SECRET_DRIVER=env)
    applyTestEnv({
      NODE_ENV: 'production',
      STORAGE_DRIVER: 's3',
      CACHE_DRIVER: 'redis',
      SECRET_DRIVER: 'env',
      FIELD_ENCRYPTION_KEY: '',
    });
    expect(() => new CoreConfigService()).toThrow(/FIELD_ENCRYPTION_KEY is required in production/);

    // Khôi phục test env mặc định
    applyTestEnv();
  });

  it('IAM Seeders: Đơn vị TP.HCM (1 chi nhánh, ID 1..10), 10 TK đặc quyền (!P@ssw0rd#, ID 1..10) & 1.000 TK thường (Abcd@454647#, ID 11..1010) đều @gmail.com, có firstName/lastName và tên thật', () => {
    expect(PRIVILEGED_DEFAULT_PASSWORD).toBe('!P@ssw0rd#');
    expect(REGULAR_USER_DEFAULT_PASSWORD).toBe('Abcd@454647#');

    // Chỉ có 1 chi nhánh ở TP.HCM (BRANCH_HCM, type = 2)
    const branches = HCMC_ORGANIZATION_UNITS.filter((u) => u.type === 2);
    expect(branches).toHaveLength(1);
    expect(branches[0]?.id).toBe(2);
    expect(branches[0]?.code).toBe('BRANCH_HCM');

    // Tất cả tài khoản đặc quyền đều dùng @gmail.com, có firstName/lastName và ID tuần tự 1..10
    expect(PRIVILEGED_ACCOUNTS.length).toBeGreaterThanOrEqual(10);
    for (let i = 0; i < PRIVILEGED_ACCOUNTS.length; i++) {
      const pUser = PRIVILEGED_ACCOUNTS[i]!;
      expect(pUser.id).toBe(i + 1);
      expect(pUser.email.endsWith('@gmail.com')).toBe(true);
      expect(pUser.firstName.length).toBeGreaterThan(0);
      expect(pUser.lastName.length).toBeGreaterThan(0);
    }

    // Sinh 1.000 người dùng ngẫu nhiên tên tiếng Việt thật, không có user1/user2, 100% @gmail.com, ID 11..1010
    const dataset = generateRealisticUsersDataset(1000);
    expect(dataset).toHaveLength(1000);
    const emails = new Set<string>();
    const usernames = new Set<string>();

    for (let i = 0; i < dataset.length; i++) {
      const u = dataset[i]!;
      expect(u.id).toBe(11 + i);
      expect(u.email.endsWith('@gmail.com')).toBe(true);
      expect(u.username).not.toMatch(/^user\d+$/i);
      expect(u.firstName.length).toBeGreaterThan(0);
      expect(u.lastName.length).toBeGreaterThan(0);
      expect(u.fullName.split(' ').length).toBeGreaterThanOrEqual(3);
      expect([1, 2, 3]).toContain(u.status);
      emails.add(u.email);
      usernames.add(u.username);
    }

    expect(emails.size).toBe(1000);
    expect(usernames.size).toBe(1000);
  });

  it('TotpService: sinh secret Base32, tạo otpauth URI, tạo & xác minh mã TOTP 6 số và Recovery Codes', () => {
    const secret = totpService.generateSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);

    const uri = totpService.buildOtpAuthUri({
      secret,
      accountName: 'admin@core.local',
      issuer: 'CoreApp',
    });
    expect(uri).toContain('otpauth://totp/CoreApp:admin%40core.local');
    expect(uri).toContain(`secret=${secret}`);

    const fixedTimestamp = 1_760_000_000_000;
    const code = totpService.generateCode(secret, fixedTimestamp);
    expect(code).toMatch(/^\d{6}$/);

    // Khớp tại đúng thời điểm và trong cửa sổ ±1 bước (30s)
    expect(totpService.verifyCode(secret, code, { timestampMs: fixedTimestamp })).toBe(true);
    expect(totpService.verifyCode(secret, code, { timestampMs: fixedTimestamp + 25_000 })).toBe(
      true,
    );
    // Quá cửa sổ thời gian (cách 5 phút) -> từ chối
    expect(totpService.verifyCode(secret, code, { timestampMs: fixedTimestamp + 300_000 })).toBe(
      false,
    );
    expect(totpService.verifyCode(secret, '000000', { timestampMs: fixedTimestamp })).toBe(false);

    const recoveryCodes = totpService.generateRecoveryCodes(8);
    expect(recoveryCodes).toHaveLength(8);
    for (const rc of recoveryCodes) {
      expect(rc).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    }
  });

  it('TokenService: ký và xác thực Access Token, Refresh Token, MFA Challenge Token và IUserIdentityResolver', async () => {
    applyTestEnv({
      JWT_ACCESS_SECRET: 'test-access-secret-key-2026',
      JWT_REFRESH_SECRET: 'test-refresh-secret-key-2026',
      JWT_ACCESS_EXPIRATION: '15m',
      JWT_REFRESH_EXPIRATION: '7d',
    });

    expect(parseDurationSeconds('15m', 60)).toBe(900);
    expect(parseDurationSeconds('2h', 60)).toBe(7200);
    expect(parseDurationSeconds('7d', 60)).toBe(604_800);

    const config = new CoreConfigService();
    const resolver: IUserIdentityResolver = {
      resolveIdentity: async (payload) => ({
        id: Number(payload.sub),
        email: 'resolved@core.local',
        ...(payload.sid ? { sessionId: Number(payload.sid) } : {}),
        roles: ['admin'],
        permissions: ['users.read', 'users.manage'],
      }),
    };

    const tokenService = new TokenService(config, undefined, resolver);

    const accessToken = await tokenService.signAccessToken({
      sub: 123,
      sid: 456,
      roles: ['admin'],
    });

    const verifiedAccess = await tokenService.verify(accessToken);
    expect(verifiedAccess).not.toBeNull();
    expect(verifiedAccess?.sub).toBe(123);
    expect(verifiedAccess?.sid).toBe(456);
    expect(verifiedAccess?.type).toBe('access');

    // Token bị sửa chữ ký -> từ chối
    expect(await tokenService.verify(`${accessToken}tampered`)).toBeNull();

    // Refresh token không được chấp nhận như Access token
    const refreshToken = await tokenService.signRefreshToken({
      sub: 123,
      sid: 456,
    });
    expect(await tokenService.verify(refreshToken)).toBeNull();
    const verifiedRefresh = await tokenService.verifyRefreshToken(refreshToken);
    expect(verifiedRefresh?.sub).toBe(123);
    expect(verifiedRefresh?.sid).toBe(456);

    // MFA Challenge token
    const mfaToken = await tokenService.signMfaChallengeToken({
      sub: 123,
      methods: ['TOTP', 'EMAIL_OTP'],
    });
    expect(await tokenService.verify(mfaToken)).toBeNull();
    const verifiedMfa = await tokenService.verifyMfaChallengeToken(mfaToken);
    expect(verifiedMfa?.sub).toBe(123);

    // Validate user qua IUserIdentityResolver
    const identity = await tokenService.validateUser(verifiedAccess!);
    expect(identity?.id).toBe(123);
    expect(identity?.email).toBe('resolved@core.local');
    expect(identity?.permissions).toContain('users.manage');
  });
});
