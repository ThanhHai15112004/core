import React, { useMemo, useState } from 'react';
import { Blocks } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import type { ModuleSwitch } from '@core/services/module-switch.api';
import { DataTable, Panel, SearchInput, type ColumnDef } from '@core/ui/blocks';
import { Badge, Hint, Switch } from '@core/ui/primitives';

interface ModuleSwitchTableProps {
  modules: readonly ModuleSwitch[];
  nameOf: (code: string) => string;
  disabled: boolean;
  onSwitch: (name: string, enabled: boolean) => void;
}

/** Module đang tắt mà chưa cài hoặc thiếu hạ tầng thì chưa bật được. */
function canTurnOn(module: ModuleSwitch): boolean {
  return !module.notInstalled && module.missingInfra.length === 0;
}

/** Bảng mọi module: tên, tình trạng cần chú ý và công tắc. */
export const ModuleSwitchTable: React.FC<ModuleSwitchTableProps> = ({ modules, nameOf, disabled, onSwitch }) => {
  const { t } = useLocale();
  const [search, setSearch] = useState('');

  const visibleModules = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return modules.filter((module) =>
      [module.name, module.displayName, module.description ?? ''].some((text) =>
        text.toLowerCase().includes(keyword),
      ),
    );
  }, [modules, search]);

  const columns: ColumnDef<ModuleSwitch>[] = [
    {
      accessorKey: 'displayName',
      header: t('admin.settings.switches.colModule'),
      cell: ({ row: { original: module } }) => (
        <div className="min-w-0">
          <div className="text-xs font-semibold text-fg">{module.displayName}</div>
          <div className="line-clamp-2 text-2xs text-muted" title={module.description ?? undefined}>
            {module.description ?? module.name}
          </div>
        </div>
      ),
    },
    {
      id: 'note',
      header: t('admin.settings.switches.colNote'),
      enableSorting: false,
      cell: ({ row }) => <ModuleNote module={row.original} nameOf={nameOf} />,
    },
    {
      id: 'switch',
      accessorFn: (module) => module.effectiveEnabled,
      header: t('admin.settings.switches.colSwitch'),
      meta: { align: 'right', width: '96px' },
      cell: ({ row: { original: module } }) => (
        <Switch
          aria-label={module.displayName}
          checked={module.effectiveEnabled}
          disabled={disabled || module.isLocked || (!module.effectiveEnabled && !canTurnOn(module))}
          onCheckedChange={(enabled) => onSwitch(module.name, enabled)}
        />
      ),
    },
  ];

  return (
    <Panel
      flush
      title={t('admin.settings.switches.modulesTitle')}
      icon={<Blocks className="size-4" />}
      actions={<SearchInput value={search} onChange={setSearch} className="w-56" />}
    >
      <DataTable
        data={visibleModules}
        columns={columns}
        getRowId={(module) => module.name}
        emptyMessage={t('admin.settings.switches.empty')}
        maxHeight={560}
      />
    </Panel>
  );
};

/** Điều cần biết về một module: bắt buộc, chưa cài (và cách cài), thiếu hạ tầng, lý do tắt. */
const ModuleNote: React.FC<{ module: ModuleSwitch; nameOf: (code: string) => string }> = ({ module, nameOf }) => {
  const { t } = useLocale();
  if (module.isLocked) {
    return (
      <Hint content={t('admin.settings.switches.lockedHint')}>
        <Badge tone="info" size="xs">
          {t('admin.settings.switches.locked')}
        </Badge>
      </Hint>
    );
  }
  if (module.notInstalled) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted">
        <Badge size="xs">{t('admin.settings.switches.notInstalled')}</Badge>
        <span>{t('admin.settings.switches.notInstalledHint')}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted">
      {module.missingInfra.length > 0 && (
        <Badge tone="warn" size="xs">
          {t('admin.settings.switches.missingInfra', {
            infra: module.missingInfra.map((key) => nameOf(`infra:${key}`)).join(', '),
          })}
        </Badge>
      )}
      {!module.effectiveEnabled && module.disabledReason && (
        <span>{t('admin.settings.switches.reason', { reason: module.disabledReason })}</span>
      )}
    </div>
  );
};
