import React from 'react';
import { useLocale } from '@core/i18n/index';
import type { ModuleGroup, ModuleGroupKey, ModuleSwitch } from '@core/services/module-switch.api';
import { Badge, Switch } from '@core/ui/primitives';

interface ModuleGroupCardsProps {
  groups: readonly ModuleGroup[];
  modules: readonly ModuleSwitch[];
  disabled: boolean;
  onSwitch: (key: ModuleGroupKey, enabled: boolean) => void;
}

/** Mỗi nhóm module một thẻ: một công tắc cho cả nhóm, số module đang bật và tên từng module. */
export const ModuleGroupCards: React.FC<ModuleGroupCardsProps> = ({ groups, modules, disabled, onSwitch }) => {
  const { t } = useLocale();
  const moduleByName = new Map(modules.map((module) => [module.name, module]));

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {groups.map((group) => {
        const groupName = t(`admin.settings.switches.groups.${group.key}.name`);
        return (
          <section
            key={group.key}
            className="flex flex-col gap-3 rounded-bento border border-border bg-panel p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-fg">{groupName}</h3>
                <p className="mt-0.5 text-xs text-muted">
                  {t(`admin.settings.switches.groups.${group.key}.hint`)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs tabular-nums text-muted">
                  {t('admin.settings.switches.groupCount', {
                    on: group.enabledCount,
                    total: group.modules.length,
                  })}
                </span>
                <Switch
                  aria-label={groupName}
                  checked={group.isEnabled}
                  disabled={disabled || group.modules.length === 0}
                  onCheckedChange={(enabled) => onSwitch(group.key, enabled)}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {group.modules.map((name) => {
                const module = moduleByName.get(name);
                return (
                  <Badge
                    key={name}
                    tone={module?.effectiveEnabled ? 'ok' : 'unknown'}
                    size="xs"
                    className="max-w-full shrink"
                  >
                    <span className="truncate">{module?.displayName ?? name}</span>
                  </Badge>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
