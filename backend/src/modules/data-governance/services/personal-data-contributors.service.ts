import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  DataGovernanceHookRegistry,
  defaultDataGovernanceHookRegistry,
  type PersonalDataErasureModuleResult,
  type PersonalDataModuleSection,
  type RetentionPolicyExecutionInput,
  type RetentionPolicyExecutionResult,
} from '@packages/kernel/index.js';
import { AUDIT_PUBLIC_SERVICE, type IAuditPublicService } from '@modules/audit/contracts/index.js';
import {
  CUSTOM_FIELDS_PUBLIC_SERVICE,
  type ICustomFieldsPublicService,
} from '@modules/custom-fields/contracts/index.js';
import {
  EXPORTS_PUBLIC_SERVICE,
  type IExportsPublicService,
} from '@modules/exports/contracts/index.js';
import {
  FEDERATED_IDENTITY_PUBLIC_SERVICE,
  type IFederatedIdentityPublicService,
} from '@modules/federated-identity/contracts/index.js';
import { FILES_PUBLIC_SERVICE, type IFilesPublicService } from '@modules/files/contracts/index.js';
import {
  IDENTITY_PROVISIONING_PUBLIC_SERVICE,
  type IIdentityProvisioningPublicService,
} from '@modules/identity-provisioning/contracts/index.js';
import {
  type INotificationDeliveryPublicService,
  NOTIFICATION_DELIVERY_PUBLIC_SERVICE,
} from '@modules/notification-delivery/contracts/index.js';
import {
  type INotificationsPublicService,
  NOTIFICATIONS_PUBLIC_SERVICE,
} from '@modules/notifications/contracts/index.js';
import {
  type IPrivilegedAccessPublicService,
  PRIVILEGED_ACCESS_PUBLIC_SERVICE,
} from '@modules/privileged-access/contracts/index.js';
import {
  SESSIONS_PUBLIC_SERVICE,
  type ISessionsPublicService,
} from '@modules/sessions/contracts/index.js';
import { USERS_PUBLIC_SERVICE, type IUsersPublicService } from '@modules/users/contracts/index.js';
import {
  buildAccessReviewContributor,
  buildInboxContributor,
  buildNotificationDeliveryContributor,
  buildScimContributor,
  buildSsoLinkContributor,
} from '../helpers/linked-data-contributors.helper.js';
import { ConsentManagementService } from './consent-management.service.js';

/** Mã loại đối tượng mà module users dùng khi lưu trường tùy chỉnh của người dùng */
const USER_CUSTOM_FIELD_ENTITY = 'users.user';

@Injectable()
export class PersonalDataContributorsService {
  private readonly hookRegistry: DataGovernanceHookRegistry;

  constructor(
    private readonly consentService: ConsentManagementService,
    @Optional()
    @Inject(USERS_PUBLIC_SERVICE)
    private readonly usersService?: IUsersPublicService,
    @Optional()
    @Inject(SESSIONS_PUBLIC_SERVICE)
    private readonly sessionsService?: ISessionsPublicService,
    @Optional()
    @Inject(AUDIT_PUBLIC_SERVICE)
    private readonly auditService?: IAuditPublicService,
    @Optional()
    @Inject(CUSTOM_FIELDS_PUBLIC_SERVICE)
    private readonly customFieldsService?: ICustomFieldsPublicService,
    @Optional()
    @Inject(EXPORTS_PUBLIC_SERVICE)
    private readonly exportsService?: IExportsPublicService,
    @Optional() hookRegistry?: DataGovernanceHookRegistry,
    @Optional()
    @Inject(FILES_PUBLIC_SERVICE)
    private readonly filesService?: IFilesPublicService,
    @Optional()
    @Inject(NOTIFICATION_DELIVERY_PUBLIC_SERVICE)
    private readonly notificationDelivery?: INotificationDeliveryPublicService,
    @Optional()
    @Inject(IDENTITY_PROVISIONING_PUBLIC_SERVICE)
    private readonly identityProvisioning?: IIdentityProvisioningPublicService,
    @Optional()
    @Inject(FEDERATED_IDENTITY_PUBLIC_SERVICE)
    private readonly federatedIdentity?: IFederatedIdentityPublicService,
    @Optional()
    @Inject(PRIVILEGED_ACCESS_PUBLIC_SERVICE)
    private readonly privilegedAccess?: IPrivilegedAccessPublicService,
    @Optional()
    @Inject(NOTIFICATIONS_PUBLIC_SERVICE)
    private readonly notifications?: INotificationsPublicService,
  ) {
    this.hookRegistry = hookRegistry ?? defaultDataGovernanceHookRegistry;
  }

