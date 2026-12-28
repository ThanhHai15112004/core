import type {
  DataGovernanceHookRegistry,
  IPersonalDataContributor,
  PersonalDataErasureModuleResult,
  PersonalDataErasureOptions,
} from '@packages/kernel/index.js';
import type { IFederatedIdentityPublicService } from '@modules/federated-identity/contracts/index.js';
import type { IIdentityProvisioningPublicService } from '@modules/identity-provisioning/contracts/index.js';
import type {
  INotificationDeliveryPublicService,
  NotificationRecipientContact,
} from '@modules/notification-delivery/contracts/index.js';
import type { INotificationsPublicService } from '@modules/notifications/contracts/index.js';
import type { IPrivilegedAccessPublicService } from '@modules/privileged-access/contracts/index.js';
import type { IUsersPublicService } from '@modules/users/contracts/index.js';

/** Loại dữ liệu chứa email, số điện thoại của tài khoản */
export const USER_PROFILE_DATA_TYPE = 'users.personal_profile';

type ErasureCounts = Partial<
  Pick<PersonalDataErasureModuleResult, 'erasedCount' | 'anonymizedCount' | 'retainedExceptions'>
>;

/** Khai báo cách xem và xóa một loại dữ liệu cá nhân; đang bị giữ vì pháp lý thì báo lỗi, không xóa */
function buildContributor(
  hookRegistry: DataGovernanceHookRegistry,
  source: {
    readonly moduleName: string;
    readonly dataTypeCode: string;
    readonly list: (userId: number) => Promise<Record<string, unknown>[]>;
    readonly erase: (opts: PersonalDataErasureOptions) => Promise<ErasureCounts>;
  },
): IPersonalDataContributor {
  const { moduleName, dataTypeCode } = source;
  return {
    contributorKey: dataTypeCode,
    moduleName,
    dataTypeCode,
    defaultClassification: 'CONFIDENTIAL',
    collectPersonalData: async (userId) => {
      const records = await source.list(userId);
      return {
        moduleName,
        dataTypeCode,
        classificationLevel: 'CONFIDENTIAL',
        recordCount: records.length,
        records,
      };
    },
    eraseOrAnonymizePersonalData: async (opts) => {
      await hookRegistry.getLegalHoldGuard()?.assertNotOnLegalHold({ userId: opts.subjectUserId });
      const counts = await source.erase(opts);
      return {
        moduleName,
        dataTypeCode,
        erasedCount: 0,
        anonymizedCount: 0,
        retainedExceptions: [],
        ...counts,
      };
    },
  };
}

/** Hồ sơ tài khoản có được giữ lại trong lần xóa này không (người duyệt loại ra hoặc bị giữ pháp lý) */
async function isUserProfileKept(
  hookRegistry: DataGovernanceHookRegistry,
  opts: PersonalDataErasureOptions,
): Promise<boolean> {
  if (opts.excludedDataTypeCodes?.includes(USER_PROFILE_DATA_TYPE)) return true;
  const hold = await hookRegistry
    .getLegalHoldGuard()
    ?.checkLegalHold({ dataTypeCode: USER_PROFILE_DATA_TYPE });
  return hold?.onHold ?? false;
}

