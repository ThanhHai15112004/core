import type { IUsersPublicService } from '@modules/users/contracts/index.js';
import { PasswordHasherService } from '@packages/security/index.js';
import type { AuthVerificationCodeEntity } from '../../../src/modules/auth/entities/auth-verification-code.entity.js';
import type { AuthVerificationCodeRepository } from '../../../src/modules/auth/repositories/auth-verification-code.repository.js';
import { VerificationService } from '../../../src/modules/auth/services/verification.service.js';

/** Dựng dịch vụ xác minh với một tài khoản duy nhất và kho mã lưu trong bộ nhớ */
function createVerificationHarness() {
  const account = { id: 7, email: 'an@shop.example', phone: '0900000001' };
  const verified: string[] = [];
  const records: AuthVerificationCodeEntity[] = [];
  const sentCodes: string[] = [];
  const recordSentCode = async (message: { otpCode: string }) => {
    sentCodes.push(message.otpCode);
    return { delivered: true };
  };

  const usersPublicService = {
    findAuthUserById: async (id: number) => (id === account.id ? account : null),
    findAuthUserByIdentifier: async () => null,
    markEmailVerified: async () => void verified.push('EMAIL'),
    markPhoneVerified: async () => void verified.push('PHONE'),
  } as unknown as IUsersPublicService;
  const verificationRepo = {
    findLatestUnverified: async (userId: number, channel: number) =>
      records.find((r) => r.userId === userId && r.channel === channel && !r.verifiedAt) ?? null,
    findByCodeHash: async (codeHash: string) =>
      records.find((r) => r.codeHash.includes(codeHash) && !r.verifiedAt) ?? null,
    saveEntity: async (data: AuthVerificationCodeEntity) => {
      const saved = { ...data, id: data.id ?? records.length + 1 };
      const index = records.findIndex((r) => r.id === saved.id);
      if (index >= 0) records[index] = saved;
      else records.push(saved);
      return saved;
    },
  } as unknown as AuthVerificationCodeRepository;

  const service = new VerificationService(
    new PasswordHasherService(),
    usersPublicService,
    verificationRepo,
    undefined,
    undefined,
    { sendOtpEmail: recordSentCode } as never,
    { sendOtpSms: recordSentCode } as never,
  );
  return { service, account, verified, lastCode: () => sentCodes.at(-1)! };
}

describe('Xác minh email và số điện thoại', () => {
  it('mã gửi tới số khác không xác minh được số đang lưu của tài khoản', async () => {
    const { service, account, verified, lastCode } = createVerificationHarness();
    await service.sendPhoneOtp({ phone: '0999999999' }, { userId: account.id });

    await expect(
      service.confirmPhoneOtp({ phone: '0999999999', code: lastCode() }, account.id),
    ).rejects.toThrow('auth.invalidOrExpiredOtpCode');
    expect(verified).toEqual([]);
  });

  it('mã gửi tới đúng số đang lưu thì xác minh được', async () => {
    const { service, account, verified, lastCode } = createVerificationHarness();
    await service.sendPhoneOtp({}, { userId: account.id });

    await service.confirmPhoneOtp({ code: lastCode() }, account.id);
    expect(verified).toEqual(['PHONE']);
  });

  it('đổi email sau khi nhận mã thì mã cũ không xác minh được email mới', async () => {
    const { service, account, verified, lastCode } = createVerificationHarness();
    await service.sendEmailVerification({}, { userId: account.id });
    account.email = 'nguoi-khac@shop.example';

    await expect(
      service.confirmEmailVerification({ tokenOrCode: lastCode() }, account.id),
    ).rejects.toThrow('auth.invalidOrExpiredVerificationCode');
    expect(verified).toEqual([]);
  });

  it('mã email 6 số không kèm email hay tài khoản thì bị từ chối, để không dò được mã', async () => {
    const { service, account, verified, lastCode } = createVerificationHarness();
    await service.sendEmailVerification({}, { userId: account.id });

    await expect(service.confirmEmailVerification({ tokenOrCode: lastCode() })).rejects.toThrow(
      'auth.invalidOrExpiredVerificationCode',
    );
    await service.confirmEmailVerification({ tokenOrCode: lastCode() }, account.id);
    expect(verified).toEqual(['EMAIL']);
  });
});
