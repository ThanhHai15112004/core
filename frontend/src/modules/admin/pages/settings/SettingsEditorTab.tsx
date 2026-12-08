import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  FolderCog,
  History,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import {
  Button,
  Hint,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import type { SystemSettingSummary } from '../../../settings/types/settings.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminSettingsApi } from '../../services/admin-settings.api';
import {
  CreateSettingDialog,
  SettingGroupDialog,
  SettingHistoryDrawer,
} from './SettingDialogs';
import {
  SETTING_ENVIRONMENTS,
  parseSubmittedSetting,
  serializeEditableSetting,
} from './setting-helpers';

const ALL_GROUPS = '__all__';
const GLOBAL_UNIT = '__global__';

export const SettingsEditorTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission('settings.manage');
  const canReadOrgs = hasPermission('organizations.read');

  const [selectedGroup, setSelectedGroup] = useState<string>(ALL_GROUPS);
  const [searchInput, setSearchInput] = useState('');
  const deferredSearch = useDeferredValue(searchInput);
  const [environment, setEnvironment] = useState<string>('GLOBAL');
  const [orgUnitFilter, setOrgUnitFilter] = useState<string>('');

  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [changeReason, setChangeReason] = useState('');
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [settingModalOpen, setSettingModalOpen] = useState(false);
  const [historySetting, setHistorySetting] = useState<SystemSettingSummary | null>(null);

  const envParam = environment === 'GLOBAL' ? undefined : environment;
  const orgParam = orgUnitFilter ? Number(orgUnitFilter) : undefined;

  const { data: groupsData, refetch: refetchGroups } = useLiveQuery(
    ['admin', 'settings', 'groups'],
    () => adminSettingsApi.listGroups(),
  );

  const {
    data: settingsData,
    isFetching,
    refetch: refetchSettings,
  } = useLiveQuery(
    ['admin', 'settings', 'list', envParam ?? 'GLOBAL', orgParam ?? 0],
    () =>
      adminSettingsApi.listSettings({
        ...(envParam ? { environment: envParam } : {}),
        ...(orgParam ? { organizationUnitId: orgParam } : {}),
      }),
  );

  const { data: orgUnits } = useLiveQuery(
    ['admin', 'settings', 'org-units'],
    () => adminSettingsApi.listOrganizationUnits(),
    { enabled: canReadOrgs },
  );

  const groups = useMemo(() => groupsData ?? [], [groupsData]);
  const allSettings = useMemo(() => settingsData ?? [], [settingsData]);

  const filteredSettings = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return allSettings.filter((s) => {
      if (selectedGroup !== ALL_GROUPS && s.groupCode !== selectedGroup) return false;
      if (q) {
        return (
          s.key.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.module.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allSettings, selectedGroup, deferredSearch]);

  const stats = useMemo(() => {
    const sensitiveCount = allSettings.filter((s) => s.isSensitive).length;
    const overriddenCount = allSettings.filter((s) => s.resolvedSource !== 'DEFAULT').length;
    return {
      groupsCount: groups.length,
      totalCount: allSettings.length,
      sensitiveCount,
      overriddenCount,
    };
  }, [groups.length, allSettings]);

  const refreshAll = () => {
    void refetchGroups();
    void refetchSettings();
  };

  const { mutate: runSync, isPending: syncing } = useAppMutation({
    mutationFn: () => adminSettingsApi.syncSettingsManifests(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.settings.toast.synced', {
          groups: res.totalGroups,
          settings: res.totalSettings,
        }),
      );
      refreshAll();
    },
  });

  const { mutate: saveBatch, isPending: savingBatch } = useAppMutation({
    mutationFn: () => {
      const items = Object.entries(drafts).map(([key, rawVal]) => {
        const setting = allSettings.find((s) => s.key === key);
        const parsed = setting ? parseSubmittedSetting(rawVal, setting.valueTypeName) : rawVal;
        return {
          key,
          value: parsed,
          ...(envParam ? { environment: envParam } : {}),
          ...(orgParam ? { organizationUnitId: orgParam } : {}),
        };
      });
      return adminSettingsApi.bulkUpdateSettings({
        ...(envParam ? { environment: envParam } : {}),
        ...(orgParam ? { organizationUnitId: orgParam } : {}),
        ...(changeReason.trim() ? { reason: changeReason.trim() } : {}),
        items,
      });
    },
    success: false,
    onSuccess: (updated) => {
      toast.success(t('admin.settings.toast.batchSaved', { count: updated.length }));
      setDrafts({});
      setChangeReason('');
      void refetchSettings();
    },
  });

  const { mutate: resetScope } = useAppMutation({
    mutationFn: (key: string) =>
      adminSettingsApi.removeScopeOverride(key, {
        ...(envParam ? { environment: envParam } : {}),
        ...(orgParam ? { organizationUnitId: orgParam } : {}),
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.settings.toast.scopeReset'));
      void refetchSettings();
    },
  });

  const setDraftValue = (setting: SystemSettingSummary, nextVal: unknown) => {
    setDrafts((prev) => ({ ...prev, [setting.key]: nextVal }));
  };

  const draftKeys = Object.keys(drafts);
  const hasScopedContext = Boolean(envParam || orgParam);

  return (
    <div className="space-y-4">
      {/* 4 Bento KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.settings.kpi.totalGroups')}</span>
            <FolderCog className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(stats.groupsCount, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.settings.kpi.totalSettings')}</span>
            <SlidersHorizontal className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(stats.totalCount, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.settings.kpi.sensitiveCount')}</span>
            <Lock className="size-4 text-warn-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(stats.sensitiveCount, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.settings.kpi.overriddenCount')}</span>
            <Layers className="size-4 text-ok-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(stats.overriddenCount, locale)}
          </div>
        </div>
      </div>

      {/* Scope & Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('admin.settings.filters.searchPlaceholder')}
            className="h-8 w-48 text-xs sm:w-56"
          />

          <Select
            value={environment}
            onValueChange={(v) => {
              setEnvironment(v);
              setDrafts({});
            }}
          >
            <SelectTrigger size="sm" className="w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SETTING_ENVIRONMENTS.map((env) => (
                <SelectItem key={env} value={env}>
                  {env}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={orgUnitFilter || GLOBAL_UNIT}
            onValueChange={(v) => {
              setOrgUnitFilter(v === GLOBAL_UNIT ? '' : v);
              setDrafts({});
            }}
          >
            <SelectTrigger size="sm" className="w-44 text-xs [&>span]:truncate">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={GLOBAL_UNIT}>{t('admin.settings.filters.globalUnit')}</SelectItem>
              {(orgUnits ?? []).map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Hint content={t('admin.settings.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={refreshAll}
              aria-label={t('admin.settings.actions.refresh')}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} />
            </Button>
          </Hint>

          {canManage && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={syncing}
                onClick={() => runSync(undefined)}
              >
                <Sparkles />
                <span>{t('admin.settings.actions.sync')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setGroupModalOpen(true)}
              >
                <Plus />
                <span>{t('admin.settings.actions.newGroup')}</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setSettingModalOpen(true)}
              >
                <Plus />
                <span>{t('admin.settings.actions.newSetting')}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Unsaved Batch Save Bar */}
      {canManage && draftKeys.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/40 bg-accent-soft px-4 py-3 text-xs">
          <span className="font-semibold text-fg">
            {t('admin.settings.editor.batchTitle', { count: draftKeys.length })}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={changeReason}
              onChange={(e) => setChangeReason(e.target.value)}
              placeholder={t('admin.settings.editor.reasonPlaceholder')}
              className="h-8 w-52 bg-panel text-xs"
            />
            <Button type="button" variant="outline" size="sm" onClick={() => setDrafts({})}>
              <RotateCcw />
              <span>{t('admin.settings.actions.discard')}</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={savingBatch}
              onClick={() => saveBatch(undefined)}
            >
              <Save />
              <span>{t('admin.settings.actions.saveBatch', { count: draftKeys.length })}</span>
            </Button>
          </div>
        </div>
      )}

      {/* Master-Detail 2-Column Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Groups List */}
        <div className="overflow-hidden rounded-2xl border border-border bg-panel lg:col-span-4">
          <div className="border-b border-border px-4 py-3 text-xs font-semibold text-fg">
            {t('admin.settings.editor.groupsTitle')}
          </div>
          <div className="max-h-[620px] space-y-1 overflow-y-auto p-2.5">
            <button
              type="button"
              onClick={() => setSelectedGroup(ALL_GROUPS)}
              className={cn(
                'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition-colors',
                selectedGroup === ALL_GROUPS
                  ? 'bg-accent-soft font-semibold text-accent-soft-fg'
                  : 'text-fg hover:bg-panel-2',
              )}
            >
              <span>{t('admin.settings.filters.allGroups')}</span>
              <span className="rounded-md bg-bg px-2 py-0.5 text-2xs text-muted tabular-nums">
                {formatNumber(allSettings.length, locale)}
              </span>
            </button>

            {groups.map((grp) => {
              const active = selectedGroup === grp.code;
              return (
                <button
                  key={grp.code}
                  type="button"
                  onClick={() => setSelectedGroup(grp.code)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition-colors',
                    active ? 'bg-accent-soft text-accent-soft-fg' : 'text-fg hover:bg-panel-2',
                  )}
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{grp.name}</div>
                    <div className="truncate font-mono text-2xs text-muted">
                      {`${grp.module} · ${grp.code}`}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-bg px-2 py-0.5 text-2xs font-medium text-fg-2 tabular-nums">
                    {formatNumber(grp.settingCount, locale)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Settings List */}
        <div className="overflow-hidden rounded-2xl border border-border bg-panel lg:col-span-8">
          <div className="divide-y divide-border">
            {filteredSettings.length === 0 ? (
              <div className="py-16 text-center text-xs text-muted">
                {t('admin.settings.editor.empty')}
              </div>
            ) : (
              filteredSettings.map((setting) => {
                const isDirty = Object.prototype.hasOwnProperty.call(drafts, setting.key);
                const currentVal = isDirty ? drafts[setting.key] : setting.value;
                const revealed = Boolean(revealedKeys[setting.key]);
                const enumOptions = setting.validationRules?.enumOptions ?? [];

                return (
                  <div
                    key={setting.key}
                    className={cn(
                      'flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between',
                      isDirty && 'bg-accent-soft/40',
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-fg">{setting.name}</span>
                        {setting.isSensitive && (
                          <span className="inline-flex items-center gap-1 rounded bg-pastel-amber-bg px-1.5 py-0.5 text-2xs font-medium text-pastel-amber-fg">
                            <Lock className="size-2.5" />
                            <span>{'SECRET'}</span>
                          </span>
                        )}
                        <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-2xs text-muted">
                          {t('admin.settings.editor.sourcePrefix', {
                            source: setting.resolvedSource,
                          })}
                        </span>
                      </div>
                      <div className="font-mono text-2xs text-muted">{setting.key}</div>
                      {setting.description && (
                        <div className="text-2xs text-fg-2">{setting.description}</div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {setting.valueTypeName === 'BOOLEAN' ? (
                        <div className="flex items-center gap-2">
                          <Switch
                            disabled={!canManage}
                            checked={Boolean(currentVal)}
                            onCheckedChange={(checked) => setDraftValue(setting, checked)}
                          />
                        </div>
                      ) : enumOptions.length > 0 ? (
                        <Select
                          disabled={!canManage}
                          value={String(currentVal ?? '')}
                          onValueChange={(v) => setDraftValue(setting, v)}
                        >
                          <SelectTrigger size="sm" className="w-48 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {enumOptions.map((opt) => (
                              <SelectItem key={String(opt)} value={String(opt)}>
                                {String(opt)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : setting.isSensitive ? (
                        <div className="flex items-center gap-1">
                          <Input
                            type={revealed ? 'text' : 'password'}
                            disabled={!canManage}
                            value={serializeEditableSetting(currentVal, setting.valueTypeName)}
                            onChange={(e) => setDraftValue(setting, e.target.value)}
                            className="h-8 w-48 font-mono text-xs"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() =>
                              setRevealedKeys((prev) => ({
                                ...prev,
                                [setting.key]: !prev[setting.key],
                              }))
                            }
                            aria-label={t('admin.settings.modals.isSensitive')}
                          >
                            {revealed ? <EyeOff /> : <Eye />}
                          </Button>
                        </div>
                      ) : (
                        <Input
                          type={setting.valueTypeName === 'NUMBER' ? 'number' : 'text'}
                          disabled={!canManage}
                          value={serializeEditableSetting(currentVal, setting.valueTypeName)}
                          onChange={(e) => setDraftValue(setting, e.target.value)}
                          className="h-8 w-52 text-xs"
                        />
                      )}

                      {canManage && hasScopedContext && (
                        <Hint content={t('admin.settings.actions.resetScope')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => resetScope(setting.key)}
                            aria-label={t('admin.settings.actions.resetScope')}
                          >
                            <RotateCcw />
                          </Button>
                        </Hint>
                      )}

                      <Hint content={t('admin.settings.actions.viewHistory')}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setHistorySetting(setting)}
                          aria-label={t('admin.settings.actions.viewHistory')}
                        >
                          <History />
                        </Button>
                      </Hint>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <SettingGroupDialog
        open={groupModalOpen}
        onOpenChange={setGroupModalOpen}
        onCreated={(grp) => {
          setSelectedGroup(grp.code);
          refreshAll();
        }}
      />

      <CreateSettingDialog
        open={settingModalOpen}
        onOpenChange={setSettingModalOpen}
        groups={groups}
        defaultGroupCode={selectedGroup === ALL_GROUPS ? groups[0]?.code ?? '' : selectedGroup}
        onCreated={refreshAll}
      />

      <SettingHistoryDrawer
        setting={historySetting}
        open={historySetting !== null}
        onOpenChange={(open) => {
          if (!open) setHistorySetting(null);
        }}
      />
    </div>
  );
};
