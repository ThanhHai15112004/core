import React, { useState } from 'react';
import { History } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { RelativeTime } from '@core/ui/blocks';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Switch,
} from '@core/ui/primitives';
import type { SettingGroupSummary, SystemSettingSummary } from '../../../settings/types/settings.types';
import { adminSettingsApi } from '../../services/admin-settings.api';
import {
  SETTING_VALUE_TYPES,
  formatSettingValuePreview,
  parseSubmittedSetting,
} from './setting-helpers';

export const SettingGroupDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (group: SettingGroupSummary) => void;
}> = ({ open, onOpenChange, onCreated }) => {
  const { t } = useLocale();
  const [code, setCode] = useState('');
  const [moduleName, setModuleName] = useState('core');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const { mutate: saveGroup, isPending } = useAppMutation({
    mutationFn: () =>
      adminSettingsApi.createGroup({
        code: code.trim(),
        module: moduleName.trim() || 'core',
        name: name.trim(),
        description: description.trim() || null,
      }),
    success: false,
    onSuccess: (created) => {
      toast.success(t('admin.settings.toast.groupCreated'));
      setCode('');
      setName('');
      setDescription('');
      onCreated(created);
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-panel">
        <DialogHeader>
          <DialogTitle>{t('admin.settings.modals.groupTitle')}</DialogTitle>
          <DialogDescription>{t('admin.settings.modals.groupDesc')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim() || !name.trim()) return;
            saveGroup(undefined);
          }}
        >
          <DialogBody className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.settings.modals.groupCode')}
                </label>
                <Input required value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.settings.modals.groupModule')}
                </label>
                <Input value={moduleName} onChange={(e) => setModuleName(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.settings.modals.groupName')}
              </label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.settings.modals.groupDescription')}
              </label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.settings.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t('admin.settings.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const CreateSettingDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly SettingGroupSummary[];
  defaultGroupCode: string;
  onCreated: () => void;
}> = ({ open, onOpenChange, groups, defaultGroupCode, onCreated }) => {
  const { t } = useLocale();
  const [key, setKey] = useState('');
  const [groupCode, setGroupCode] = useState(defaultGroupCode || groups[0]?.code || 'general');
  const [name, setName] = useState('');
  const [valueType, setValueType] = useState<'TEXT' | 'NUMBER' | 'BOOLEAN' | 'JSON'>('TEXT');
  const [defaultValue, setDefaultValue] = useState('');
  const [description, setDescription] = useState('');
  const [isSensitive, setIsSensitive] = useState(false);
  const [allowUnitOverride, setAllowUnitOverride] = useState(true);

  const { mutate: saveSetting, isPending } = useAppMutation({
    mutationFn: () =>
      adminSettingsApi.createSetting({
        key: key.trim(),
        groupCode: groupCode || groups[0]?.code || 'general',
        name: name.trim(),
        valueType,
        defaultValue: parseSubmittedSetting(defaultValue, valueType),
        description: description.trim() || null,
        isSensitive,
        allowUnitOverride,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.settings.toast.settingCreated'));
      setKey('');
      setName('');
      setDefaultValue('');
      setDescription('');
      onCreated();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>{t('admin.settings.modals.settingTitle')}</DialogTitle>
          <DialogDescription>{t('admin.settings.modals.settingDesc')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!key.trim() || !name.trim()) return;
            saveSetting(undefined);
          }}
        >
          <DialogBody className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.settings.modals.settingKey')}
                </label>
                <Input required value={key} onChange={(e) => setKey(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.settings.modals.settingGroup')}
                </label>
                <Select value={groupCode} onValueChange={setGroupCode}>
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {groups.map((g) => (
                      <SelectItem key={g.code} value={g.code}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.settings.modals.settingName')}
                </label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.settings.modals.valueType')}
                </label>
                <Select
                  value={valueType}
                  onValueChange={(v) =>
                    setValueType(v as 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'JSON')
                  }
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SETTING_VALUE_TYPES.map((vt) => (
                      <SelectItem key={vt.code} value={vt.code}>
                        {vt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.settings.modals.defaultValue')}
              </label>
              <Input value={defaultValue} onChange={(e) => setDefaultValue(e.target.value)} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.settings.modals.groupDescription')}
              </label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                <span className="text-fg-2">{t('admin.settings.modals.isSensitive')}</span>
                <Switch checked={isSensitive} onCheckedChange={setIsSensitive} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                <span className="text-fg-2">{t('admin.settings.modals.allowUnitOverride')}</span>
                <Switch checked={allowUnitOverride} onCheckedChange={setAllowUnitOverride} />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.settings.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t('admin.settings.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const SettingHistoryDrawer: React.FC<{
  setting: SystemSettingSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ setting, open, onOpenChange }) => {
  const { t } = useLocale();
  const { data: records } = useLiveQuery(
    ['admin', 'settings', 'key-history', setting?.key ?? ''],
    () => adminSettingsApi.listSettingHistory({ settingKey: setting!.key, limit: 50 }),
    { enabled: open && setting !== null, keepPrevious: false },
  );

  const list = records ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[640px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {setting?.name ?? t('admin.settings.actions.viewHistory')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {setting?.key ?? ''}
          </SheetDescription>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto px-6 py-5 text-xs">
          {list.length === 0 ? (
            <div className="py-12 text-center text-muted">{t('admin.settings.history.empty')}</div>
          ) : (
            list.map((rec) => (
              <div
                key={rec.id}
                className="space-y-1.5 rounded-xl border border-border bg-bg p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-2xs font-medium text-fg">
                    {`${rec.environment}${rec.organizationUnitId ? ` · #${rec.organizationUnitId}` : ''}`}
                  </span>
                  <RelativeTime value={rec.createdAt} className="text-2xs text-muted" />
                </div>
                <div className="rounded bg-panel px-2.5 py-1.5 font-mono text-2xs text-fg-2">
                  {`${formatSettingValuePreview(rec.oldValue, setting?.isSensitive)} → ${formatSettingValuePreview(rec.newValue, setting?.isSensitive)}`}
                </div>
                <div className="text-2xs text-muted">
                  {`${rec.actorIdentifier ?? '-'} ${rec.reason ? `· ${rec.reason}` : ''}`}
                </div>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
