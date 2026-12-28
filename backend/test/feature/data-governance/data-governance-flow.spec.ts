import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { createPaginatedResult } from '@packages/http/index.js';
import {
  BadRequestAppException,
  ConflictAppException,
  CustomFieldRegistryService,
  DataGovernanceHookRegistry,
  DomainEventBusService,
  ExportRegistryService,
  FeatureFlagRegistryService,
  ForbiddenAppException,
  NotFoundAppException,
  SequenceRegistryService,
  SettingRegistryService,
  defaultModuleStateRegistry,
} from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { IAuditPublicService } from '../../../src/modules/audit/contracts/index.js';
import type { DataClassificationEntity } from '../../../src/modules/data-governance/entities/data-classification.entity.js';
import type { DataLegalHoldEntity } from '../../../src/modules/data-governance/entities/data-legal-hold.entity.js';
import type { DataSensitiveFieldEntity } from '../../../src/modules/data-governance/entities/data-sensitive-field.entity.js';
import type { PrivacyConsentDefinitionEntity } from '../../../src/modules/data-governance/entities/privacy-consent-definition.entity.js';
import type { PrivacyDsarRequestEntity } from '../../../src/modules/data-governance/entities/privacy-dsar-request.entity.js';
import type { PrivacyUserConsentEntity } from '../../../src/modules/data-governance/entities/privacy-user-consent.entity.js';
import {
  CONSENT_STATUS,
  DSAR_STATUS,
  LEGAL_HOLD_STATUS,
} from '../../../src/modules/data-governance/enum/data-governance.enum.js';
import { ConsentManagementService } from '../../../src/modules/data-governance/services/consent-management.service.js';
import { DataClassificationService } from '../../../src/modules/data-governance/services/data-classification.service.js';
import { DataGovernanceService } from '../../../src/modules/data-governance/services/data-governance.service.js';
import { DsarService } from '../../../src/modules/data-governance/services/dsar.service.js';
import { LegalHoldService } from '../../../src/modules/data-governance/services/legal-hold.service.js';
import { PersonalDataContributorsService } from '../../../src/modules/data-governance/services/personal-data-contributors.service.js';
import type { ICustomFieldsPublicService } from '../../../src/modules/custom-fields/contracts/index.js';
import type { CustomFieldValueRepository } from '../../../src/modules/custom-fields/repositories/custom-field-value.repository.js';
import { CustomFieldsService } from '../../../src/modules/custom-fields/services/custom-fields.service.js';
import type { IExportsPublicService } from '../../../src/modules/exports/contracts/index.js';
import type { ExportHistoryEntity } from '../../../src/modules/exports/entities/export-history.entity.js';
import type { ExportHistoryRepository } from '../../../src/modules/exports/repositories/export-history.repository.js';
import { ExportsService } from '../../../src/modules/exports/services/exports.service.js';
import type { IFederatedIdentityPublicService } from '../../../src/modules/federated-identity/contracts/index.js';
import { FederatedIdentityEntity } from '../../../src/modules/federated-identity/entities/federated-identity.entity.js';
import { FederatedIdentityRepository } from '../../../src/modules/federated-identity/repositories/federated-identity.repository.js';
import { FederatedAuthFlowService } from '../../../src/modules/federated-identity/services/federated-auth-flow.service.js';
import { FederatedIdentityService } from '../../../src/modules/federated-identity/services/federated-identity.service.js';
import type { IIdentityProvisioningPublicService } from '../../../src/modules/identity-provisioning/contracts/index.js';
import { ScimGroupMemberEntity } from '../../../src/modules/identity-provisioning/entities/scim-group-member.entity.js';
import { ScimSyncLogEntity } from '../../../src/modules/identity-provisioning/entities/scim-sync-log.entity.js';
import { ScimUserLinkEntity } from '../../../src/modules/identity-provisioning/entities/scim-user-link.entity.js';
import { ScimGroupMemberRepository } from '../../../src/modules/identity-provisioning/repositories/scim-group-member.repository.js';
import { ScimSyncLogRepository } from '../../../src/modules/identity-provisioning/repositories/scim-sync-log.repository.js';
import { ScimUserLinkRepository } from '../../../src/modules/identity-provisioning/repositories/scim-user-link.repository.js';
import { IdentityProvisioningService } from '../../../src/modules/identity-provisioning/services/identity-provisioning.service.js';
import { ScimSyncLogService } from '../../../src/modules/identity-provisioning/services/scim-sync-log.service.js';
import {
  type INotificationDeliveryPublicService,
  NOTIFICATION_CHANNEL,
  NOTIFICATION_DELIVERY_STATUS,
} from '../../../src/modules/notification-delivery/contracts/index.js';
import { NotificationDeliveryEntity } from '../../../src/modules/notification-delivery/entities/notification-delivery.entity.js';
import { NotificationPushSubscriptionEntity } from '../../../src/modules/notification-delivery/entities/notification-push-subscription.entity.js';
import { NotificationSuppressionEntity } from '../../../src/modules/notification-delivery/entities/notification-suppression.entity.js';
import { NotificationDeliveryRepository } from '../../../src/modules/notification-delivery/repositories/notification-delivery.repository.js';
import type { INotificationsPublicService } from '../../../src/modules/notifications/contracts/index.js';
import { NotificationRecipientEntity } from '../../../src/modules/notifications/entities/notification-recipient.entity.js';
import { NotificationEntity } from '../../../src/modules/notifications/entities/notification.entity.js';
import { NotificationRecipientsRepository } from '../../../src/modules/notifications/repositories/notification-recipients.repository.js';
import { NotificationsRepository } from '../../../src/modules/notifications/repositories/notifications.repository.js';
import { NotificationsService } from '../../../src/modules/notifications/services/notifications.service.js';
import type { IPrivilegedAccessPublicService } from '../../../src/modules/privileged-access/contracts/index.js';
import { PrivilegedAccessReviewItemEntity } from '../../../src/modules/privileged-access/entities/privileged-access-review-item.entity.js';
import { PrivilegedAccessReviewItemRepository } from '../../../src/modules/privileged-access/repositories/privileged-access-review-item.repository.js';
import { PrivilegedAccessService } from '../../../src/modules/privileged-access/services/privileged-access.service.js';
import { PrivilegedReviewsService } from '../../../src/modules/privileged-access/services/privileged-reviews.service.js';
import type { ISessionsPublicService } from '../../../src/modules/sessions/contracts/index.js';
import {
  USER_STATUS,
  type IUsersPublicService,
  type ProvisionedUserView,
} from '../../../src/modules/users/contracts/index.js';
import { createRamDatabase } from '../../concerns/ram-database.concern.js';
import { buildNotificationDelivery } from '../../unit/modules/build-notification-delivery.js';

type GovernedServices = {
  readonly customFields?: ICustomFieldsPublicService;
  readonly exports?: IExportsPublicService;
  readonly notificationDelivery?: INotificationDeliveryPublicService;
  readonly identityProvisioning?: IIdentityProvisioningPublicService;
  readonly federatedIdentity?: IFederatedIdentityPublicService;
  readonly privilegedAccess?: IPrivilegedAccessPublicService;
  readonly notifications?: INotificationsPublicService;
};

