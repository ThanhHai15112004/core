import React, { useState } from 'react';
import { History, SlidersHorizontal } from 'lucide-react';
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
import type { OrganizationUnitItem } from '../../../organizations/types/organizations.types';
import {
  adminFeatureFlagsApi,
  type FeatureFlagSummary,
} from '../../services/admin-feature-flags.api';
import {
  FLAG_KEY_REGEX,
  formatFlagStateDiff,
  fromDateTimeLocal,
  splitCsv,
  toDateTimeLocal,
} from './feature-flag-helpers';

export const CreateFeatureFlagDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}> = ({ open, onOpenChange, onCreated }) => {
  const { t } = useLocale();
  const [flagKey, setFlagKey] = useState('');
  const [moduleName, setModuleName] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isEnabled, setIsEnabled] = useState(false);
  const [rolloutPercentage, setRolloutPercentage] = useState(100);
  const [targetRolesCsv, setTargetRolesCsv] = useState('');
  const [targetUsersCsv, setTargetUsersCsv] = useState('');
  const [targetUnitsCsv, setTargetUnitsCsv] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [reason, setReason] = useState('');

  const { mutate: saveFlag, isPending } = useAppMutation({
    mutationFn: () => {
      const cleanKey = flagKey.trim();
      const inferredModule = cleanKey.split('.')[0]?.trim() || 'core';
      return adminFeatureFlagsApi.createFeatureFlag({
        key: cleanKey,
        module: moduleName.trim() || inferredModule,
        name: name.trim(),
        description: description.trim(),
        isEnabled,
        rolloutPercentage,
        targetRoles: splitCsv(targetRolesCsv),
        targetUserIds: splitCsv(targetUsersCsv),
        targetOrganizationUnitIds: splitCsv(targetUnitsCsv),
        startsAt: fromDateTimeLocal(startsAt),
        endsAt: fromDateTimeLocal(endsAt),
        reason: reason.trim() || null,
      });
    },
    success: false,
    onSuccess: (created) => {
      toast.success(t('admin.featureFlags.toast.created', { key: created.key }));
      setFlagKey('');
      setModuleName('');
      setName('');
      setDescription('');
      setIsEnabled(false);
      setRolloutPercentage(100);
      setTargetRolesCsv('');
      setTargetUsersCsv('');
      setTargetUnitsCsv('');
      setStartsAt('');
      setEndsAt('');
      setReason('');
      onCreated();
      onOpenChange(false);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = flagKey.trim();
    if (cleanKey.length < 3 || !FLAG_KEY_REGEX.test(cleanKey)) {
      toast.error(t('admin.featureFlags.dialogs.invalidKey'));
      return;
    }
    if (name.trim().length < 2 || description.trim().length < 3) {
      toast.error(t('admin.featureFlags.dialogs.invalidText'));
      return;
    }
    saveFlag(undefined);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>{t('admin.featureFlags.dialogs.createTitle')}</DialogTitle>
          <DialogDescription>{t('admin.featureFlags.dialogs.createDesc')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <DialogBody className="max-h-[68vh] space-y-3 overflow-y-auto">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.featureFlags.dialogs.keyLabel')}
                </label>
                <Input
                  required
                  value={flagKey}
                  onChange={(e) => setFlagKey(e.target.value)}
                  placeholder={t('admin.featureFlags.dialogs.keyPlaceholder')}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.featureFlags.dialogs.moduleLabel')}
                </label>
                <Input
                  value={moduleName}
                  onChange={(e) => setModuleName(e.target.value)}
                  placeholder={t('admin.featureFlags.dialogs.modulePlaceholder')}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.featureFlags.dialogs.nameLabel')}
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('admin.featureFlags.dialogs.namePlaceholder')}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.featureFlags.dialogs.descLabel')}
              </label>
              <Input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('admin.featureFlags.dialogs.descPlaceholder')}
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
              <span className="font-medium text-fg-2">
                {t('admin.featureFlags.dialogs.enabledLabel')}
              </span>
              <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
            </div>

            <div className="space-y-1.5 rounded-xl border border-border bg-bg p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-fg-2">
                  {t('admin.featureFlags.dialogs.rolloutLabel')}
                </span>
                <span className="font-mono font-semibold text-primary">{`${rolloutPercentage}%`}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={rolloutPercentage}
                onChange={(e) => setRolloutPercentage(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.featureFlags.dialogs.rolesLabel')}
                </label>
                <Input
                  value={targetRolesCsv}
                  onChange={(e) => setTargetRolesCsv(e.target.value)}
                  placeholder={t('admin.featureFlags.dialogs.rolesPlaceholder')}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.featureFlags.dialogs.usersLabel')}
                </label>
                <Input
                  value={targetUsersCsv}
                  onChange={(e) => setTargetUsersCsv(e.target.value)}
                  placeholder={t('admin.featureFlags.dialogs.usersPlaceholder')}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.featureFlags.dialogs.unitsLabel')}
              </label>
              <Input
                value={targetUnitsCsv}
                onChange={(e) => setTargetUnitsCsv(e.target.value)}
                placeholder={t('admin.featureFlags.dialogs.unitsPlaceholder')}
                className="font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.featureFlags.dialogs.startsAtLabel')}
                </label>
                <Input
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.featureFlags.dialogs.endsAtLabel')}
                </label>
                <Input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.featureFlags.dialogs.reasonLabel')}
              </label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('admin.featureFlags.dialogs.reasonPlaceholder')}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.featureFlags.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {isPending ? t('admin.featureFlags.actions.saving') : t('admin.featureFlags.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

const EditFeatureFlagForm: React.FC<{
  flag: FeatureFlagSummary;
  orgUnits: readonly OrganizationUnitItem[];
  onClose: () => void;
  onUpdated: () => void;
}> = ({ flag, orgUnits, onClose, onUpdated }) => {
  const { t } = useLocale();
  const [name, setName] = useState(flag.name);
  const [description, setDescription] = useState(flag.description);
  const [isEnabled, setIsEnabled] = useState(flag.isEnabled);
  const [rolloutPercentage, setRolloutPercentage] = useState(flag.rolloutPercentage);
  const [targetUsersCsv, setTargetUsersCsv] = useState(flag.targetUserIds.join(', '));
  const [targetRolesCsv, setTargetRolesCsv] = useState(flag.targetRoles.join(', '));
  const [targetUnitsCsv, setTargetUnitsCsv] = useState(flag.targetOrganizationUnitIds.join(', '));
  const [startsAt, setStartsAt] = useState(toDateTimeLocal(flag.startsAt));
  const [endsAt, setEndsAt] = useState(toDateTimeLocal(flag.endsAt));
  const [status, setStatus] = useState<string>(String(flag.status));
  const [reason, setReason] = useState('');

  const { mutate: saveFlag, isPending } = useAppMutation({
    mutationFn: () =>
      adminFeatureFlagsApi.updateFeatureFlag(flag.key, {
        name: name.trim(),
        description: description.trim(),
        isEnabled,
        rolloutPercentage,
        targetUserIds: splitCsv(targetUsersCsv),
        targetRoles: splitCsv(targetRolesCsv),
        targetOrganizationUnitIds: splitCsv(targetUnitsCsv),
        startsAt: fromDateTimeLocal(startsAt),
        endsAt: fromDateTimeLocal(endsAt),
        status: Number(status),
        reason: reason.trim() || null,
      }),
    success: false,
    onSuccess: (updated) => {
      toast.success(t('admin.featureFlags.toast.updated', { key: updated.key }));
      onUpdated();
      onClose();
    },
  });

  const handleAppendUnit = (unitId: string) => {
    const existing = splitCsv(targetUnitsCsv);
    if (!existing.includes(unitId)) {
      setTargetUnitsCsv([...existing, unitId].join(', '));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || description.trim().length < 3) {
      toast.error(t('admin.featureFlags.dialogs.invalidText'));
      return;
    }
    saveFlag(undefined);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs">
        <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5">
          <span className="font-medium text-fg-2">
            {t('admin.featureFlags.dialogs.enabledLabel')}
          </span>
          <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-fg-2">
            {t('admin.featureFlags.dialogs.nameLabel')}
          </label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-fg-2">
            {t('admin.featureFlags.dialogs.descLabel')}
          </label>
          <Input required value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div className="space-y-2 rounded-xl border border-border bg-bg p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-medium text-fg-2">
              {t('admin.featureFlags.dialogs.rolloutLabel')}
            </span>
            <span className="font-mono font-semibold text-primary">{`${rolloutPercentage}%`}</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={rolloutPercentage}
            onChange={(e) => setRolloutPercentage(Number(e.target.value))}
            className="w-full accent-primary"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-fg-2">
            {t('admin.featureFlags.dialogs.rolesLabel')}
          </label>
          <Input
            value={targetRolesCsv}
            onChange={(e) => setTargetRolesCsv(e.target.value)}
            placeholder={t('admin.featureFlags.dialogs.rolesPlaceholder')}
            className="font-mono text-xs"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-fg-2">
            {t('admin.featureFlags.dialogs.usersLabel')}
          </label>
          <Input
            value={targetUsersCsv}
            onChange={(e) => setTargetUsersCsv(e.target.value)}
            placeholder={t('admin.featureFlags.dialogs.usersPlaceholder')}
            className="font-mono text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-fg-2">
            {t('admin.featureFlags.dialogs.unitsLabel')}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={targetUnitsCsv}
              onChange={(e) => setTargetUnitsCsv(e.target.value)}
              placeholder={t('admin.featureFlags.dialogs.unitsPlaceholder')}
              className="flex-1 font-mono text-xs"
            />
            {orgUnits.length > 0 && (
              <Select onValueChange={handleAppendUnit}>
                <SelectTrigger className="h-9 w-full text-xs sm:w-44">
                  <SelectValue placeholder={t('admin.featureFlags.dialogs.addUnitPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {orgUnits.map((unit) => (
                    <SelectItem key={unit.id} value={String(unit.id)}>
                      {unit.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-2">
              {t('admin.featureFlags.dialogs.startsAtLabel')}
            </label>
            <Input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-2">
              {t('admin.featureFlags.dialogs.endsAtLabel')}
            </label>
            <Input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-2">
              {t('admin.featureFlags.dialogs.statusLabel')}
            </label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">{t('admin.featureFlags.filters.statusActive')}</SelectItem>
                <SelectItem value="2">{t('admin.featureFlags.filters.statusArchived')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-2">
              {t('admin.featureFlags.dialogs.reasonLabel')}
            </label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('admin.featureFlags.dialogs.reasonPlaceholder')}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('admin.featureFlags.actions.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending ? t('admin.featureFlags.actions.saving') : t('admin.featureFlags.actions.save')}
        </Button>
      </div>
    </form>
  );
};

export const EditFeatureFlagSheet: React.FC<{
  flag: FeatureFlagSummary | null;
  orgUnits: readonly OrganizationUnitItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}> = ({ flag, orgUnits, open, onOpenChange, onUpdated }) => {
  const { t } = useLocale();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[580px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {flag?.name ?? t('admin.featureFlags.dialogs.editTitle')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {flag?.key ?? ''}
          </SheetDescription>
        </div>

        {flag && (
          <EditFeatureFlagForm
            key={`${flag.key}-${flag.updatedAt}`}
            flag={flag}
            orgUnits={orgUnits}
            onClose={() => onOpenChange(false)}
            onUpdated={onUpdated}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};

export const FeatureFlagHistoryDrawer: React.FC<{
  flag: FeatureFlagSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ flag, open, onOpenChange }) => {
  const { t } = useLocale();
  const { data: records } = useLiveQuery(
    ['admin', 'feature-flags', 'key-history', flag?.key ?? ''],
    () => adminFeatureFlagsApi.listKeyHistory(flag!.key, { limit: 50 }),
    { enabled: open && flag !== null, keepPrevious: false },
  );

  const list = records ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[600px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {flag?.name ?? t('admin.featureFlags.dialogs.historyTitle')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {flag?.key ?? ''}
          </SheetDescription>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto px-6 py-5 text-xs">
          {list.length === 0 ? (
            <div className="py-12 text-center text-muted">
              {t('admin.featureFlags.dialogs.emptyHistory')}
            </div>
          ) : (
            list.map((rec) => (
              <div
                key={rec.id}
                className="space-y-1.5 rounded-xl border border-border bg-bg p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-panel-2 px-2 py-0.5 font-mono text-2xs font-medium text-fg">
                    {rec.action}
                  </span>
                  <RelativeTime value={rec.createdAt} className="text-2xs text-muted" />
                </div>
                <div className="rounded bg-panel px-2.5 py-1.5 font-mono text-2xs text-fg-2">
                  {formatFlagStateDiff(rec.oldState, rec.newState)}
                </div>
                <div className="text-2xs text-muted">
                  {`${rec.actorIdentifier ?? '—'}${rec.reason ? ` · ${rec.reason}` : ''}`}
                </div>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
