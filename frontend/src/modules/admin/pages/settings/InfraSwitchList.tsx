import React from 'react';
import { ServerCog } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import type { InfraKey, InfraSwitch } from '@core/services/module-switch.api';
import { Panel } from '@core/ui/blocks';
import { Badge, Switch } from '@core/ui/primitives';

interface InfraSwitchListProps {
  capabilities: readonly InfraSwitch[];
  nameOf: (code: string) => string;
  disabled: boolean;
  onSwitch: (key: InfraKey, enabled: boolean) => void;
}

/** Công tắc hạ tầng (Redis, hàng đợi, kho tệp…) dùng chung cho nhiều module. */
export const InfraSwitchList: React.FC<InfraSwitchListProps> = ({ capabilities, nameOf, disabled, onSwitch }) => {
  const { t } = useLocale();
  return (
    <Panel
      flush
      title={t('admin.settings.switches.infraTitle')}
      icon={<ServerCog className="size-4" />}
      hint={t('admin.settings.switches.infraHint')}
    >
      <ul className="divide-y divide-border">
        {capabilities.map((infra) => {
          const infraName = nameOf(`infra:${infra.key}`);
          const isOn = infra.bootEnabled && infra.runtimeEnabled;
          return (
            <li key={infra.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-2xs text-muted">
                <span className="text-xs font-semibold text-fg">{infraName}</span>
                {!infra.bootEnabled && <Badge size="xs">{t('admin.settings.switches.offByDeploy')}</Badge>}
                {isOn && !infra.effectiveEnabled && (
                  <Badge tone="warn" size="xs">
                    {t('admin.settings.switches.stoppedByInfra')}
                  </Badge>
                )}
                {infra.requiresRestart && <span>{t('admin.settings.switches.restartNote')}</span>}
                {!isOn && infra.disabledReason && (
                  <span>{t('admin.settings.switches.reason', { reason: infra.disabledReason })}</span>
                )}
              </div>
              <Switch
                aria-label={infraName}
                checked={isOn}
                disabled={disabled || !infra.bootEnabled}
                onCheckedChange={(enabled) => onSwitch(infra.key, enabled)}
              />
            </li>
          );
        })}
      </ul>
    </Panel>
  );
};
