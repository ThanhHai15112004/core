import { Global, Module, Optional } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CoreI18nService } from '@packages/i18n/index.js';
import { MODULE_STATES_PUBLIC_SERVICE, SETTINGS_PUBLIC_SERVICE } from './contracts/index.js';
import { ModuleStatesController } from './controllers/module-states.controller.js';
import { SettingsController } from './controllers/settings.controller.js';
import { SettingGroupEntity } from './entities/setting-group.entity.js';
import { SystemModuleStateEntity } from './entities/system-module-state.entity.js';
import { SystemSettingHistoryEntity } from './entities/system-setting-history.entity.js';
import { SystemSettingScopeEntity } from './entities/system-setting-scope.entity.js';
import { SystemSettingEntity } from './entities/system-setting.entity.js';
import enSettings from './locales/en/settings.json' with { type: 'json' };
import viSettings from './locales/vi/settings.json' with { type: 'json' };
import { SettingGroupRepository } from './repositories/setting-group.repository.js';
import { SystemModuleStateRepository } from './repositories/system-module-state.repository.js';
import { SystemSettingHistoryRepository } from './repositories/system-setting-history.repository.js';
import { SystemSettingScopeRepository } from './repositories/system-setting-scope.repository.js';
import { SystemSettingRepository } from './repositories/system-setting.repository.js';
import { ModuleStatesService } from './services/module-states.service.js';
import { SettingsService } from './services/settings.service.js';

new CoreI18nService().registerNamespace('settings', { vi: viSettings, en: enSettings });

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      SettingGroupEntity,
      SystemSettingEntity,
      SystemSettingScopeEntity,
      SystemSettingHistoryEntity,
      SystemModuleStateEntity,
    ]),
  ],
  controllers: [ModuleStatesController, SettingsController],
  providers: [
    SettingGroupRepository,
    SystemSettingRepository,
    SystemSettingScopeRepository,
    SystemSettingHistoryRepository,
    SystemModuleStateRepository,
    SettingsService,
    ModuleStatesService,
    {
      provide: SETTINGS_PUBLIC_SERVICE,
      useExisting: SettingsService,
    },
    {
      provide: MODULE_STATES_PUBLIC_SERVICE,
      useExisting: ModuleStatesService,
    },
  ],
  exports: [
    SettingsService,
    ModuleStatesService,
    SETTINGS_PUBLIC_SERVICE,
    MODULE_STATES_PUBLIC_SERVICE,
  ],
})
export class SettingsModule {
  constructor(@Optional() i18n?: CoreI18nService) {
    i18n?.registerNamespace('settings', { vi: viSettings, en: enSettings });
  }
}