/** Phần gửi thông báo: lượt gửi, địa chỉ bị chặn và thiết bị nhận thông báo đẩy */
export function buildNotificationDeliveryContributor(
  hookRegistry: DataGovernanceHookRegistry,
  delivery: INotificationDeliveryPublicService,
  usersService: IUsersPublicService | undefined,
): IPersonalDataContributor {
  const dataTypeCode = 'notification_delivery.recipient_data';

  /** Lấy email, số điện thoại đang có của tài khoản, kể cả tài khoản đã lưu trữ */
  const loadContact = async (userId: number): Promise<NotificationRecipientContact> => {
    const user = await usersService?.getProvisionedUserById?.(userId);
    return { userId, email: user?.email ?? null, phone: user?.phone ?? null };
  };

  return buildContributor(hookRegistry, {
    moduleName: 'notification-delivery',
    dataTypeCode,
    list: async (userId) => delivery.listPersonalDataOfRecipient(await loadContact(userId)),
    erase: async (opts) => {
      const contact = await loadContact(opts.subjectUserId);
      if (!(await isUserProfileKept(hookRegistry, opts))) {
        return delivery.erasePersonalDataOfRecipient(contact);
      }

      // Tài khoản còn dùng email, số điện thoại này thì vẫn phải chặn gửi như cũ
      const counts = await delivery.erasePersonalDataOfRecipient({
        ...contact,
        email: null,
        phone: null,
      });
      const keptRecords = await delivery.listPersonalDataOfRecipient(contact);
      if (keptRecords.length === 0) return counts;
      return {
        ...counts,
        retainedExceptions: [
          {
            moduleName: 'notification-delivery',
            dataTypeCode,
            reasonCode: 'ADDRESS_STILL_IN_USE',
            reason: 'Hồ sơ tài khoản được giữ lại nên địa chỉ đang bị chặn gửi cũng phải giữ.',
            retainedCount: keptRecords.length,
          },
        ],
      };
    },
  });
}

/** Phần thông báo trong app: hộp thư và các thông báo gửi riêng cho người đó */
export function buildInboxContributor(
  hookRegistry: DataGovernanceHookRegistry,
  notifications: INotificationsPublicService,
): IPersonalDataContributor {
  return buildContributor(hookRegistry, {
    moduleName: 'notifications',
    dataTypeCode: 'notifications.inbox',
    list: (userId) => notifications.listInboxDataOfUser(userId),
    erase: async (opts) => ({
      erasedCount: await notifications.eraseInboxDataOfUser(opts.subjectUserId),
    }),
  });
}

/** Phần đồng bộ tài khoản SCIM: liên kết tới tài khoản và nhật ký đồng bộ */
export function buildScimContributor(
  hookRegistry: DataGovernanceHookRegistry,
  scim: IIdentityProvisioningPublicService,
): IPersonalDataContributor {
  return buildContributor(hookRegistry, {
    moduleName: 'identity-provisioning',
    dataTypeCode: 'identity_provisioning.user_links',
    list: (userId) => scim.listPersonalDataOfUser(userId),
    erase: (opts) => scim.erasePersonalDataOfUser(opts.subjectUserId),
  });
}

/** Phần đăng nhập SSO: liên kết giữ email, họ tên ở nhà cung cấp */
export function buildSsoLinkContributor(
  hookRegistry: DataGovernanceHookRegistry,
  sso: IFederatedIdentityPublicService,
): IPersonalDataContributor {
  return buildContributor(hookRegistry, {
    moduleName: 'federated-identity',
    dataTypeCode: 'federated_identity.links',
    list: async (userId) => (await sso.listUserIdentities(userId)).map((link) => ({ ...link })),
    erase: async (opts) => ({ erasedCount: await sso.eraseUserIdentities(opts.subjectUserId) }),
  });
}

/** Phần quyền đặc biệt: bỏ tên, email chép vào dòng rà soát; cảnh báo bảo mật thì giữ và báo rõ */
export function buildAccessReviewContributor(
  hookRegistry: DataGovernanceHookRegistry,
  privilegedAccess: IPrivilegedAccessPublicService,
): IPersonalDataContributor {
  const moduleName = 'privileged-access';
  return buildContributor(hookRegistry, {
    moduleName,
    dataTypeCode: 'privileged_access.review_items',
    list: (userId) => privilegedAccess.listReviewItemsNamingUser(userId),
    erase: async (opts) => {
      const alertCount = await privilegedAccess.countUsageAlertsOfUser(opts.subjectUserId);
      const keptAlerts = {
        moduleName,
        dataTypeCode: 'privileged_access.usage_alerts',
        reasonCode: 'IMMUTABLE_AUDIT_OBLIGATION',
        reason: 'Cảnh báo dùng quyền đặc biệt là bằng chứng bảo mật nên phải giữ lại.',
        retainedCount: alertCount,
      };
      return {
        anonymizedCount: await privilegedAccess.anonymizeReviewItemsOfUser(opts.subjectUserId),
        retainedExceptions: alertCount > 0 ? [keptAlerts] : [],
      };
    },
  });
}
