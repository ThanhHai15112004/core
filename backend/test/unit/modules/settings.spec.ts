import { jest } from '@jest/globals';
import { CoreI18nService, LocaleContext } from '@packages/i18n/index.js';
import {
  FEATURE_FLAG_STATUS,
  FeatureFlagRegistryService,
  MENU_POSITION,
  MENU_TYPE,
  MenuRegistryService,
  SEQUENCE_RESET_POLICY,
  SETTING_VALUE_TYPE,
  SequenceRegistryService,
  SettingRegistryService,
} from '@packages/kernel/index.js';
import type { MenuRepository } from '../../../src/modules/navigation/repositories/menu.repository.js';
import { FieldEncryptionService } from '@packages/security/index.js';
import {
  FEATURE_FLAGS_AUDIT_META,
  FeatureFlagsService,
} from '../../../src/modules/feature-flags/index.js';
import { I18nManagementService } from '../../../src/modules/localization/index.js';
import { MenusService } from '../../../src/modules/navigation/index.js';
import type { SequencesService } from '../../../src/modules/sequences/index.js';
import { createInMemorySequencesService } from '../../fixtures/in-memory-sequences.fixture.js';
import { SETTINGS_AUDIT_META, SettingsService } from '../../../src/modules/settings/index.js';

describe('SettingsModule — 5 Sub-domains & Helpers Unit Tests', () => {
  let settingRegistry: SettingRegistryService;
  let flagRegistry: FeatureFlagRegistryService;
  let sequenceRegistry: SequenceRegistryService;
  let menuRegistry: MenuRegistryService;
  let encryptionService: FieldEncryptionService;

  let settingsService: SettingsService;
  let featureFlagsService: FeatureFlagsService;
  let i18nService: I18nManagementService;
  let sequencesService: SequencesService;
  let menusService: MenusService;

  beforeEach(() => {
    settingRegistry = new SettingRegistryService();
    flagRegistry = new FeatureFlagRegistryService();
    flagRegistry.setInstalledModules(['settings', 'users', 'roles', 'organizations', 'files']);
    sequenceRegistry = new SequenceRegistryService();
    menuRegistry = new MenuRegistryService();
    menuRegistry.setInstalledModules(['settings', 'users', 'roles', 'organizations', 'files']);
    encryptionService = new FieldEncryptionService();

    settingsService = new SettingsService(
      null,
      null,
      null,
      null,
      settingRegistry,
      encryptionService,
      null,
      null,
      null,
      new CoreI18nService(),
    );
    featureFlagsService = new FeatureFlagsService(null, null, flagRegistry, null, null);
    i18nService = new I18nManagementService(null, null, null, null, null);
    sequencesService = createInMemorySequencesService(sequenceRegistry);
    menusService = new MenusService(null, menuRegistry, null, null);
  });

  it('1. SystemSettings: creates setting group, sensitive setting with AES-256-GCM masking, scope overrides & history', async () => {
    expect(SETTINGS_AUDIT_META.MODULE).toBe('settings');

    const group = await settingsService.createGroup({
      code: 'payment',
      module: 'settings',
      name: 'Cấu hình Thanh toán',
      description: 'Tham số cổng thanh toán',
      sortOrder: 1,
    });
    expect(group.code).toBe('payment');

    const created = await settingsService.createSetting({
      key: 'payment.stripe_secret_key',
      groupCode: 'payment',
      module: 'settings',
      name: 'Stripe Secret Key',
      valueType: SETTING_VALUE_TYPE.TEXT,
      defaultValue: 'sk_test_default',
      value: 'sk_live_secret_123456',
      isSensitive: true,
      allowUnitOverride: true,
    });

    expect(created.key).toBe('payment.stripe_secret_key');
    expect(created.isSensitive).toBe(true);
    expect(created.value).toBe('••••••••');

    const decrypted = await settingsService.getDecryptedValue<string>('payment.stripe_secret_key');
    expect(decrypted).toBe('sk_live_secret_123456');

    await settingsService.updateSettingValue('payment.stripe_secret_key', {
      value: 'sk_unit_override_999',
      environment: 'PRODUCTION',
      organizationUnitId: 5,
      reason: 'Override cho chi nhánh 5',
    });

    const history = await settingsService.listHistory({ settingKey: 'payment.stripe_secret_key' });
    expect(history.length).toBeGreaterThanOrEqual(2);
  });

  it('2. FeatureFlags: creates, toggles, evaluates targeting rules and records history', async () => {
    expect(FEATURE_FLAGS_AUDIT_META.MODULE).toBe('feature-flags');
    const flag = await featureFlagsService.createFeatureFlag({
      key: 'users.smart_export_v2',
      module: 'users',
      name: 'Xuất dữ liệu thông minh V2',
      description: 'Cho phép xuất báo cáo nâng cao',
      isEnabled: true,
      rolloutPercentage: 100,
      targetRoles: ['SUPER_ADMIN'],
      targetUserIds: ['42'],
      targetOrganizationUnitIds: [],
    });

    expect(flag.key).toBe('users.smart_export_v2');
    expect(flag.isEnabled).toBe(true);
    expect(flag.status).toBe(FEATURE_FLAG_STATUS.ACTIVE);

    const evalAllowed = await featureFlagsService.evaluate('users.smart_export_v2', {
      userId: '42',
      roles: ['STAFF'],
    });
    expect(evalAllowed.enabled).toBe(true);

    const toggled = await featureFlagsService.toggleFeatureFlag('users.smart_export_v2', {
      isEnabled: false,
      reason: 'Tạm dừng bảo trì',
    });
    expect(toggled.isEnabled).toBe(false);

    const history = await featureFlagsService.listHistory({ flagKey: 'users.smart_export_v2' });
    expect(history.length).toBe(2);
  });

  it('3. I18nManagement: lists and manages locales, timezones, and runtime translations', async () => {
    await i18nService.syncDatabaseCatalog();
    const locales = await i18nService.listLocales();
    expect(locales.length).toBeGreaterThanOrEqual(2);

    const createdLocale = await i18nService.createLocale({
      code: 'ja',
      bcp47Tag: 'ja-JP',
      name: 'Japanese',
      nativeName: '日本語',
      direction: 'ltr',
      dateFormat: 'YYYY/MM/DD',
      datetimeFormat: 'YYYY/MM/DD HH:mm',
      currencyCode: 'JPY',
      numberDecimalSeparator: '.',
      numberGroupSeparator: ',',
      isDefault: false,
      sortOrder: 3,
      status: 1,
    });
    expect(createdLocale.code).toBe('ja');

    const upsertedTrans = await i18nService.upsertTranslation({
      locale: 'vi',
      namespace: 'settings',
      key: 'settings.test.greeting',
      value: 'Xin chào hệ thống cấu hình',
      status: 1,
    });
    expect(upsertedTrans.value).toBe('Xin chào hệ thống cấu hình');
  });

  it('4. Sequences: creates sequence rule, previews without incrementing, and allocates next batch', async () => {
    const created = await sequencesService.createSequenceRule({
      key: 'users.custom_contract_code',
      module: 'users',
      name: 'Mã hợp đồng nhân sự',
      prefix: 'EMP',
      separator: '-',
      paddingLength: 5,
      startValue: 1,
      step: 1,
      resetPolicy: SEQUENCE_RESET_POLICY.YEARLY,
      scopeByUnit: false,
    });

    expect(created.key).toBe('users.custom_contract_code');
    expect(created.samplePreview).toContain('EMP-');

    const preview = await sequencesService.preview({
      key: 'users.custom_contract_code',
      prefix: 'NV',
      paddingLength: 4,
    });
    expect(preview.sampleCode).toContain('NV-');

    const next1 = await sequencesService.nextCode('users.custom_contract_code');
    const next2 = await sequencesService.nextCode('users.custom_contract_code');
    expect(next1.sequenceNumber).toBe(1);
    expect(next2.sequenceNumber).toBe(2);
  });

  it('5. DynamicMenus: creates hierarchical menus, toggles cascade status, and builds authorized tree', async () => {
    const parent = await menusService.createMenu({
      code: 'ADMIN_ROOT',
      module: 'settings',
      name: 'Quản trị hệ thống',
      type: MENU_TYPE.GROUP,
      position: MENU_POSITION.SIDEBAR,
      numOrder: 1,
    });
    expect(parent.level).toBe(1);

    const child = await menusService.createMenu({
      code: 'ADMIN_SETTINGS',
      module: 'settings',
      name: 'Cấu hình chung',
      type: MENU_TYPE.ITEM,
      link: '/settings',
      parentCode: 'ADMIN_ROOT',
      position: MENU_POSITION.SIDEBAR,
      key: 'settings.read',
      numOrder: 1,
    });
    expect(child.level).toBe(2);

    const tree = await menusService.getAuthorizedMenuTree({
      position: MENU_POSITION.SIDEBAR,
      permissions: ['settings.read'],
    });
    expect(tree.items.length).toBeGreaterThanOrEqual(1);

    const toggled = await menusService.toggleMenu('ADMIN_ROOT', {
      status: 0,
      cascadeChildren: true,
    });
    expect(toggled.status).toBe(0);
    const childAfterToggle = await menusService.getMenuByCode('ADMIN_SETTINGS');
    expect(childAfterToggle.status).toBe(0);
  });

  it('6. SystemSettings i18n: localizes groups, settings and cached resolve() by LocaleContext', async () => {
    const groupsVi = await LocaleContext.run('vi', () =>
      settingsService.listGroups({ q: 'email' }),
    );
    const emailVi = groupsVi.find((g) => g.code === 'email');
    expect(emailVi?.name).toBe('Cấu hình Email & Thông báo');

    const groupsEn = await LocaleContext.run('en', () =>
      settingsService.listGroups({ q: 'email' }),
    );
    const emailEn = groupsEn.find((g) => g.code === 'email');
    expect(emailEn?.name).toBe('Email & SMTP');
    expect(emailEn?.labels?.en).toBe('Email & SMTP');

    const listEn = await LocaleContext.run('en', () =>
      settingsService.listSettings({ groupCode: 'exports', q: 'Default Max Export Rows' }),
    );
    const exportMaxEn =
      listEn.find((s) => s.key === 'exports.default_max_rows') ??
      (await LocaleContext.run('en', () =>
        settingsService.getSettingByKey('exports.default_max_rows'),
      ));
    expect(exportMaxEn.name).toBe('Default Max Export Rows');
    expect(exportMaxEn.description).toBe(
      'Maximum rows regular users may export in a single request.',
    );

    const resolvedVi = await LocaleContext.run('vi', () =>
      settingsService.resolve('exports.default_max_rows'),
    );
    expect(resolvedVi.name).toBe('Số bản ghi xuất tối đa mặc định');
    expect(resolvedVi.fromCache).toBe(false);

    // Second resolve hits L1 cache but still translates to English for the active request locale
    const resolvedEnCached = await LocaleContext.run('en', () =>
      settingsService.resolve('exports.default_max_rows'),
    );
    expect(resolvedEnCached.fromCache).toBe(true);
    expect(resolvedEnCached.name).toBe('Default Max Export Rows');
    expect(resolvedEnCached.description).toBe(
      'Maximum rows regular users may export in a single request.',
    );
  });

  it('keeps menus in memory unchanged and reports the error when the database rejects a save', async () => {
    const failingRepo = {
      findByCode: async () => ({ id: 1 }),
      saveEntity: async () => {
        throw new Error('database down');
      },
    } as unknown as MenuRepository;
    await menusService.createMenu({ code: 'KEEP_ME', name: 'Giữ nguyên', type: MENU_TYPE.GROUP });
    const service = new MenusService(failingRepo, menuRegistry, null, null);

    await expect(
      service.createMenu({ code: 'NOT_SAVED', name: 'Không lưu được', type: MENU_TYPE.GROUP }),
    ).rejects.toThrow('database down');
    expect(menuRegistry.getMenuByCode('NOT_SAVED')).toBeFalsy();

    await expect(service.toggleMenu('KEEP_ME', { status: 0 })).rejects.toThrow('database down');
    expect(menuRegistry.getMenuByCode('KEEP_ME')?.status).toBe(1);
  });

  it('reads the settings tables once when resolving many keys', async () => {
    await settingsService.createGroup({ code: 'batch', name: 'Batch' });
    for (const key of ['batch.first', 'batch.second']) {
      await settingsService.createSetting({
        key,
        groupCode: 'batch',
        name: key,
        valueType: SETTING_VALUE_TYPE.TEXT,
        defaultValue: 'x',
      });
    }
    const reload = jest.spyOn(
      settingsService as unknown as { hydrateRegistryFromDbSafe: () => Promise<void> },
      'hydrateRegistryFromDbSafe',
    );

    const results = await settingsService.resolveMany({ keys: ['batch.first', 'batch.second'] });

    expect(results).toHaveLength(2);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
