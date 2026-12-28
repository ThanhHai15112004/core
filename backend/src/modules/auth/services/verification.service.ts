import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  BadRequestAppException,
  ForbiddenAppException,
  SettingRegistryService,
  UnauthorizedAppException,
  defaultSettingRegistry,
  maskEmail as sharedMaskEmail,
  maskPhone as sharedMaskPhone,
} from '@packages/kernel/index.js';
import { PasswordHasherService } from '@packages/security/index.js';
import {
  type IUsersPublicService,
  USERS_PUBLIC_SERVICE,
  normalizePhoneNumber,
} from '@modules/users/contracts/index.js';
import {
  AUTH_EMAIL_NOTIFICATION_ADAPTER,
  AUTH_SMS_OTP_PROVIDER,
  type IEmailNotificationAdapter,
  type ISmsOtpProvider,
  SecuritySettingsService,
  canShowDevSecrets,
  createDefaultEmailNotificationAdapter,
  createDefaultSmsOtpProvider,
} from '@modules/credentials/index.js';
import {
  type AuthVerificationCodeEntity,
  VERIFICATION_CHANNEL,
  VERIFICATION_PURPOSE,
  type VerificationChannelCode,
  type VerificationPurposeCode,
} from '../entities/auth-verification-code.entity.js';
import { AuthVerificationCodeRepository } from '../repositories/auth-verification-code.repository.js';
import type {
  ConfirmEmailVerificationRequest,
  ConfirmPhoneOtpVerificationRequest,
  SendEmailVerificationRequest,
  SendPhoneOtpVerificationRequest,
} from '../requests/auth.requests.js';
import type {
  VerificationConfirmResponse,
  VerificationSendResponse,
} from '../responses/auth.response.js';
import {
  DEFAULT_OTP_COOLDOWN_SECONDS,
  DEFAULT_OTP_MAX_ATTEMPTS,
  DEFAULT_OTP_MAX_SENDS,
  EMAIL_VERIFICATION_TTL_SECONDS,
  PHONE_OTP_TTL_SECONDS,
} from '../enum/auth.enum.js';

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);
  private readonly emailAdapter: IEmailNotificationAdapter;
  private readonly smsProvider: ISmsOtpProvider;
  private readonly settingRegistry: SettingRegistryService;

  constructor(
    private readonly passwordHasher: PasswordHasherService,
    @Inject(USERS_PUBLIC_SERVICE)
    private readonly usersPublicService: IUsersPublicService,
    private readonly verificationRepo: AuthVerificationCodeRepository,
    @Optional() private readonly securitySettingsService?: SecuritySettingsService,
    @Optional() private readonly configService?: CoreConfigService,
    @Optional()
    @Inject(AUTH_EMAIL_NOTIFICATION_ADAPTER)
    emailAdapter?: IEmailNotificationAdapter,
    @Optional()
    @Inject(AUTH_SMS_OTP_PROVIDER)
    smsProvider?: ISmsOtpProvider,
    @Optional() settingRegistry?: SettingRegistryService,
  ) {
    this.emailAdapter = emailAdapter ?? createDefaultEmailNotificationAdapter();
    this.smsProvider = smsProvider ?? createDefaultSmsOtpProvider();
    this.settingRegistry = settingRegistry ?? defaultSettingRegistry;
  }

  /** Lấy thời hạn của mã xác minh email theo cấu hình, ít nhất 60 giây */
  private getEmailVerificationTtlSeconds(): number {
    return Math.max(
      60,
      this.settingRegistry.getNumber(
        'security.verification.email_ttl_seconds',
        undefined,
        EMAIL_VERIFICATION_TTL_SECONDS,
      ),
    );
  }

  /** Lấy thời hạn của mã OTP gửi qua điện thoại theo cấu hình, ít nhất 30 giây */
  private getPhoneOtpTtlSeconds(): number {
    return Math.max(
      30,
      this.settingRegistry.getNumber(
        'security.verification.phone_otp_ttl_seconds',
        undefined,
        PHONE_OTP_TTL_SECONDS,
      ),
    );
  }

  /** Gửi link hoặc mã xác minh Email có thời hạn (Mục 3.2.6 & 3.5.1) */
  public async sendEmailVerification(
    dto: SendEmailVerificationRequest,
    options: { userId?: number | undefined; ipAddress?: string | null | undefined } = {},
  ): Promise<VerificationSendResponse> {
    const user = await this.resolveTargetUser(options.userId, dto.email);
    if (!user || !user.email) {
      throw new BadRequestAppException('auth.emailNotFoundForVerification');
    }

    const policy = await this.getOtpPolicy();
    const existing = await this.findLatestUnverified(
      user.id,
      VERIFICATION_CHANNEL.EMAIL,
      VERIFICATION_PURPOSE.VERIFY_EMAIL,
    );

    const now = new Date();
    let sendCount = 1;

    if (existing && existing.expiresAt.getTime() > now.getTime()) {
      const elapsedSec = (now.getTime() - existing.lastSentAt.getTime()) / 1000;
      if (policy.cooldownSeconds > 0 && elapsedSec < policy.cooldownSeconds) {
        throw new BadRequestAppException('auth.otpCooldownActive', [
          { retryAfterSeconds: Math.ceil(policy.cooldownSeconds - elapsedSec) },
        ]);
      }
      if (existing.sendCount >= policy.maxSends) {
        throw new ForbiddenAppException('auth.otpSendLimitExceeded', [
          { sendCount: existing.sendCount, maxSends: policy.maxSends },
        ]);
      }
      sendCount = existing.sendCount + 1;
    }

    const emailTtlSeconds = this.getEmailVerificationTtlSeconds();
    const otpCode = this.passwordHasher.generateNumericOtp(6);
    const linkToken = this.passwordHasher.generateRandomToken(24);
    const combinedHash = `${this.passwordHasher.sha256(otpCode)}:${this.passwordHasher.sha256(linkToken)}`;
    const expiresAt = new Date(now.getTime() + emailTtlSeconds * 1000);

    await this.saveVerificationRecord(existing, {
      userId: user.id,
      channel: VERIFICATION_CHANNEL.EMAIL,
      purpose: VERIFICATION_PURPOSE.VERIFY_EMAIL,
      target: user.email.toLowerCase(),
      codeHash: combinedHash,
      attemptCount: 0,
      maxAttempts: policy.maxAttempts,
      sendCount,
      maxSends: policy.maxSends,
      lastSentAt: now,
      expiresAt,
      verifiedAt: null,
      requestedIp: options.ipAddress ?? null,
    });

    await this.emailAdapter.sendOtpEmail({
      userId: user.id,
      email: user.email,
      otpCode,
      expiresInSeconds: emailTtlSeconds,
      purpose: 'EMAIL_VERIFICATION',
      verificationToken: linkToken,
    });

    const maskedTarget = this.maskEmail(user.email);
    this.logger.log(`Issued email verification for user ${user.id} (${maskedTarget})`);

    return {
      sent: true,
      channel: 'EMAIL',
      maskedTarget,
      expiresInSeconds: emailTtlSeconds,
      sendCount,
      maxSends: policy.maxSends,
      cooldownSeconds: policy.cooldownSeconds,
      ...(canShowDevSecrets(this.configService)
        ? {
            devVerificationCode: otpCode,
            devVerificationToken: linkToken,
          }
        : {}),
    };
  }

  /** Xác nhận Email bằng link token hoặc mã xác minh 6 số (Mục 3.2.6) */
  public async confirmEmailVerification(
    dto: ConfirmEmailVerificationRequest,
    authenticatedUserId?: number,
  ): Promise<VerificationConfirmResponse> {
    const candidateHash = this.passwordHasher.sha256(dto.tokenOrCode.trim());
    let record: AuthVerificationCodeEntity | null = null;

    if (authenticatedUserId || dto.email) {
      const user = await this.resolveTargetUser(authenticatedUserId, dto.email);
      if (user) {
        record = await this.findLatestUnverified(
          user.id,
          VERIFICATION_CHANNEL.EMAIL,
          VERIFICATION_PURPOSE.VERIFY_EMAIL,
        );
      }
    }

    // Mã 6 số dễ đoán nên phải biết của ai; chỉ link dài mới được tìm mà không cần tài khoản
    const isSixDigitCode = /^\d{6}$/.test(dto.tokenOrCode.trim());
    if (!record && !isSixDigitCode) {
      record = await this.findByCandidateHash(candidateHash, VERIFICATION_CHANNEL.EMAIL);
    }

    if (!record || record.verifiedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestAppException('auth.invalidOrExpiredVerificationCode');
    }

    // Mã gửi tới email cũ không chứng minh được email đang lưu
    const owner = await this.resolveTargetUser(Number(record.userId));
    if (owner?.email.toLowerCase() !== record.target) {
      throw new BadRequestAppException('auth.invalidOrExpiredVerificationCode');
    }

    if (record.attemptCount >= record.maxAttempts) {
      throw new ForbiddenAppException('auth.otpMaxAttemptsExceeded', [
        { attemptCount: record.attemptCount, maxAttempts: record.maxAttempts },
      ]);
    }

    const validHashes = record.codeHash.split(':');
    if (!validHashes.includes(candidateHash)) {
      record.attemptCount += 1;
      if (record.attemptCount >= record.maxAttempts) {
        record.expiresAt = new Date(0);
        await this.saveVerificationRecord(record, record);
        throw new ForbiddenAppException('auth.otpMaxAttemptsExceeded', [
          { attemptCount: record.attemptCount, maxAttempts: record.maxAttempts },
        ]);
      }
      await this.saveVerificationRecord(record, record);
      throw new BadRequestAppException('auth.invalidOrExpiredVerificationCode');
    }

    const verifiedAt = new Date();
    record.verifiedAt = verifiedAt;
    await this.saveVerificationRecord(record, record);
    await this.usersPublicService.markEmailVerified(Number(record.userId));

    return {
      verified: true,
      channel: 'EMAIL',
      userId: Number(record.userId),
      verifiedAt: verifiedAt.toISOString(),
    };
  }

  /** Gửi mã OTP xác minh SĐT có giới hạn số lần gửi và thời gian chờ (Mục 3.2.7) */
  public async sendPhoneOtp(
    dto: SendPhoneOtpVerificationRequest,
    options: { userId?: number | undefined; ipAddress?: string | null | undefined } = {},
  ): Promise<VerificationSendResponse> {
    const normalizedPhone = normalizePhoneNumber(dto.phone);
    const user = await this.resolveTargetUser(options.userId, normalizedPhone ?? dto.phone);
    const targetPhone = normalizedPhone ?? normalizePhoneNumber(user?.phone);

    if (!user || !targetPhone) {
      throw new BadRequestAppException('auth.phoneNotFoundForVerification');
    }

    const policy = await this.getOtpPolicy();
    const existing = await this.findLatestUnverified(
      user.id,
      VERIFICATION_CHANNEL.PHONE_OTP,
      VERIFICATION_PURPOSE.VERIFY_PHONE,
    );

    const now = new Date();
    let sendCount = 1;

    if (existing) {
      const elapsedSec = (now.getTime() - existing.lastSentAt.getTime()) / 1000;
      if (policy.cooldownSeconds > 0 && elapsedSec < policy.cooldownSeconds) {
        throw new BadRequestAppException('auth.otpCooldownActive', [
          { retryAfterSeconds: Math.ceil(policy.cooldownSeconds - elapsedSec) },
        ]);
      }
      if (existing.sendCount >= policy.maxSends) {
        throw new ForbiddenAppException('auth.otpSendLimitExceeded', [
          { sendCount: existing.sendCount, maxSends: policy.maxSends },
        ]);
      }
      sendCount = existing.sendCount + 1;
    }

    const phoneOtpTtlSeconds = this.getPhoneOtpTtlSeconds();
    const otpCode = this.passwordHasher.generateNumericOtp(6);
    const codeHash = this.passwordHasher.sha256(otpCode);
    const expiresAt = new Date(now.getTime() + phoneOtpTtlSeconds * 1000);

    await this.saveVerificationRecord(existing, {
      userId: user.id,
      channel: VERIFICATION_CHANNEL.PHONE_OTP,
      purpose: VERIFICATION_PURPOSE.VERIFY_PHONE,
      target: targetPhone,
      codeHash,
      attemptCount: 0,
      maxAttempts: policy.maxAttempts,
      sendCount,
      maxSends: policy.maxSends,
      lastSentAt: now,
      expiresAt,
      verifiedAt: null,
      requestedIp: options.ipAddress ?? null,
    });

    await this.smsProvider.sendOtpSms({
      userId: user.id,
      phone: targetPhone,
      otpCode,
      expiresInSeconds: phoneOtpTtlSeconds,
      purpose: 'PHONE_VERIFICATION',
    });

    const maskedTarget = this.maskPhone(targetPhone);
    this.logger.log(`Issued Phone OTP for user ${user.id} (${maskedTarget})`);

    return {
      sent: true,
      channel: 'PHONE_OTP',
      maskedTarget,
      expiresInSeconds: phoneOtpTtlSeconds,
      sendCount,
      maxSends: policy.maxSends,
      cooldownSeconds: policy.cooldownSeconds,
      ...(canShowDevSecrets(this.configService) ? { devVerificationCode: otpCode } : {}),
    };
  }

  /** Xác minh SĐT bằng mã OTP 6 số có giới hạn số lần nhập sai (Mục 3.2.7) */
  public async confirmPhoneOtp(
    dto: ConfirmPhoneOtpVerificationRequest,
    authenticatedUserId?: number,
  ): Promise<VerificationConfirmResponse> {
    const normalizedPhone = normalizePhoneNumber(dto.phone);
    const user = await this.resolveTargetUser(authenticatedUserId, normalizedPhone ?? dto.phone);
    if (!user) {
      throw new UnauthorizedAppException('auth.userNotFound');
    }

    const record = await this.findLatestUnverified(
      user.id,
      VERIFICATION_CHANNEL.PHONE_OTP,
      VERIFICATION_PURPOSE.VERIFY_PHONE,
    );

    if (!record || record.verifiedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestAppException('auth.invalidOrExpiredOtpCode');
    }

    // Mã gửi tới số khác không chứng minh được số đang lưu
    if (normalizePhoneNumber(user.phone) !== record.target) {
      throw new BadRequestAppException('auth.invalidOrExpiredOtpCode');
    }

    if (record.attemptCount >= record.maxAttempts) {
      throw new ForbiddenAppException('auth.otpMaxAttemptsExceeded', [
        { attemptCount: record.attemptCount, maxAttempts: record.maxAttempts },
      ]);
    }

    const candidateHash = this.passwordHasher.sha256(dto.code.trim());
    if (!this.passwordHasher.safeEqualHex(record.codeHash, candidateHash)) {
      record.attemptCount += 1;
      if (record.attemptCount >= record.maxAttempts) {
        record.expiresAt = new Date(0);
        await this.saveVerificationRecord(record, record);
        throw new ForbiddenAppException('auth.otpMaxAttemptsExceeded', [
          { attemptCount: record.attemptCount, maxAttempts: record.maxAttempts },
        ]);
      }
      await this.saveVerificationRecord(record, record);
      throw new BadRequestAppException('auth.invalidOrExpiredOtpCode');
    }

    const verifiedAt = new Date();
    record.verifiedAt = verifiedAt;
    await this.saveVerificationRecord(record, record);
    await this.usersPublicService.markPhoneVerified(user.id);

    return {
      verified: true,
      channel: 'PHONE_OTP',
      userId: user.id,
      verifiedAt: verifiedAt.toISOString(),
    };
  }

  /** Tìm người cần xác minh theo ID, không thấy thì tìm theo email, tên đăng nhập hoặc số điện thoại */
  private async resolveTargetUser(
    userId?: number,
    identifier?: string | null,
  ): Promise<{ id: number; email: string; phone: string | null } | null> {
    if (userId) {
      const byId = await this.usersPublicService.findAuthUserById(userId);
      if (byId) {
        return { id: byId.id, email: byId.email, phone: byId.phone };
      }
    }
    if (identifier && identifier.trim()) {
      const byIdent = await this.usersPublicService.findAuthUserByIdentifier(identifier.trim());
      if (byIdent) {
        return { id: byIdent.id, email: byIdent.email, phone: byIdent.phone };
      }
    }
    return null;
  }

  /** Lấy giới hạn OTP từ cài đặt bảo mật: số lần gửi, số lần nhập sai và thời gian chờ gửi lại */
  private async getOtpPolicy(): Promise<{
    maxSends: number;
    maxAttempts: number;
    cooldownSeconds: number;
  }> {
    const settings = await this.securitySettingsService?.getSettings();
    return {
      maxSends: settings?.otpMaxSendCount ?? DEFAULT_OTP_MAX_SENDS,
      maxAttempts: settings?.otpMaxAttempts ?? DEFAULT_OTP_MAX_ATTEMPTS,
      cooldownSeconds: settings?.otpCooldownSeconds ?? DEFAULT_OTP_COOLDOWN_SECONDS,
    };
  }

  /** Lấy mã xác minh mới nhất chưa dùng của người dùng theo kênh gửi và mục đích */
  private async findLatestUnverified(
    userId: number,
    channel: VerificationChannelCode,
    purpose: VerificationPurposeCode,
  ): Promise<AuthVerificationCodeEntity | null> {
    if (!this.verificationRepo) {
      throw new Error('AuthVerificationCodeRepository is not initialized');
    }
    return await this.verificationRepo.findLatestUnverified(userId, channel, purpose);
  }

  /** Tìm mã xác minh chưa dùng theo mã băm và kênh gửi */
  private async findByCandidateHash(
    candidateHash: string,
    channel: VerificationChannelCode,
  ): Promise<AuthVerificationCodeEntity | null> {
    if (!this.verificationRepo) {
      throw new Error('AuthVerificationCodeRepository is not initialized');
    }
    return await this.verificationRepo.findByCodeHash(candidateHash, channel);
  }

  /** Lưu mã xác minh: tạo mới hoặc cập nhật bản cũ, trường nào không truyền thì giữ giá trị cũ */
  private async saveVerificationRecord(
    existing: AuthVerificationCodeEntity | null,
    data: Partial<AuthVerificationCodeEntity>,
  ): Promise<AuthVerificationCodeEntity> {
    if (!this.verificationRepo) {
      throw new Error('AuthVerificationCodeRepository is not initialized');
    }
    const now = new Date();
    const payload: Partial<AuthVerificationCodeEntity> = {
      ...(existing?.id ? { id: existing.id } : {}),
      userId: Number(data.userId ?? existing?.userId ?? 0),
      channel: data.channel ?? existing?.channel ?? VERIFICATION_CHANNEL.EMAIL,
      purpose: data.purpose ?? existing?.purpose ?? VERIFICATION_PURPOSE.VERIFY_EMAIL,
      target: data.target ?? existing?.target ?? '',
      codeHash: data.codeHash ?? existing?.codeHash ?? '',
      attemptCount: data.attemptCount ?? existing?.attemptCount ?? 0,
      maxAttempts: data.maxAttempts ?? existing?.maxAttempts ?? DEFAULT_OTP_MAX_ATTEMPTS,
      sendCount: data.sendCount ?? existing?.sendCount ?? 1,
      maxSends: data.maxSends ?? existing?.maxSends ?? DEFAULT_OTP_MAX_SENDS,
      lastSentAt: data.lastSentAt ?? existing?.lastSentAt ?? now,
      expiresAt: data.expiresAt ?? existing?.expiresAt ?? now,
      verifiedAt: data.verifiedAt !== undefined ? data.verifiedAt : (existing?.verifiedAt ?? null),
      requestedIp:
        data.requestedIp !== undefined ? data.requestedIp : (existing?.requestedIp ?? null),
    };
    return await this.verificationRepo.saveEntity(payload);
  }

  /** Che bớt email để hiển thị, chỉ giữ 2 ký tự đầu và tên miền */
  public maskEmail(email: string): string {
    return sharedMaskEmail(email);
  }

  /** Che bớt số điện thoại để hiển thị, chỉ giữ 3 số đầu và 3 số cuối */
  public maskPhone(phone: string): string {
    return sharedMaskPhone(phone);
  }
}