  /** Các nơi phải xóa trước hồ sơ người dùng, khi email và số điện thoại thật vẫn còn */
  private registerContributorsBeforeUserProfile(): void {
    // Cần email, số điện thoại thật để tìm trong danh sách chặn gửi
    if (this.notificationDelivery) {
      this.hookRegistry.registerPersonalDataContributor(
        buildNotificationDeliveryContributor(
          this.hookRegistry,
          this.notificationDelivery,
          this.usersService,
        ),
      );
    }
    // Cắt liên kết trước, để hệ thống ngoài không ghi lại tên thật lên hồ sơ vừa xóa
    if (this.identityProvisioning) {
      this.hookRegistry.registerPersonalDataContributor(
        buildScimContributor(this.hookRegistry, this.identityProvisioning),
      );
    }
  }

  /** Các nơi phải xóa sau hồ sơ người dùng, để không chép lại được tên và email thật từ hồ sơ */
  private registerContributorsAfterUserProfile(): void {
    if (this.federatedIdentity) {
      this.hookRegistry.registerPersonalDataContributor(
        buildSsoLinkContributor(this.hookRegistry, this.federatedIdentity),
      );
    }
    if (this.privilegedAccess) {
      this.hookRegistry.registerPersonalDataContributor(
        buildAccessReviewContributor(this.hookRegistry, this.privilegedAccess),
      );
    }
    if (this.notifications) {
      this.hookRegistry.registerPersonalDataContributor(
        buildInboxContributor(this.hookRegistry, this.notifications),
      );
    }
  }

