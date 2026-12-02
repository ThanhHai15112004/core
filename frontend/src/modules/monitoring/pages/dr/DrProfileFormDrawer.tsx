import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import { DetailSection, DetailSheet } from '@core/ui/blocks';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import type {
  DrProfileView,
  DrTopologyMode,
  UpdateDrProfileInput,
} from '../../types/dr-ops.types';
import { formatSecondsCompact, isValidFiveFieldCron } from './dr-format';

interface DrProfileFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: DrProfileView | null;
}

const SLA_PRESETS = [60, 300, 900, 3600] as const;
const CRON_PRESETS = ['*/5 * * * *', '*/15 * * * *', '0 * * * *', '0 */6 * * *'] as const;

const DrProfileFormBody: React.FC<{
  profile: DrProfileView;
  onClose: () => void;
}> = ({ profile, onClose }) => {
  const { t } = useLocale();

  const [isEnabled, setIsEnabled] = useState(profile.isEnabled);
  const [name, setName] = useState(profile.name);
  const [topologyMode, setTopologyMode] = useState<DrTopologyMode>(profile.topologyMode);
  const [rpoTargetSeconds, setRpoTargetSeconds] = useState(String(profile.rpoTargetSeconds));
  const [rtoTargetSeconds, setRtoTargetSeconds] = useState(String(profile.rtoTargetSeconds));
  const [primarySiteCode, setPrimarySiteCode] = useState(profile.primarySite.code);
  const [primarySiteName, setPrimarySiteName] = useState(profile.primarySite.name);
  const [primaryRegion, setPrimaryRegion] = useState(profile.primarySite.region);
  const [primaryEndpoint, setPrimaryEndpoint] = useState(profile.primarySite.endpoint ?? '');
  const [drSiteCode, setDrSiteCode] = useState(profile.drSite.code);
  const [drSiteName, setDrSiteName] = useState(profile.drSite.name);
  const [drRegion, setDrRegion] = useState(profile.drSite.region);
  const [drEndpoint, setDrEndpoint] = useState(profile.drSite.endpoint ?? '');
  const [syncCron, setSyncCron] = useState(profile.syncCron);
  const [drillIntervalDays, setDrillIntervalDays] = useState(String(profile.drillIntervalDays));
  const [formError, setFormError] = useState<string | null>(null);

  const updateMut = useAppMutation({
    mutationFn: (payload: UpdateDrProfileInput) => drOpsApi.updateProfile(payload),
    invalidate: [DR_OPS_KEYS.all],
    success: t('mon.dr.profileForm.saveSuccess'),
    error: t('mon.dr.profileForm.saveError'),
    onSuccess: onClose,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const numRpo = Number(rpoTargetSeconds);
    const numRto = Number(rtoTargetSeconds);
    const numDrillDays = Number(drillIntervalDays);
    const trimmedCron = syncCron.trim();

    if (trimmedName.length < 2) {
      setFormError(t('mon.dr.profileForm.validation.nameTooShort'));
      return;
    }
    if (!Number.isInteger(numRpo) || numRpo < 1 || numRpo > 604_800) {
      setFormError(t('mon.dr.profileForm.validation.rpoRange'));
      return;
    }
    if (!Number.isInteger(numRto) || numRto < 1 || numRto > 604_800) {
      setFormError(t('mon.dr.profileForm.validation.rtoRange'));
      return;
    }
    if (
      primarySiteCode.trim().length < 2 ||
      primarySiteName.trim().length < 2 ||
      primaryRegion.trim().length < 2 ||
      drSiteCode.trim().length < 2 ||
      drSiteName.trim().length < 2 ||
      drRegion.trim().length < 2
    ) {
      setFormError(t('mon.dr.profileForm.validation.siteFieldsRequired'));
      return;
    }
    if (!isValidFiveFieldCron(trimmedCron)) {
      setFormError(t('mon.dr.profileForm.validation.cronInvalid'));
      return;
    }
    if (!Number.isInteger(numDrillDays) || numDrillDays < 1 || numDrillDays > 365) {
      setFormError(t('mon.dr.profileForm.validation.drillDaysRange'));
      return;
    }

    updateMut.mutate({
      isEnabled,
      name: trimmedName,
      topologyMode,
      rpoTargetSeconds: numRpo,
      rtoTargetSeconds: numRto,
      primarySiteCode: primarySiteCode.trim(),
      primarySiteName: primarySiteName.trim(),
      primaryRegion: primaryRegion.trim(),
      primaryEndpoint: primaryEndpoint.trim() || null,
      drSiteCode: drSiteCode.trim(),
      drSiteName: drSiteName.trim(),
      drRegion: drRegion.trim(),
      drEndpoint: drEndpoint.trim() || null,
      syncCron: trimmedCron,
      drillIntervalDays: numDrillDays,
    });
  };

  const parsedRpo = Number(rpoTargetSeconds);
  const parsedRto = Number(rtoTargetSeconds);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5 px-5 py-4">
      {formError && (
        <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 text-xs text-crit-fg">
          {formError}
        </div>
      )}

      <DetailSection title={t('mon.dr.profileForm.sections.general')}>
        <label
          htmlFor="dr-profile-enabled"
          className="mb-3 flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/70 bg-panel-2/60 px-3 py-2.5 text-xs font-medium text-fg"
        >
          <span>{t('mon.dr.profileForm.isEnabledLabel')}</span>
          <Switch id="dr-profile-enabled" checked={isEnabled} onCheckedChange={setIsEnabled} />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.nameLabel')}</span>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.topologyLabel')}</span>
            <Select
              value={topologyMode}
              onValueChange={(v) => setTopologyMode(v as DrTopologyMode)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BACKUP_RESTORE">
                  {t('mon.dr.topologyMode.BACKUP_RESTORE')}
                </SelectItem>
                <SelectItem value="PILOT_LIGHT">
                  {t('mon.dr.topologyMode.PILOT_LIGHT')}
                </SelectItem>
                <SelectItem value="WARM_STANDBY">
                  {t('mon.dr.topologyMode.WARM_STANDBY')}
                </SelectItem>
                <SelectItem value="HOT_STANDBY">
                  {t('mon.dr.topologyMode.HOT_STANDBY')}
                </SelectItem>
              </SelectContent>
            </Select>
          </label>
        </div>
      </DetailSection>

      <DetailSection title={t('mon.dr.profileForm.sections.sla')}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
              <span>{t('mon.dr.profileForm.rpoLabel')}</span>
              <Input
                type="number"
                min={1}
                max={604800}
                value={rpoTargetSeconds}
                onChange={(e) => setRpoTargetSeconds(e.target.value)}
                className="tabular-nums"
              />
            </label>
            <div className="flex flex-wrap items-center gap-1">
              {SLA_PRESETS.map((sec) => (
                <button
                  key={`rpo-${sec}`}
                  type="button"
                  onClick={() => setRpoTargetSeconds(String(sec))}
                  className="rounded-md border border-border bg-panel-2 px-2 py-0.5 font-mono text-2xs text-fg-2 transition-colors hover:border-primary/60 hover:text-fg"
                >
                  {formatSecondsCompact(sec)}
                </button>
              ))}
            </div>
            <span className="text-2xs text-muted">
              {t('mon.dr.profileForm.humanPreview', {
                value: formatSecondsCompact(Number.isFinite(parsedRpo) ? parsedRpo : null),
              })}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
              <span>{t('mon.dr.profileForm.rtoLabel')}</span>
              <Input
                type="number"
                min={1}
                max={604800}
                value={rtoTargetSeconds}
                onChange={(e) => setRtoTargetSeconds(e.target.value)}
                className="tabular-nums"
              />
            </label>
            <div className="flex flex-wrap items-center gap-1">
              {SLA_PRESETS.map((sec) => (
                <button
                  key={`rto-${sec}`}
                  type="button"
                  onClick={() => setRtoTargetSeconds(String(sec))}
                  className="rounded-md border border-border bg-panel-2 px-2 py-0.5 font-mono text-2xs text-fg-2 transition-colors hover:border-primary/60 hover:text-fg"
                >
                  {formatSecondsCompact(sec)}
                </button>
              ))}
            </div>
            <span className="text-2xs text-muted">
              {t('mon.dr.profileForm.humanPreview', {
                value: formatSecondsCompact(Number.isFinite(parsedRto) ? parsedRto : null),
              })}
            </span>
          </div>
        </div>
      </DetailSection>

      <DetailSection title={t('mon.dr.profileForm.sections.primary')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.siteCodeLabel')}</span>
            <Input
              value={primarySiteCode}
              onChange={(e) => setPrimarySiteCode(e.target.value)}
              className="font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.regionLabel')}</span>
            <Input
              value={primaryRegion}
              onChange={(e) => setPrimaryRegion(e.target.value)}
              className="font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.siteNameLabel')}</span>
            <Input value={primarySiteName} onChange={(e) => setPrimarySiteName(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.endpointLabel')}</span>
            <Input
              value={primaryEndpoint}
              onChange={(e) => setPrimaryEndpoint(e.target.value)}
              className="font-mono"
            />
          </label>
        </div>
      </DetailSection>

      <DetailSection title={t('mon.dr.profileForm.sections.dr')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.siteCodeLabel')}</span>
            <Input
              value={drSiteCode}
              onChange={(e) => setDrSiteCode(e.target.value)}
              className="font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.regionLabel')}</span>
            <Input
              value={drRegion}
              onChange={(e) => setDrRegion(e.target.value)}
              className="font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.siteNameLabel')}</span>
            <Input value={drSiteName} onChange={(e) => setDrSiteName(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.endpointLabel')}</span>
            <Input
              value={drEndpoint}
              onChange={(e) => setDrEndpoint(e.target.value)}
              className="font-mono"
            />
          </label>
        </div>
      </DetailSection>

      <DetailSection title={t('mon.dr.profileForm.sections.schedule')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
              <span>{t('mon.dr.profileForm.syncCronLabel')}</span>
              <Input
                value={syncCron}
                onChange={(e) => setSyncCron(e.target.value)}
                className="font-mono"
              />
            </label>
            <div className="flex flex-wrap gap-1">
              {CRON_PRESETS.map((cron) => (
                <button
                  key={cron}
                  type="button"
                  onClick={() => setSyncCron(cron)}
                  className="rounded-md border border-border bg-panel-2 px-2 py-0.5 font-mono text-2xs text-fg-2 transition-colors hover:border-primary/60 hover:text-fg"
                >
                  {cron}
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-1 text-xs font-medium text-fg-2">
            <span>{t('mon.dr.profileForm.drillIntervalLabel')}</span>
            <Input
              type="number"
              min={1}
              max={365}
              value={drillIntervalDays}
              onChange={(e) => setDrillIntervalDays(e.target.value)}
              className="tabular-nums"
            />
          </label>
        </div>
      </DetailSection>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
        <Button type="button" variant="secondary" onClick={onClose} disabled={updateMut.isPending}>
          {t('ui.action.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={updateMut.isPending}>
          <Save className="size-3.5" />
          <span>{t('mon.dr.profileForm.saveBtn')}</span>
        </Button>
      </div>
    </form>
  );
};

export const DrProfileFormDrawer: React.FC<DrProfileFormDrawerProps> = ({
  open,
  onOpenChange,
  profile,
}) => {
  const { t } = useLocale();
  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('mon.dr.profileForm.title')}
      subtitle={t('mon.dr.profileForm.subtitle')}
      width="lg"
    >
      {open && profile && (
        <DrProfileFormBody
          key={`dr-profile-${profile.updatedAt}`}
          profile={profile}
          onClose={() => onOpenChange(false)}
        />
      )}
    </DetailSheet>
  );
};