function createGovernanceTestHarness(
  createServices?: (hookRegistry: DataGovernanceHookRegistry) => GovernedServices,
) {
  let nextId = 1;
  const classifications: DataClassificationEntity[] = [];
  const sensitiveFields: DataSensitiveFieldEntity[] = [];
  const dsarRequests: PrivacyDsarRequestEntity[] = [];
  const consentDefs: PrivacyConsentDefinitionEntity[] = [];
  const userConsents: PrivacyUserConsentEntity[] = [];
  const legalHolds: DataLegalHoldEntity[] = [];

  const usersState = new Map<
    number,
    {
      id: number;
      username: string;
      email: string;
      phone: string | null;
      firstName: string;
      lastName: string;
      fullName: string;
      anonymized: boolean;
    }
  >([
    [
      42,
      {
        id: 42,
        username: 'le_thi_hoa',
        email: 'hoa.le@company.vn',
        phone: '0912345678',
        firstName: 'Hoa',
        lastName: 'Lê Thị',
        fullName: 'Lê Thị Hoa',
        anonymized: false,
      },
    ],
  ]);

  let activeSessionsFor42 = 3;
  const loginHistoryFor42 = [
    { identifier: 'le_thi_hoa', ipAddress: '10.0.0.1', userAgent: 'Mozilla/5.0' },
  ];
  const exportHistories = [
    {
      id: 501,
      jobId: 'exp_501',
      profileCode: 'users',
      module: 'users',
      fileName: 'old_export.csv',
      format: 'csv' as const,
      status: 'COMPLETED' as const,
      actorId: 42,
      filters: {},
      totalExported: 12,
      processedRows: 12,
      maxRowsApplied: 5000,
      isExpired: true,
      downloadToken: null,
      downloadUrl: null,
      expiresAt: null,
      notifiedAt: null,
      errorMessage: null,
      createdAt: new Date(Date.now() - 60 * 86_400_000).toISOString(),
      completedAt: new Date(Date.now() - 60 * 86_400_000).toISOString(),
    },
  ];

  const hookRegistry = new DataGovernanceHookRegistry();
  const settingRegistry = new SettingRegistryService();
  const featureFlagRegistry = new FeatureFlagRegistryService();
  const sequenceRegistry = new SequenceRegistryService();
  const eventBus = new DomainEventBusService();

  const classificationRepo = {
    create: (d: Partial<DataClassificationEntity>) =>
      ({
        id: nextId++,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastEnforcedAt: null,
        ...d,
      }) as DataClassificationEntity,
    saveEntity: async (e: DataClassificationEntity) => {
      e.updatedAt = new Date();
      const idx = classifications.findIndex((x) => x.id === e.id);
      if (idx >= 0) classifications[idx] = e;
      else classifications.push(e);
      return e;
    },
    findById: async (id: number) => classifications.find((x) => x.id === id) ?? null,
    findByCode: async (code: string) =>
      classifications.find((x) => x.dataTypeCode === code) ?? null,
    findAll: async () => [...classifications],
    findAllEnabled: async () => classifications.filter((x) => x.isEnabled),
    paginateFiltered: async (f: { page?: number; limit?: number }) =>
      createPaginatedResult(classifications, classifications.length, f.page ?? 1, f.limit ?? 50),
  };

  const sensitiveFieldRepo = {
    create: (d: Partial<DataSensitiveFieldEntity>) =>
      ({
        id: nextId++,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...d,
      }) as DataSensitiveFieldEntity,
    saveEntity: async (e: DataSensitiveFieldEntity) => {
      const idx = sensitiveFields.findIndex((x) => x.id === e.id);
      if (idx >= 0) sensitiveFields[idx] = e;
      else sensitiveFields.push(e);
      return e;
    },
    findById: async (id: number) => sensitiveFields.find((x) => x.id === id) ?? null,
    findByResourceAndPath: async (res: string, p: string) =>
      sensitiveFields.find((x) => x.resourceType === res && x.fieldPath === p) ?? null,
    findAll: async () => [...sensitiveFields],
    findAllEnabled: async () => sensitiveFields.filter((x) => x.isEnabled),
    paginateFiltered: async (f: { page?: number; limit?: number }) =>
      createPaginatedResult(sensitiveFields, sensitiveFields.length, f.page ?? 1, f.limit ?? 50),
  };

  const dsarRepo = {
    create: (d: Partial<PrivacyDsarRequestEntity>) =>
      ({
        id: nextId++,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...d,
      }) as PrivacyDsarRequestEntity,
    saveEntity: async (e: PrivacyDsarRequestEntity) => {
      e.updatedAt = new Date();
      const idx = dsarRequests.findIndex((x) => x.id === e.id);
      if (idx >= 0) dsarRequests[idx] = e;
      else dsarRequests.push(e);
      return e;
    },
    findById: async (id: number) => dsarRequests.find((x) => x.id === id) ?? null,
    findDataCopyRequestsBySubject: async (subjectUserId: number) =>
      dsarRequests.filter((x) => x.subjectUserId === subjectUserId && x.requestType !== 'ERASURE'),
    findByExportToken: async (tok: string) =>
      dsarRequests.find((x) => x.exportToken === tok) ?? null,
    findExpiredExportTokens: async (now: Date) =>
      dsarRequests.filter(
        (x) => x.exportToken !== null && x.exportExpiresAt !== null && x.exportExpiresAt <= now,
      ),
    countByStatuses: async () => ({
      pending: dsarRequests.filter(
        (x) => x.status === DSAR_STATUS.PENDING || x.status === DSAR_STATUS.PENDING_APPROVAL,
      ).length,
      pendingApprovalErasure: dsarRequests.filter(
        (x) => x.requestType === 'ERASURE' && x.status === DSAR_STATUS.PENDING_APPROVAL,
      ).length,
    }),
    paginateFiltered: async (f: { subjectUserId?: number; page?: number; limit?: number }) => {
      const items =
        f.subjectUserId !== undefined
          ? dsarRequests.filter((x) => x.subjectUserId === f.subjectUserId)
          : [...dsarRequests];
      return createPaginatedResult(items, items.length, f.page ?? 1, f.limit ?? 25);
    },
  };

  const consentDefRepo = {
    create: (d: Partial<PrivacyConsentDefinitionEntity>) =>
      ({
        id: nextId++,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...d,
      }) as PrivacyConsentDefinitionEntity,
    saveEntity: async (e: PrivacyConsentDefinitionEntity) => {
      const idx = consentDefs.findIndex((x) => x.id === e.id);
      if (idx >= 0) consentDefs[idx] = e;
      else consentDefs.push(e);
      return e;
    },
    findByPurposeAndVersion: async (p: string, v: string) =>
      consentDefs.find((x) => x.purposeCode === p && x.policyVersion === v) ?? null,
    findLatestActiveByPurpose: async (p: string) =>
      [...consentDefs].reverse().find((x) => x.purposeCode === p && x.isActive) ?? null,
    findAllActive: async () => consentDefs.filter((x) => x.isActive),
    paginateFiltered: async (f: { page?: number; limit?: number }) =>
      createPaginatedResult(consentDefs, consentDefs.length, f.page ?? 1, f.limit ?? 50),
  };

  const userConsentRepo = {
    create: (d: Partial<PrivacyUserConsentEntity>) =>
      ({
        id: nextId++,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...d,
      }) as PrivacyUserConsentEntity,
    saveEntity: async (e: PrivacyUserConsentEntity) => {
      e.updatedAt = new Date();
      const idx = userConsents.findIndex((x) => x.id === e.id);
      if (idx >= 0) userConsents[idx] = e;
      else userConsents.push(e);
      return e;
    },
    findByUserId: async (uid: number) => userConsents.filter((x) => x.userId === uid),
    findLatestGrantedByUserAndPurpose: async (uid: number, p: string) =>
      [...userConsents]
        .reverse()
        .find(
          (x) =>
            x.userId === uid && x.purposeCode === p && x.consentStatus === CONSENT_STATUS.GRANTED,
        ) ?? null,
    findExpiredGrantedConsents: async (now: Date) =>
      userConsents.filter(
        (x) =>
          x.consentStatus === CONSENT_STATUS.GRANTED && x.expiresAt !== null && x.expiresAt <= now,
      ),
    findWithdrawnBeforeCutoff: async (cutoff: Date) =>
      userConsents.filter(
        (x) =>
          (x.consentStatus === CONSENT_STATUS.WITHDRAWN ||
            x.consentStatus === CONSENT_STATUS.EXPIRED) &&
          x.updatedAt <= cutoff,
      ),
    softRemoveEntity: async (e: PrivacyUserConsentEntity) => {
      const idx = userConsents.findIndex((x) => x.id === e.id);
      if (idx >= 0) userConsents.splice(idx, 1);
      return e;
    },
    paginateFiltered: async (f: { page?: number; limit?: number }) =>
      createPaginatedResult(userConsents, userConsents.length, f.page ?? 1, f.limit ?? 50),
  };

  const legalHoldRepo = {
    create: (d: Partial<DataLegalHoldEntity>) =>
      ({ id: nextId++, createdAt: new Date(), updatedAt: new Date(), ...d }) as DataLegalHoldEntity,
    saveEntity: async (e: DataLegalHoldEntity) => {
      e.updatedAt = new Date();
      const idx = legalHolds.findIndex((x) => x.id === e.id);
      if (idx >= 0) legalHolds[idx] = e;
      else legalHolds.push(e);
      return e;
    },
    findById: async (id: number) => legalHolds.find((x) => x.id === id) ?? null,
    findAllActive: async () => legalHolds.filter((x) => x.holdStatus === LEGAL_HOLD_STATUS.ACTIVE),
    findExpiredActiveHolds: async (now: Date) =>
      legalHolds.filter(
        (x) =>
          x.holdStatus === LEGAL_HOLD_STATUS.ACTIVE && x.expiresAt !== null && x.expiresAt <= now,
      ),
    paginateFiltered: async (f: { page?: number; limit?: number }) =>
      createPaginatedResult(legalHolds, legalHolds.length, f.page ?? 1, f.limit ?? 25),
  };

  const mockUsersService: Partial<IUsersPublicService> = {
    findAuthUserById: async (uid: number) => {
      const u = usersState.get(uid);
      if (!u) return null;
      return {
        id: u.id,
        username: u.username,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        fullName: u.fullName,
        phone: u.phone,
        status: USER_STATUS.ACTIVE,
        statusName: 'ACTIVE',
        lockedUntil: null,
        mfaEnabled: false,
        primaryOrganizationUnitId: 1,
        organizationUnitIds: [1],
        roles: ['employee'],
        permissions: [],
      };
    },
    getProvisionedUserById: async (uid: number) =>
      (usersState.get(uid) ?? null) as ProvisionedUserView | null,
    anonymizePersonalData: async (uid: number) => {
      const u = usersState.get(uid);
      if (!u) return { anonymized: false, fieldsCleared: [] };
      u.email = `erased.${uid}@anonymized.local`;
      u.phone = null;
      u.firstName = 'Anonymized';
      u.lastName = `User#${uid}`;
      u.fullName = `Anonymized User #${uid}`;
      u.anonymized = true;
      return { anonymized: true, fieldsCleared: ['email', 'phone', 'fullName'] };
    },
  };

  const mockSessionsService: Partial<ISessionsPublicService> = {
    listUserSessions: async () =>
      Array.from({ length: activeSessionsFor42 }, (_, idx) => ({
        id: idx + 1,
        userId: 42,
        deviceName: 'Chrome Linux',
        ipAddress: '10.0.0.1',
        userAgent: 'Mozilla/5.0',
        lastActiveAt: new Date().toISOString(),
        lastActivityAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        createdAt: new Date().toISOString(),
        isCurrent: idx === 0,
      })),
    listUserLoginHistory: async () => [],
    revokeAllUserSessions: async () => {
      const count = activeSessionsFor42;
      activeSessionsFor42 = 0;
      // Dịch vụ thật ghi thêm một dòng lịch sử kèm IP của phiên vừa đăng xuất
      loginHistoryFor42.push({ ...loginHistoryFor42[0]! });
      return count;
    },
    clearLoginTraces: async () => loginHistoryFor42.splice(0).length,
  };

  const mockAuditService: Partial<IAuditPublicService> = {
    listAuditLogs: async () => ({
      data: [
        {
          id: 9001,
          actorType: 1,
          actorTypeName: 'USER',
          actorUserId: 42,
          actorServiceAccountId: null,
          actorApiClientId: null,
          actorIdentifier: 'hoa.le@company.vn',
          module: 'users',
          feature: 'profile',
          action: 'UPDATE',
          resourceType: 'user',
          resourceId: '42',
          reason: null,
          beforeData: null,
          afterData: null,
          ipAddress: '10.0.0.1',
          userAgent: null,
          requestId: 'req-1',
          correlationId: 'corr-1',
          createdAt: new Date().toISOString(),
        },
      ],
      meta: { page: 1, limit: 50, totalItems: 2, totalPages: 1 },
    }),
  };

  const mockExportsService: Partial<IExportsPublicService> = {
    listHistories: async () => [...exportHistories],
    deleteHistory: async (id: number) => {
      const idx = exportHistories.findIndex((h) => h.id === id);
      if (idx >= 0) exportHistories.splice(idx, 1);
      return { deleted: true, id };
    },
    eraseHistoriesOfActor: async () => ({
      erasedCount: exportHistories.splice(0).length,
      heldCount: 0,
    }),
  };

  const classificationService = new DataClassificationService(
    classificationRepo as never,
    sensitiveFieldRepo as never,
    undefined,
    hookRegistry,
    settingRegistry,
    featureFlagRegistry,
    eventBus,
  );

  const legalHoldService = new LegalHoldService(
    legalHoldRepo as never,
    undefined,
    settingRegistry,
    featureFlagRegistry,
    sequenceRegistry,
    eventBus,
  );

  const consentService = new ConsentManagementService(
    consentDefRepo as never,
    userConsentRepo as never,
    undefined,
    settingRegistry,
    featureFlagRegistry,
    eventBus,
  );

  const services: GovernedServices = createServices?.(hookRegistry) ?? {
    exports: mockExportsService as IExportsPublicService,
  };
  const contributorsService = new PersonalDataContributorsService(
    consentService,
    mockUsersService as IUsersPublicService,
    mockSessionsService as ISessionsPublicService,
    mockAuditService as IAuditPublicService,
    services.customFields,
    services.exports,
    hookRegistry,
    undefined,
    services.notificationDelivery,
    services.identityProvisioning,
    services.federatedIdentity,
    services.privilegedAccess,
    services.notifications,
  );

  const dsarService = new DsarService(
    dsarRepo as never,
    classificationRepo as never,
    legalHoldService,
    undefined,
    hookRegistry,
    settingRegistry,
    featureFlagRegistry,
    sequenceRegistry,
    eventBus,
  );

  const governanceService = new DataGovernanceService(
    classificationService,
    dsarService,
    consentService,
    legalHoldService,
    hookRegistry,
    settingRegistry,
    featureFlagRegistry,
  );

  hookRegistry.registerSensitiveFieldEvaluator(classificationService);
  hookRegistry.registerLegalHoldGuard(legalHoldService);
  contributorsService.registerBuiltinContributorsAndRetention();

  return {
    governanceService,
    legalHoldService,
    hookRegistry,
    usersState,
    exportHistories,
    mockSessionsService,
    loginHistoryFor42,
    getActiveSessionsFor42: () => activeSessionsFor42,
  };
}