  /** Đăng ký cách từng module cung cấp, xóa dữ liệu cá nhân và dọn dữ liệu quá thời hạn lưu */
  public registerBuiltinContributorsAndRetention(): void {
    this.hookRegistry.registerPersonalDataContributor(this.consentService);
    this.hookRegistry.registerRetentionExecutor(this.consentService);

    // Yêu cầu xóa chạy theo đúng thứ tự đăng ký dưới đây
    this.registerContributorsBeforeUserProfile();

    if (this.usersService) {
      const usersSvc = this.usersService;
      this.hookRegistry.registerPersonalDataContributor({
        contributorKey: 'users.personal_profile',
        moduleName: 'users',
        dataTypeCode: 'users.personal_profile',
        defaultClassification: 'CONFIDENTIAL',
        collectPersonalData: async (subjectUserId: number): Promise<PersonalDataModuleSection> => {
          const identity = await usersSvc.findAuthUserById(subjectUserId);
          const records: Record<string, unknown>[] = identity
            ? [
                {
                  id: identity.id,
                  username: identity.username,
                  email: identity.email,
                  phone: identity.phone,
                  firstName: identity.firstName,
                  lastName: identity.lastName,
                  fullName: identity.fullName,
                  statusName: identity.statusName,
                  preferredLocale: identity.preferredLocale ?? null,
                  preferredTimezone: identity.preferredTimezone ?? null,
                  roles: identity.roles,
                  organizationUnitIds: identity.organizationUnitIds,
                  profile: identity.profile ?? null,
                },
              ]
            : [];
          return {
            moduleName: 'users',
            dataTypeCode: 'users.personal_profile',
            classificationLevel: 'CONFIDENTIAL',
            recordCount: records.length,
            records,
          };
        },
        eraseOrAnonymizePersonalData: async (opts): Promise<PersonalDataErasureModuleResult> => {
          if (usersSvc.anonymizePersonalData) {
            const res = await usersSvc.anonymizePersonalData(
              opts.subjectUserId,
              opts.reason ?? `DSAR Erasure ${opts.requestCode}`,
              opts.actorUserId ?? undefined,
            );
            return {
              moduleName: 'users',
              dataTypeCode: 'users.personal_profile',
              erasedCount: 0,
              anonymizedCount: res.anonymized ? 1 : 0,
              retainedExceptions: [],
            };
          }
          if (usersSvc.deactivateProvisionedUser) {
            await usersSvc.deactivateProvisionedUser(
              opts.subjectUserId,
              opts.reason ?? `DSAR Erasure ${opts.requestCode}`,
              opts.actorUserId ?? undefined,
            );
            return {
              moduleName: 'users',
              dataTypeCode: 'users.personal_profile',
              erasedCount: 0,
              anonymizedCount: 1,
              retainedExceptions: [],
            };
          }
          return {
            moduleName: 'users',
            dataTypeCode: 'users.personal_profile',
            erasedCount: 0,
            anonymizedCount: 0,
            retainedExceptions: [],
          };
        },
      });
    }

    this.registerContributorsAfterUserProfile();

    if (this.sessionsService) {
      const sessionsSvc = this.sessionsService;
      this.hookRegistry.registerPersonalDataContributor({
        contributorKey: 'sessions.auth_activity',
        moduleName: 'sessions',
        dataTypeCode: 'auth.sessions',
        defaultClassification: 'CONFIDENTIAL',
        collectPersonalData: async (subjectUserId: number): Promise<PersonalDataModuleSection> => {
          const [activeSessions, loginHistory] = await Promise.all([
            sessionsSvc.listUserSessions(subjectUserId).catch(() => []),
            sessionsSvc.listUserLoginHistory(subjectUserId, 50).catch(() => []),
          ]);
          const records: Record<string, unknown>[] = [
            ...activeSessions.map((s) => ({ kind: 'active_session', ...s })),
            ...loginHistory.map((h) => ({ kind: 'login_history', ...h })),
          ];
          return {
            moduleName: 'sessions',
            dataTypeCode: 'auth.sessions',
            classificationLevel: 'CONFIDENTIAL',
            recordCount: records.length,
            records,
          };
        },
        eraseOrAnonymizePersonalData: async (opts): Promise<PersonalDataErasureModuleResult> => {
          // Đăng xuất trước, vì việc đăng xuất cũng ghi thêm một dòng có IP và thiết bị
          const revoked = await sessionsSvc.revokeAllUserSessions(
            opts.subjectUserId,
            `DSAR Erasure (${opts.requestCode})`,
          );
          const anonymizedCount = await sessionsSvc.clearLoginTraces(opts.subjectUserId);
          return {
            moduleName: 'sessions',
            dataTypeCode: 'auth.sessions',
            erasedCount: revoked,
            anonymizedCount,
            retainedExceptions: [],
          };
        },
      });
    }

    if (this.customFieldsService) {
      const cfSvc = this.customFieldsService;
      this.hookRegistry.registerPersonalDataContributor({
        contributorKey: 'custom-fields.user_values',
        moduleName: 'custom-fields',
        dataTypeCode: 'custom_fields.user_values',
        defaultClassification: 'CONFIDENTIAL',
        collectPersonalData: async (subjectUserId: number): Promise<PersonalDataModuleSection> => {
          const values = await cfSvc
            .getRecordValuesForApi(USER_CUSTOM_FIELD_ENTITY, subjectUserId, {
              viewMode: 'detail',
              actor: { permissions: ['*'] },
              storedOnly: true,
            })
            .catch(() => ({}));
          const hasValues = Object.keys(values).length > 0;
          return {
            moduleName: 'custom-fields',
            dataTypeCode: 'custom_fields.user_values',
            classificationLevel: 'CONFIDENTIAL',
            recordCount: hasValues ? 1 : 0,
            records: hasValues ? [values] : [],
          };
        },
        eraseOrAnonymizePersonalData: async (opts): Promise<PersonalDataErasureModuleResult> => {
          await this.hookRegistry
            .getLegalHoldGuard()
            ?.assertNotOnLegalHold({ userId: opts.subjectUserId });
          const erasedCount = await cfSvc.deleteRecordValues(
            USER_CUSTOM_FIELD_ENTITY,
            opts.subjectUserId,
          );
          return {
            moduleName: 'custom-fields',
            dataTypeCode: 'custom_fields.user_values',
            erasedCount,
            anonymizedCount: 0,
            retainedExceptions: [],
          };
        },
      });
    }

    if (this.auditService) {
      const auditSvc = this.auditService;
      this.hookRegistry.registerPersonalDataContributor({
        contributorKey: 'audit.logs',
        moduleName: 'audit',
        dataTypeCode: 'audit.logs',
        defaultClassification: 'RESTRICTED',
        collectPersonalData: async (subjectUserId: number): Promise<PersonalDataModuleSection> => {
          const page = await auditSvc
            .listAuditLogs({
              actorUserId: subjectUserId,
              page: 1,
              limit: 50,
            } as Parameters<IAuditPublicService['listAuditLogs']>[0])
            .catch(() => ({ data: [], meta: { total: 0 } }));
          const records = page.data.map((item) => ({
            id: item.id,
            module: item.module,
            feature: item.feature,
            action: item.action,
            resourceType: item.resourceType,
            resourceId: item.resourceId,
            ipAddress: item.ipAddress,
            createdAt: item.createdAt,
          }));
          return {
            moduleName: 'audit',
            dataTypeCode: 'audit.logs',
            classificationLevel: 'RESTRICTED',
            recordCount: records.length,
            records,
          };
        },
        eraseOrAnonymizePersonalData: async (opts): Promise<PersonalDataErasureModuleResult> => {
          const page = await auditSvc
            .listAuditLogs({
              actorUserId: opts.subjectUserId,
              page: 1,
              limit: 1,
            } as Parameters<IAuditPublicService['listAuditLogs']>[0])
            .catch(() => ({ data: [], meta: { totalItems: 0 } }));
          const totalCount = page.meta.totalItems ?? page.data.length;
          return {
            moduleName: 'audit',
            dataTypeCode: 'audit.logs',
            erasedCount: 0,
            anonymizedCount: 0,
            retainedExceptions:
              totalCount > 0
                ? [
                    {
                      moduleName: 'audit',
                      dataTypeCode: 'audit.logs',
                      reasonCode: 'IMMUTABLE_AUDIT_OBLIGATION',
                      reason:
                        'Nhật ký kiểm toán bảo mật bất biến (Audit Log) bắt buộc lưu giữ theo nghĩa vụ pháp lý và an toàn thông tin.',
                      retainedCount: totalCount,
                    },
                  ]
                : [],
          };
        },
      });
    }

    if (this.exportsService) {
      const exportsSvc = this.exportsService;
      this.hookRegistry.registerPersonalDataContributor({
        contributorKey: 'exports.histories',
        moduleName: 'exports',
        dataTypeCode: 'exports.artifacts',
        defaultClassification: 'INTERNAL',
        collectPersonalData: async (subjectUserId: number): Promise<PersonalDataModuleSection> => {
          const histories = await exportsSvc
            .listHistories({ actorId: subjectUserId, includeExpired: true, limit: 50 })
            .catch(() => []);
          const records = histories.map((h) => ({
            id: h.id,
            profileCode: h.profileCode,
            module: h.module,
            format: h.format,
            totalExported: h.totalExported,
            status: h.status,
            createdAt: h.createdAt,
          }));
          return {
            moduleName: 'exports',
            dataTypeCode: 'exports.artifacts',
            classificationLevel: 'INTERNAL',
            recordCount: records.length,
            records,
          };
        },
        eraseOrAnonymizePersonalData: async (opts): Promise<PersonalDataErasureModuleResult> => {
          const { erasedCount, heldCount } = await exportsSvc.eraseHistoriesOfActor(
            opts.subjectUserId,
          );
          return {
            moduleName: 'exports',
            dataTypeCode: 'exports.artifacts',
            erasedCount,
            anonymizedCount: 0,
            retainedExceptions:
              heldCount > 0
                ? [
                    {
                      moduleName: 'exports',
                      dataTypeCode: 'exports.artifacts',
                      reasonCode: 'RESOURCE_LEGAL_HOLD',
                      reason: 'Một số lần xuất dữ liệu đang nằm trong lệnh tạm giữ pháp lý.',
                      retainedCount: heldCount,
                    },
                  ]
                : [],
          };
        },
      });

      this.hookRegistry.registerRetentionExecutor({
        dataTypeCode: 'exports.artifacts',
        moduleName: 'exports',
        executeRetention: async (
          input: RetentionPolicyExecutionInput,
        ): Promise<RetentionPolicyExecutionResult> => {
          const histories = await exportsSvc
            .listHistories({ includeExpired: true, limit: 200 })
            .catch(() => []);
          const candidates = histories.filter(
            (h) => new Date(h.createdAt).getTime() <= input.cutoffDate.getTime(),
          );
          let affectedCount = 0;
          let skippedLegalHoldCount = 0;

          for (const item of candidates) {
            if (item.actorId && (await input.isUserUnderLegalHold(item.actorId))) {
              skippedLegalHoldCount += 1;
              continue;
            }
            if (await input.isResourceUnderLegalHold('exports', item.id)) {
              skippedLegalHoldCount += 1;
              continue;
            }
            if (!input.dryRun) {
              await exportsSvc.deleteHistory(item.id).catch(() => undefined);
            }
            affectedCount += 1;
          }

          return {
            dataTypeCode: 'exports.artifacts',
            scannedCount: candidates.length,
            affectedCount,
            skippedLegalHoldCount,
            actionApplied: input.dryRun
              ? `DRY_RUN_${input.retentionAction}`
              : input.retentionAction,
          };
        },
      });
    }

    if (this.filesService) {
      const filesSvc = this.filesService;
      this.hookRegistry.registerRetentionExecutor({
        dataTypeCode: 'files.records',
        moduleName: 'files',
        executeRetention: async (
          input: RetentionPolicyExecutionInput,
        ): Promise<RetentionPolicyExecutionResult> => {
          const olderThanDays = Math.max(
            1,
            Math.round((Date.now() - input.cutoffDate.getTime()) / 86_400_000),
          );
          if (input.dryRun) {
            return {
              dataTypeCode: 'files.records',
              scannedCount: 0,
              affectedCount: 0,
              skippedLegalHoldCount: 0,
              actionApplied: `DRY_RUN_${input.retentionAction}`,
            };
          }
          const trashRes = await filesSvc
            .purgeExpiredTrash(undefined, { skipQueuePublish: true })
            .catch(() => ({ purgedCount: 0, purgedIds: [] as number[], skippedLegalHoldCount: 0 }));
          const unusedAction = input.retentionAction === 'PURGE' ? 'purge' : 'trash';
          const unusedRes = await filesSvc
            .cleanupUnusedFiles({ olderThanDays, action: unusedAction })
            .catch(() => ({
              retentionDays: olderThanDays,
              action: unusedAction,
              cleanedCount: 0,
              cleanedIds: [] as number[],
              skippedLegalHoldCount: 0,
            }));
          const affectedCount = trashRes.purgedCount + unusedRes.cleanedCount;
          const skippedLegalHoldCount =
            (trashRes.skippedLegalHoldCount ?? 0) + (unusedRes.skippedLegalHoldCount ?? 0);
          return {
            dataTypeCode: 'files.records',
            scannedCount: affectedCount + skippedLegalHoldCount,
            affectedCount,
            skippedLegalHoldCount,
            actionApplied: input.retentionAction,
          };
        },
      });
    }

    if (this.auditService) {
      const auditSvc = this.auditService;
      this.hookRegistry.registerRetentionExecutor({
        dataTypeCode: 'audit.logs',
        moduleName: 'audit',
        executeRetention: async (
          input: RetentionPolicyExecutionInput,
        ): Promise<RetentionPolicyExecutionResult> => {
          const page = await auditSvc
            .listAuditLogs({
              page: 1,
              limit: 100,
            } as Parameters<IAuditPublicService['listAuditLogs']>[0])
            .catch(() => ({ data: [], meta: { total: 0 } }));
          const aged = page.data.filter(
            (item) => new Date(item.createdAt).getTime() <= input.cutoffDate.getTime(),
          );
          return {
            dataTypeCode: 'audit.logs',
            scannedCount: aged.length,
            affectedCount: 0,
            skippedLegalHoldCount: aged.length,
            actionApplied: input.dryRun
              ? 'DRY_RUN_RETAINED_IMMUTABLE_AUDIT'
              : 'RETAINED_IMMUTABLE_AUDIT',
          };
        },
      });
    }

    if (this.sessionsService) {
      this.hookRegistry.registerRetentionExecutor({
        dataTypeCode: 'auth.sessions',
        moduleName: 'sessions',
        executeRetention: async (
          input: RetentionPolicyExecutionInput,
        ): Promise<RetentionPolicyExecutionResult> => ({
          dataTypeCode: 'auth.sessions',
          scannedCount: 0,
          affectedCount: 0,
          skippedLegalHoldCount: 0,
          actionApplied: input.dryRun
            ? `DRY_RUN_${input.retentionAction}`
            : 'SESSION_TTL_POLICY_ENFORCED',
        }),
      });
    }
  }
}