describe('Data Privacy & Governance End-to-End Flow Tests (Section 14.5)', () => {
  const subjectUser: UserIdentity = {
    id: 42,
    username: 'le_thi_hoa',
    email: 'hoa.le@company.vn',
    roles: ['employee'],
    permissions: ['data-governance.dsar.request'],
  };

  const dpoOfficer: UserIdentity = {
    id: 3,
    username: 'dpo_officer',
    email: 'dpo@company.vn',
    roles: ['admin_security'],
    permissions: [
      'data-governance.read',
      'data-governance.manage',
      'data-governance.sensitive.read',
      'data-governance.dsar.approve',
      'data-governance.consent.manage',
      'data-governance.legal_hold.manage',
    ],
  };

  const anotherEmployee: UserIdentity = {
    id: 99,
    username: 'other_user',
    email: 'other@company.vn',
    roles: ['employee'],
    permissions: [],
  };

  let harness: ReturnType<typeof createGovernanceTestHarness>;

  beforeEach(async () => {
    harness = createGovernanceTestHarness();

    await harness.governanceService.upsertClassification(
      {
        dataTypeCode: 'public.catalog',
        displayName: 'Public Catalog',
        moduleName: 'codes',
        classificationLevel: 'PUBLIC',
        containsPii: false,
        retentionDays: 0,
        retentionAction: 'ARCHIVE',
        isEnabled: true,
      },
      dpoOfficer,
    );
    await harness.governanceService.upsertClassification(
      {
        dataTypeCode: 'exports.artifacts',
        displayName: 'Export Artifacts',
        moduleName: 'exports',
        classificationLevel: 'INTERNAL',
        containsPii: false,
        retentionDays: 30,
        retentionAction: 'PURGE',
        isEnabled: true,
      },
      dpoOfficer,
    );
    await harness.governanceService.upsertClassification(
      {
        dataTypeCode: 'users.personal_profile',
        displayName: 'Personal Profile',
        moduleName: 'users',
        classificationLevel: 'CONFIDENTIAL',
        containsPii: true,
        retentionDays: 1095,
        retentionAction: 'ANONYMIZE',
        isEnabled: true,
      },
      dpoOfficer,
    );
    await harness.governanceService.upsertClassification(
      {
        dataTypeCode: 'audit.logs',
        displayName: 'Immutable Audit Logs',
        moduleName: 'audit',
        classificationLevel: 'RESTRICTED',
        containsPii: true,
        retentionDays: 2555,
        retentionAction: 'RETAIN_LEGAL',
        isEnabled: true,
      },
      dpoOfficer,
    );
  });

  it('manages 4-tier Data Classifications & User Consents (purpose, version, timestamp, mandatory guard)', async () => {
    const overview = await harness.governanceService.getOverview();
    expect(overview.counts.classificationsTotal).toBe(4);
    expect(overview.counts.classificationsByLevel).toEqual({
      PUBLIC: 1,
      INTERNAL: 1,
      CONFIDENTIAL: 1,
      RESTRICTED: 1,
    });

    await harness.governanceService.upsertConsentDefinition(
      {
        purposeCode: 'core_account',
        policyVersion: '1.0',
        title: 'Core Account Service',
        description: 'Mandatory account operation consent',
        classificationLevel: 'CONFIDENTIAL',
        isMandatory: true,
        isActive: true,
      },
      dpoOfficer,
    );
    await harness.governanceService.upsertConsentDefinition(
      {
        purposeCode: 'marketing_newsletter',
        policyVersion: '2.1',
        title: 'Marketing Newsletter',
        description: 'Optional marketing consent',
        classificationLevel: 'INTERNAL',
        isMandatory: false,
        validityDays: 365,
        isActive: true,
      },
      dpoOfficer,
    );

    const grantedMandatory = await harness.governanceService.grantConsent(
      { purposeCode: 'core_account', collectionSource: 'PORTAL' },
      subjectUser,
      { ipAddress: '203.0.113.10', userAgent: 'Chrome/130' },
    );
    expect(grantedMandatory.policyVersion).toBe('1.0');
    expect(grantedMandatory.consentStatus).toBe('GRANTED');

    const grantedMarketing = await harness.governanceService.grantConsent(
      { purposeCode: 'marketing_newsletter', collectionSource: 'MOBILE_APP' },
      subjectUser,
      { ipAddress: '203.0.113.10', userAgent: 'MobileSafari' },
    );
    expect(grantedMarketing.policyVersion).toBe('2.1');
    expect(grantedMarketing.expiresAt).not.toBeNull();

    // Mandatory consent cannot be withdrawn directly
    await expect(
      harness.governanceService.withdrawConsent(
        { purposeCode: 'core_account', reason: 'Stop service' },
        subjectUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestAppException);

    // Optional consent can be withdrawn with timestamp & reason
    const withdrawn = await harness.governanceService.withdrawConsent(
      { purposeCode: 'marketing_newsletter', reason: 'Unsubscribe' },
      subjectUser,
    );
    expect(withdrawn.consentStatus).toBe('WITHDRAWN');
    expect(withdrawn.withdrawnAt).not.toBeNull();
  });

  it('aggregates cross-module personal data for DSAR ACCESS and generates machine-readable JSON & CSV exports', async () => {
    await harness.governanceService.upsertConsentDefinition(
      {
        purposeCode: 'analytics',
        policyVersion: '1.0',
        title: 'Analytics',
        description: 'Usage analytics',
        classificationLevel: 'INTERNAL',
        isMandatory: false,
        isActive: true,
      },
      dpoOfficer,
    );
    await harness.governanceService.grantConsent(
      { purposeCode: 'analytics', collectionSource: 'PORTAL' },
      subjectUser,
    );

    // 1. DSAR ACCESS
    const accessReq = await harness.governanceService.createDsarRequest(
      { requestType: 'ACCESS', reason: 'Kiểm tra thông tin cá nhân đang lưu' },
      subjectUser,
    );
    expect(accessReq.status).toBe(DSAR_STATUS.COMPLETED);
    const summary = accessReq.summary as { totalModules: number; totalRecords: number };
    expect(summary.totalModules).toBeGreaterThanOrEqual(4);
    expect(summary.totalRecords).toBeGreaterThanOrEqual(5);

    // 2. DSAR EXPORT (JSON)
    const jsonExportReq = await harness.governanceService.createDsarRequest(
      { requestType: 'EXPORT', exportFormat: 'json' },
      subjectUser,
    );
    expect(jsonExportReq.downloadUrl).toContain('/api/v1/data-governance/dsar/downloads/');
    const jsonToken = jsonExportReq.downloadUrl!.split('/').pop()!;

    // Unauthorized user cannot download someone else's personal data export
    await expect(
      harness.governanceService.downloadDsarExport(jsonToken, anotherEmployee),
    ).rejects.toBeInstanceOf(ForbiddenAppException);

    const downloadedJson = await harness.governanceService.downloadDsarExport(
      jsonToken,
      subjectUser,
    );
    expect(downloadedJson.contentType).toContain('application/json');
    const parsedPackage = JSON.parse(downloadedJson.content) as {
      subjectUserId: number;
      sections: Array<{ dataTypeCode: string; recordCount: number }>;
    };
    expect(parsedPackage.subjectUserId).toBe(42);
    expect(parsedPackage.sections.some((s) => s.dataTypeCode === 'users.personal_profile')).toBe(
      true,
    );

    // 3. DSAR EXPORT (CSV)
    const csvExportReq = await harness.governanceService.createDsarRequest(
      { requestType: 'EXPORT', exportFormat: 'csv' },
      subjectUser,
    );
    const csvToken = csvExportReq.downloadUrl!.split('/').pop()!;
    const downloadedCsv = await harness.governanceService.downloadDsarExport(csvToken, subjectUser);
    expect(downloadedCsv.contentType).toContain('text/csv');
    expect(downloadedCsv.content).toContain('users.personal_profile');
    expect(downloadedCsv.content).toContain('hoa.le@company.vn');
  });

  it('enforces Legal Hold against DSAR Erasure & Retention Sweep, then executes approved Erasure with exceptions after release', async () => {
    // 1. Place Legal Hold on User #42
    const hold = await harness.governanceService.createLegalHold(
      {
        title: 'Tạm giữ điều tra tranh chấp hợp đồng #2026-88',
        caseReference: 'CASE-2026-88',
        reason: 'Yêu cầu giữ nguyên toàn bộ hồ sơ và lịch sử xuất dữ liệu',
        scopeType: 'USER',
        targetUserId: 42,
      },
      dpoOfficer,
    );
    expect(hold.holdStatusName).toBe('ACTIVE');

    // 2. Retention Sweep skips User #42's expired export history due to active Legal Hold
    const sweepWhileHeld = await harness.governanceService.runRetentionSweep({
      dataTypeCode: 'exports.artifacts',
      dryRun: false,
      actor: dpoOfficer,
    });
    const exportPolicyRes = sweepWhileHeld.results.find(
      (r) => r.dataTypeCode === 'exports.artifacts',
    )!;
    expect(exportPolicyRes.skippedLegalHoldCount).toBe(1);
    expect(exportPolicyRes.affectedCount).toBe(0);
    expect(harness.exportHistories.length).toBe(1);

    // 3. Subject submits DSAR ERASURE request -> goes to PENDING_APPROVAL
    const erasureReq = await harness.governanceService.createDsarRequest(
      {
        requestType: 'ERASURE',
        reason: 'Ngừng sử dụng dịch vụ, yêu cầu xóa dữ liệu cá nhân',
      },
      subjectUser,
    );
    expect(erasureReq.status).toBe(DSAR_STATUS.PENDING_APPROVAL);

    // Self-approval is forbidden
    await expect(
      harness.governanceService.approveDsarRequest(erasureReq.id, {}, subjectUser),
    ).rejects.toBeInstanceOf(ForbiddenAppException);

    // DPO attempts to approve while Legal Hold is ACTIVE -> blocked with 409 Conflict & marked BLOCKED_LEGAL_HOLD
    await expect(
      harness.governanceService.approveDsarRequest(
        erasureReq.id,
        { comment: 'Thử duyệt khi đang bị Legal Hold' },
        dpoOfficer,
      ),
    ).rejects.toBeInstanceOf(ConflictAppException);

    const blockedView = await harness.governanceService.getDsarRequestById(
      erasureReq.id,
      dpoOfficer,
    );
    expect(blockedView.status).toBe(DSAR_STATUS.BLOCKED_LEGAL_HOLD);
    expect(harness.usersState.get(42)?.anonymized).toBe(false);

    // 4. Release Legal Hold
    const released = await harness.governanceService.releaseLegalHold(
      hold.id,
      { reason: 'Đã kết thúc điều tra vụ việc CASE-2026-88' },
      dpoOfficer,
    );
    expect(released.holdStatusName).toBe('RELEASED');

    const earlierAccess = await harness.governanceService.createDsarRequest(
      { requestType: 'ACCESS' },
      subjectUser,
    );
    expect(earlierAccess.summary).not.toBeNull();

    // 5. DPO approves DSAR ERASURE with explicit exception + immutable audit.logs exception
    const completedErasure = await harness.governanceService.approveDsarRequest(
      erasureReq.id,
      {
        comment: 'Đồng ý ẩn danh hồ sơ, giữ lại nhật ký kiểm toán và chứng từ xuất theo quy định',
        excludedDataTypeCodes: ['exports.artifacts'],
      },
      dpoOfficer,
    );

    expect(completedErasure.status).toBe(DSAR_STATUS.PARTIALLY_COMPLETED);
    expect(harness.usersState.get(42)?.anonymized).toBe(true);
    expect(harness.usersState.get(42)?.email).toContain('@anonymized.local');
    expect(harness.getActiveSessionsFor42()).toBe(0);
    // Bản chép dữ liệu cá nhân từ lần xem trước cũng phải bị xóa
    const accessAfterErasure = await harness.governanceService.getDsarRequestById(
      earlierAccess.id,
      dpoOfficer,
    );
    expect(accessAfterErasure.summary).toBeNull();
    expect(completedErasure.retainedExceptions.some((e) => e.dataTypeCode === 'audit.logs')).toBe(
      true,
    );
    expect(
      completedErasure.retainedExceptions.some((e) => e.dataTypeCode === 'exports.artifacts'),
    ).toBe(true);

    // 6. Now that Legal Hold is released, Retention Sweep purges the expired export history
    const sweepAfterRelease = await harness.governanceService.runRetentionSweep({
      dataTypeCode: 'exports.artifacts',
      dryRun: false,
      actor: dpoOfficer,
    });
    expect(sweepAfterRelease.results[0]?.affectedCount).toBe(1);
    expect(harness.exportHistories.length).toBe(0);
  });

  it('hủy file xuất dữ liệu cá nhân đã tạo trước đó, file của người khác vẫn tải được', async () => {
    const { governanceService } = harness;
    const exportData = async (user: UserIdentity) => {
      const request = await governanceService.createDsarRequest({ requestType: 'EXPORT' }, user);
      return { id: request.id, token: request.downloadUrl!.split('/').pop()! };
    };
    const ownFile = await exportData(subjectUser);
    const otherFile = await exportData(anotherEmployee);
    const download = (token: string) => governanceService.downloadDsarExport(token, dpoOfficer);
    expect((await download(ownFile.token)).content).toContain('hoa.le@company.vn');

    const erasure = await governanceService.createDsarRequest(
      { requestType: 'ERASURE' },
      subjectUser,
    );
    await governanceService.approveDsarRequest(erasure.id, {}, dpoOfficer);

    await expect(download(ownFile.token)).rejects.toBeInstanceOf(NotFoundAppException);
    await expect(
      governanceService.getDsarRequestById(ownFile.id, dpoOfficer),
    ).resolves.toMatchObject({ downloadUrl: null });
    await expect(download(otherFile.token)).resolves.toMatchObject({ subjectUserId: 99 });
  });

  it('xóa tên đăng nhập, IP và thiết bị trong lịch sử đăng nhập, cả dòng do lần đăng xuất cuối ghi', async () => {
    const { governanceService, loginHistoryFor42, mockSessionsService } = harness;
    const erasure = await governanceService.createDsarRequest(
      { requestType: 'ERASURE' },
      subjectUser,
    );
    const approve = () => governanceService.approveDsarRequest(erasure.id, {}, dpoOfficer);

    // Không đăng xuất được thì phải báo lỗi, không báo là đã xóa xong
    const revokeSessions = mockSessionsService.revokeAllUserSessions!;
    const databaseDown = new Error('cannot revoke');
    mockSessionsService.revokeAllUserSessions = async () => Promise.reject(databaseDown);
    await expect(approve()).rejects.toBe(databaseDown);
    mockSessionsService.revokeAllUserSessions = revokeSessions;

    await expect(approve()).resolves.toMatchObject({ status: DSAR_STATUS.COMPLETED });
    expect(loginHistoryFor42).toEqual([]);
  });

  it('lists data a module cannot erase instead of reporting it as erased', async () => {
    harness.hookRegistry.registerPersonalDataContributor({
      contributorKey: 'custom-fields.user_values',
      moduleName: 'custom-fields',
      dataTypeCode: 'custom_fields.user_values',
      defaultClassification: 'CONFIDENTIAL',
      collectPersonalData: async () => ({
        moduleName: 'custom-fields',
        dataTypeCode: 'custom_fields.user_values',
        classificationLevel: 'CONFIDENTIAL',
        recordCount: 1,
        records: [{ taxCode: '0123456789' }],
      }),
    });

    const request = await harness.governanceService.createDsarRequest(
      { requestType: 'ERASURE' },
      subjectUser,
    );
    const result = await harness.governanceService.approveDsarRequest(request.id, {}, dpoOfficer);

    expect(result.retainedExceptions).toContainEqual(
      expect.objectContaining({
        dataTypeCode: 'custom_fields.user_values',
        reasonCode: 'ERASURE_NOT_SUPPORTED',
        retainedCount: 1,
      }),
    );
    expect(result.status).toBe(DSAR_STATUS.PARTIALLY_COMPLETED);
  });

  describe('xóa trường tùy chỉnh và lịch sử export của người yêu cầu', () => {
    /** Hai module thật chạy trên bảng giả trong RAM; người 42 và người 7 đều có dữ liệu */
    async function createHarnessWithRealModules() {
      const savedValues = new Map<string, { recordId: string }>();
      const valueRepository = {
        upsertValue: async (row: { recordId: string; fieldKey: string }) => {
          savedValues.set(`${row.recordId}:${row.fieldKey}`, row);
        },
        deleteByEntityAndRecord: async (entityCode: string, recordId: string) => {
          const keys = [...savedValues].filter(
            ([, row]) => entityCode === 'users.user' && row.recordId === recordId,
          );
          for (const [key] of keys) savedValues.delete(key);
          return keys.length;
        },
      };
      const customFields = new CustomFieldsService(
        new CustomFieldRegistryService(),
        undefined,
        undefined,
        undefined,
        undefined,
        valueRepository as unknown as CustomFieldValueRepository,
      );

      const savedExports = new Map<number, Partial<ExportHistoryEntity>>();
      const exportRepository = {
        findByJobId: async () => null,
        saveEntity: async (row: Partial<ExportHistoryEntity>) => {
          const id = savedExports.size + 501;
          savedExports.set(id, { ...row, id });
          return { ...row, id };
        },
        listFiltered: async ({ actorId }: { actorId?: number }) =>
          [...savedExports.values()].filter((row) => row.actorId === actorId),
        findIdsByActor: async (actorId: number) =>
          [...savedExports].filter(([, row]) => row.actorId === actorId).map(([id]) => id),
        deleteByIds: async (ids: readonly number[]) => ids.forEach((id) => savedExports.delete(id)),
      };
      const exportRegistry = new ExportRegistryService();

      const realHarness = createGovernanceTestHarness((hookRegistry) => ({
        customFields,
        exports: new ExportsService(
          exportRepository as unknown as ExportHistoryRepository,
          exportRegistry,
          undefined,
          hookRegistry,
        ),
      }));

      for (const userId of [42, 7]) {
        await customFields.validateAndSaveRecordValues({
          entityCode: 'users.user',
          recordId: userId,
          values: { employee_level: 'L4', tax_id_number: '0123456789' },
          actor: { id: userId, roles: ['super_admin'], permissions: ['*'] },
        });
        const { id } = await exportRepository.saveEntity({
          actorId: userId,
          profileCode: 'users',
          startedAt: new Date(),
          filePayloadBase64: 'ZmlsZQ==',
        });
        const inMemory = exportRegistry.startExportHistory({
          profileCode: 'users',
          module: 'users',
          format: 'csv',
          actorId: userId,
        });
        exportRegistry.rebindHistoryId(inMemory, id);
      }

      /** Đếm lại dữ liệu cá nhân mà hai module còn giữ của một người */
      const countKept = async (userId: number) => {
        const kept: Record<string, number> = {};
        for (const contributor of realHarness.hookRegistry.listPersonalDataContributors()) {
          if (!['custom-fields', 'exports'].includes(contributor.moduleName)) continue;
          const section = await contributor.collectPersonalData(userId);
          kept[contributor.moduleName] = section.recordCount;
        }
        return kept;
      };
      const requestErasure = () =>
        realHarness.governanceService.createDsarRequest({ requestType: 'ERASURE' }, subjectUser);
      const approve = (id: number) =>
        realHarness.governanceService.approveDsarRequest(id, {}, dpoOfficer);
      return { ...realHarness, valueRepository, savedValues, countKept, requestErasure, approve };
    }

    it('duyệt xong thì hoàn tất và gom lại không còn gì, dữ liệu người khác giữ nguyên', async () => {
      const { savedValues, countKept, requestErasure, approve } =
        await createHarnessWithRealModules();
      expect(await countKept(42)).toEqual({ 'custom-fields': 1, exports: 1 });

      const request = await requestErasure();
      const result = await approve(request.id);

      expect(result.status).toBe(DSAR_STATUS.COMPLETED);
      // Nhật ký kiểm toán luật bắt buộc giữ thì vẫn phải nói rõ trong kết quả
      expect(result.retainedExceptions.map((e) => e.reasonCode)).toEqual([
        'IMMUTABLE_AUDIT_OBLIGATION',
      ]);
      expect(await countKept(42)).toEqual({ 'custom-fields': 0, exports: 0 });
      expect(await countKept(7)).toEqual({ 'custom-fields': 1, exports: 1 });
      expect([...savedValues.values()].every((row) => row.recordId === '7')).toBe(true);
    });

    it('database từ chối xóa thì báo lỗi, yêu cầu vẫn chờ duyệt và duyệt lại được', async () => {
      const { governanceService, valueRepository, countKept, requestErasure, approve } =
        await createHarnessWithRealModules();
      const request = await requestErasure();
      const deleteValues = valueRepository.deleteByEntityAndRecord;
      const databaseDown = new Error('cannot delete');
      valueRepository.deleteByEntityAndRecord = async () => Promise.reject(databaseDown);

      await expect(approve(request.id)).rejects.toBe(databaseDown);
      expect(await countKept(42)).toMatchObject({ 'custom-fields': 1 });
      await expect(
        governanceService.getDsarRequestById(request.id, dpoOfficer),
      ).resolves.toMatchObject({ status: DSAR_STATUS.PENDING_APPROVAL });

      valueRepository.deleteByEntityAndRecord = deleteValues;
      await expect(approve(request.id)).resolves.toMatchObject({ status: DSAR_STATUS.COMPLETED });
    });

    it('lần xuất đang bị tạm giữ pháp lý thì giữ lại và báo hoàn tất một phần', async () => {
      const { governanceService, countKept, requestErasure, approve } =
        await createHarnessWithRealModules();
      await governanceService.createLegalHold(
        {
          title: 'Giữ file xuất làm bằng chứng',
          reason: 'Đang điều tra',
          scopeType: 'RESOURCE',
          resourceType: 'exports',
          resourceId: '501',
        },
        dpoOfficer,
      );
      const request = await requestErasure();
      const result = await approve(request.id);

      expect(result.status).toBe(DSAR_STATUS.PARTIALLY_COMPLETED);
      expect(result.retainedExceptions).toContainEqual(
        expect.objectContaining({ reasonCode: 'RESOURCE_LEGAL_HOLD', retainedCount: 1 }),
      );
      expect(await countKept(42)).toEqual({ 'custom-fields': 0, exports: 1 });
    });
  });

  describe('xóa dữ liệu ở phần thông báo, SCIM, SSO và rà soát quyền', () => {
    const LINKED_MODULES = [
      'notifications',
      'notification-delivery',
      'identity-provisioning',
      'federated-identity',
      'privileged-access',
    ];
    const NOTHING_KEPT = {
      notifications: 0,
      'notification-delivery': 0,
      'identity-provisioning': 0,
      'federated-identity': 0,
      'privileged-access': 0,
    };
    const hoa = {
      id: 42,
      username: 'le_thi_hoa',
      email: 'hoa.le@company.vn',
      phone: '0912345678',
    };
    const nam = {
      id: 7,
      username: 'tran_van_nam',
      email: 'nam.tran@company.vn',
      phone: '0987654321',
    };

    afterEach(() => defaultModuleStateRegistry.resetForTest());

    /** Dựng service thật chỉ với các phần cần cho test, phần không dùng tới thì bỏ trống */
    function buildService<T>(service: new (...parts: never[]) => T, ...parts: unknown[]): T {
      return new service(...(parts as never[]));
    }

    /** Ghi cho mỗi người đủ mọi loại dữ liệu mà các module đang giữ */
    async function saveDataOfEveryone({ repositoryOf }: ReturnType<typeof createRamDatabase>) {
      const sharedNews = { id: 900, title: 'Lịch nghỉ Tết', targetIdsJson: '{"userIds":[42,7]}' };
      await repositoryOf(NotificationEntity).save(sharedNews);
      const { QUEUED, FAILED, SENT } = NOTIFICATION_DELIVERY_STATUS;
      for (const { id, username, email, phone } of [hoa, nam]) {
        for (const status of [SENT, FAILED, QUEUED]) {
          await repositoryOf(NotificationDeliveryEntity).save({
            recipientUserId: id,
            channel: NOTIFICATION_CHANNEL.EMAIL,
            destination: email,
            renderedSubject: `Chào ${username}`,
            renderedBody: `Gửi ${username}`,
            errorMessage: `550 ${email}`,
            providerMessageId: `msg-${email}`,
            status,
            nextRetryAt: new Date(),
            estimatedCost: '350.0000',
          });
        }
        const ownNews = {
          id: 900 + id,
          title: `Chào ${username}`,
          targetIdsJson: JSON.stringify({ userIds: [id] }),
        };
        await repositoryOf(NotificationEntity).save(ownNews);
        await repositoryOf(NotificationRecipientEntity).save([
          { notificationId: ownNews.id, recipientUserId: id },
          { notificationId: sharedNews.id, recipientUserId: id },
        ]);
        const deviceToken = `device-token-${username}`;
        await repositoryOf(NotificationPushSubscriptionEntity).save({ userId: id, deviceToken });
        await repositoryOf(NotificationSuppressionEntity).save([
          { channel: NOTIFICATION_CHANNEL.EMAIL, destination: email },
          { channel: NOTIFICATION_CHANNEL.SMS, destination: phone.replace(/^0/, '+84') },
          { channel: NOTIFICATION_CHANNEL.PUSH, destination: deviceToken },
        ]);
        await repositoryOf(ScimUserLinkEntity).save({
          clientId: 1,
          userId: id,
          externalId: `okta-${username}`,
          scimUsername: email,
          rawAttributesJson: JSON.stringify({ userName: username, email, phone }),
        });
        await repositoryOf(ScimGroupMemberEntity).save({ clientId: 1, scimGroupId: 5, userId: id });
        await repositoryOf(ScimSyncLogEntity).save([
          {
            clientId: 1,
            operation: 'CREATE',
            resourceType: 'User',
            resourceId: String(id),
            externalId: `okta-${username}`,
            requestSummaryJson: JSON.stringify({ fullName: username, phone }),
            outcome: 'SUCCESS',
          },
          {
            clientId: 1,
            operation: 'CREATE',
            resourceType: 'User',
            resourceId: null,
            externalId: `okta-${username}`,
            errorMessage: `User '${username}' is already linked`,
            outcome: 'CONFLICT',
          },
          {
            clientId: 1,
            operation: 'CREATE',
            resourceType: 'User',
            resourceId: null,
            externalId: `new-${username}`,
            errorMessage: `User '${email}' is already linked to a different SCIM externalId`,
            outcome: 'CONFLICT',
          },
          // Hệ thống ngoài tra cứu trước khi tạo: có nơi mã hóa ký tự @, có nơi để nguyên
          ...[encodeURIComponent(email), encodeURI(email)].map((name) => ({
            clientId: 1,
            operation: 'LIST',
            resourceType: 'User',
            resourceId: null,
            externalId: null,
            httpPath: `/api/v1/scim/v2/Users?filter=userName%20eq%20%22${name}%22&count=1`,
            requestSummaryJson: JSON.stringify({ filter: `userName eq "${email}"` }),
            outcome: 'SUCCESS',
          })),
        ]);
        await repositoryOf(FederatedIdentityEntity).save({
          userId: id,
          providerCode: 'google',
          emailAtProvider: email,
          displayName: username,
        });
        await repositoryOf(PrivilegedAccessReviewItemEntity).save({
          reviewId: 9,
          userId: id,
          username,
          email,
          targetCode: 'admin',
          decision: 2,
          decidedBy: 3,
        });
      }
    }

    /** Các module thật chạy trên database giả trong RAM; người 42 và người 7 đều có dữ liệu */
    async function createHarnessWithLinkedModules() {
      const database = createRamDatabase();
      const { dataSource, rowsOf } = database;
      await saveDataOfEveryone(database);

      const identityRepository = new FederatedIdentityRepository(dataSource);
      const linkedHarness = createGovernanceTestHarness(() => ({
        notificationDelivery: buildNotificationDelivery({
          channelsRepo: new NotificationDeliveryRepository(dataSource),
          adapterRegistry: undefined as never,
        }),
        identityProvisioning: buildService(
          IdentityProvisioningService,
          undefined,
          new ScimUserLinkRepository(dataSource),
          undefined,
          new ScimGroupMemberRepository(dataSource),
          new ScimSyncLogService(new ScimSyncLogRepository(dataSource)),
        ),
        federatedIdentity: buildService(
          FederatedIdentityService,
          undefined,
          buildService(FederatedAuthFlowService, undefined, identityRepository),
        ),
        privilegedAccess: buildService(
          PrivilegedAccessService,
          undefined,
          undefined,
          undefined,
          { listAlerts: async () => ({ data: [], meta: { total: 3 } }) },
          buildService(
            PrivilegedReviewsService,
            undefined,
            new PrivilegedAccessReviewItemRepository(dataSource),
          ),
        ),
        notifications: buildService(
          NotificationsService,
          new NotificationsRepository(dataSource),
          new NotificationRecipientsRepository(dataSource),
        ),
      }));

      /** Đếm lại dữ liệu cá nhân mà từng module còn giữ của một người */
      const countKept = async (userId: number) => {
        const kept: Record<string, number> = {};
        for (const contributor of linkedHarness.hookRegistry.listPersonalDataContributors()) {
          if (!LINKED_MODULES.includes(contributor.moduleName)) continue;
          const section = await contributor.collectPersonalData(userId);
          kept[contributor.moduleName] = section.recordCount;
        }
        return kept;
      };
      /** Chép toàn bộ dữ liệu có nhắc tới một người, để so trước và sau khi xóa */
      const everythingAbout = (person: typeof hoa) =>
        [
          NotificationEntity,
          NotificationDeliveryEntity,
          NotificationSuppressionEntity,
          NotificationPushSubscriptionEntity,
          ScimUserLinkEntity,
          ScimGroupMemberEntity,
          ScimSyncLogEntity,
          FederatedIdentityEntity,
          PrivilegedAccessReviewItemEntity,
        ]
          .flatMap((entity) => rowsOf(entity).map((row) => JSON.stringify(row)))
          .filter((row) =>
            [
              person.username,
              person.email,
              encodeURIComponent(person.email),
              person.phone.slice(1),
            ].some((word) => row.includes(word)),
          );
      const requestErasure = () =>
        linkedHarness.governanceService.createDsarRequest({ requestType: 'ERASURE' }, subjectUser);
      const approve = (id: number, dto = {}) =>
        linkedHarness.governanceService.approveDsarRequest(id, dto, dpoOfficer);
      return {
        ...linkedHarness,
        rowsOf,
        identityRepository,
        countKept,
        everythingAbout,
        requestErasure,
        approve,
      };
    }

    it('duyệt xong thì không còn gì về người yêu cầu, dữ liệu người khác giữ nguyên', async () => {
      const { rowsOf, countKept, everythingAbout, requestErasure, approve } =
        await createHarnessWithLinkedModules();
      const keptOfNam = await countKept(7);
      const rowsAboutNam = everythingAbout(nam);
      expect(await countKept(42)).toEqual({
        notifications: 2,
        'notification-delivery': 7,
        'identity-provisioning': 6,
        'federated-identity': 1,
        'privileged-access': 1,
      });

      const request = await requestErasure();
      const result = await approve(request.id);

      expect(result.status).toBe(DSAR_STATUS.COMPLETED);
      expect(await countKept(42)).toEqual(NOTHING_KEPT);
      expect(everythingAbout(hoa)).toEqual([]);
      expect(rowsOf(ScimGroupMemberEntity).map((row) => row['userId'])).toEqual([7]);
      expect(rowsOf(NotificationRecipientEntity).map((row) => row['recipientUserId'])).toEqual([
        7, 7,
      ]);
      expect(rowsOf(NotificationEntity).map((row) => row['title'])).toContain('Lịch nghỉ Tết');
      expect(result.retainedExceptions).toContainEqual(
        expect.objectContaining({ moduleName: 'privileged-access', retainedCount: 3 }),
      );
      expect(await countKept(7)).toEqual(keptOfNam);
      expect(everythingAbout(nam)).toEqual(rowsAboutNam);

      // Trạng thái, chi phí và quyết định rà soát vẫn còn cho báo cáo; tin đang chờ thì bị hủy
      const { SENT, FAILED, SUPPRESSED } = NOTIFICATION_DELIVERY_STATUS;
      const ownDeliveries = rowsOf(NotificationDeliveryEntity).filter(
        (row) => row['recipientUserId'] === 42,
      );
      expect(ownDeliveries.map((row) => row['status'])).toEqual([SENT, FAILED, SUPPRESSED]);
      expect(ownDeliveries[2]).toMatchObject({ nextRetryAt: null, estimatedCost: '350.0000' });
      expect(
        rowsOf(PrivilegedAccessReviewItemEntity).find((row) => row['userId'] === 42),
      ).toMatchObject({ username: 'user_42', email: null, decision: 2, decidedBy: 3 });
    });

    it('xóa phần gửi thông báo và SCIM trước hồ sơ, xóa SSO và rà soát quyền sau hồ sơ', async () => {
      const { hookRegistry } = await createHarnessWithLinkedModules();
      const moduleNames = hookRegistry
        .listPersonalDataContributors()
        .map((contributor) => contributor.moduleName)
        .filter((name) => name === 'users' || LINKED_MODULES.includes(name));

      expect(moduleNames).toEqual([
        'notification-delivery',
        'identity-provisioning',
        'users',
        'federated-identity',
        'privileged-access',
        'notifications',
      ]);
    });

    it('module đang bị tắt vẫn được xóa dữ liệu', async () => {
      for (const moduleName of LINKED_MODULES) {
        defaultModuleStateRegistry.setModuleRuntimeEnabled(moduleName, false);
      }
      const { countKept, requestErasure, approve } = await createHarnessWithLinkedModules();
      const request = await requestErasure();

      await expect(approve(request.id)).resolves.toMatchObject({ status: DSAR_STATUS.COMPLETED });
      expect(await countKept(42)).toEqual(NOTHING_KEPT);
    });

    it('database từ chối giữa chừng thì báo lỗi, duyệt lại thì xóa nốt', async () => {
      const { governanceService, identityRepository, countKept, requestErasure, approve } =
        await createHarnessWithLinkedModules();
      const request = await requestErasure();
      const deleteLinks = identityRepository.hardDeleteByUserId.bind(identityRepository);
      const databaseDown = new Error('cannot delete');
      identityRepository.hardDeleteByUserId = async () => Promise.reject(databaseDown);

      await expect(approve(request.id)).rejects.toBe(databaseDown);
      await expect(
        governanceService.getDsarRequestById(request.id, dpoOfficer),
      ).resolves.toMatchObject({ status: DSAR_STATUS.PENDING_APPROVAL });

      identityRepository.hardDeleteByUserId = deleteLinks;
      await expect(approve(request.id)).resolves.toMatchObject({ status: DSAR_STATUS.COMPLETED });
      expect(await countKept(42)).toEqual(NOTHING_KEPT);
    });

    it('hồ sơ được giữ lại thì vẫn chặn gửi tới email, số điện thoại đó và báo là còn giữ', async () => {
      const { countKept, requestErasure, approve } = await createHarnessWithLinkedModules();
      const request = await requestErasure();
      const result = await approve(request.id, {
        excludedDataTypeCodes: ['users.personal_profile'],
      });

      expect(result.status).toBe(DSAR_STATUS.PARTIALLY_COMPLETED);
      expect(result.retainedExceptions).toContainEqual(
        expect.objectContaining({
          moduleName: 'notification-delivery',
          reasonCode: 'ADDRESS_STILL_IN_USE',
          retainedCount: 2,
        }),
      );
      expect(await countKept(42)).toEqual({ ...NOTHING_KEPT, 'notification-delivery': 2 });
    });
  });
});
