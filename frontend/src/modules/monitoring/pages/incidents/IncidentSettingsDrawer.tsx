import React, { useMemo, useState } from 'react';
import { CircleAlert, RotateCcw, Save } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { ApiError } from '@core/services/api';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import { DetailSection, DetailSheet, PanelState } from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { INCIDENTS_OPS_KEYS } from '../../services/incidents-ops.api';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import {
  ALL_SIEM_DRIVERS,
  INCIDENTS_SETTING_KEYS,
  type SiemDriver,
} from '../../types/incidents-ops.types';
import type { DynamicSettingItemDto } from '../../types/system-ops.types';

interface IncidentSettingsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TOUCHED_KEYS: readonly string[] = [
  INCIDENTS_SETTING_KEYS.DEFAULT_OWNER_USER_ID,
  INCIDENTS_SETTING_KEYS.DEDUP_WINDOW_MINUTES,
  INCIDENTS_SETTING_KEYS.SIEM_ENABLED,
  INCIDENTS_SETTING_KEYS.SIEM_DRIVER,
  INCIDENTS_SETTING_KEYS.SIEM_ENDPOINT,
  INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN,
];

export const IncidentSettingsDrawer: React.FC<IncidentSettingsDrawerProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});

  const settingsQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.dynamicSettings,
    systemOpsApi.getDynamicSettings,
    { tier: 'slow', enabled: open },
  );

  const settingsMap = useMemo(() => {
    const map = new Map<string, DynamicSettingItemDto>();
    for (const item of settingsQuery.data ?? []) {
      if (TOUCHED_KEYS.includes(item.key)) {
        map.set(item.key, item);
      }
    }
    return map;
  }, [settingsQuery.data]);

  const isForbidden =
    settingsQuery.error instanceof ApiError && settingsQuery.error.status === 403;
  const isEditable = !isForbidden && settingsMap.size > 0;

  const saveMut = useAppMutation({
    mutationFn: (items: Array<{ key: string; value: unknown }>) =>
      systemOpsApi.bulkUpdateDynamicSettings(items),
    invalidate: [
      INCIDENTS_OPS_KEYS.all,
      SYSTEM_OPS_KEYS.dynamicSettings,
      MONITORING_KEYS.overview,
    ],
    success: (_res, vars) =>
      t('mon.incidents.settingsDrawer.savedSuccess', { count: vars.length }),
    error: t('mon.incidents.settingsDrawer.saveError'),
    onSuccess: () => setDrafts({}),
  });

  const valOf = <T,>(key: string, fallback: T): T => {
    if (key in drafts) return drafts[key] as T;
    const remote = settingsMap.get(key);
    if (remote && remote.value !== undefined && remote.value !== null) {
      return remote.value as T;
    }
    return fallback;
  };

  const dirtyItems = useMemo(() => {
    const out: Array<{ key: string; value: unknown }> = [];
    for (const [key, val] of Object.entries(drafts)) {
      if (key === INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN) {
        if (typeof val === 'string' && val.trim().length > 0) {
          out.push({ key, value: val.trim() });
        }
        continue;
      }
      out.push({ key, value: val });
    }
    return out;
  }, [drafts]);

  const defaultOwner = valOf<number | string>(
    INCIDENTS_SETTING_KEYS.DEFAULT_OWNER_USER_ID,
    1,
  );
  const dedupMinutes = valOf<number | string>(
    INCIDENTS_SETTING_KEYS.DEDUP_WINDOW_MINUTES,
    60,
  );
  const siemEnabled = Boolean(valOf<boolean>(INCIDENTS_SETTING_KEYS.SIEM_ENABLED, false));
  const siemDriver = valOf<SiemDriver>(
    INCIDENTS_SETTING_KEYS.SIEM_DRIVER,
    'internal_log',
  );
  const siemEndpoint = String(valOf<string>(INCIDENTS_SETTING_KEYS.SIEM_ENDPOINT, ''));
  const tokenConfigured = Boolean(
    settingsMap.get(INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN)?.value,
  );
  const tokenDraft =
    typeof drafts[INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN] === 'string'
      ? (drafts[INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN] as string)
      : '';

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.incidents.settingsDrawer.title')}
      subtitle={t('mon.incidents.settingsDrawer.subtitle')}
      actions={
        isEditable ? (
          <>
            <Button
              size="xs"
              variant="secondary"
              disabled={dirtyItems.length === 0 || saveMut.isPending}
              onClick={() => setDrafts({})}
            >
              <RotateCcw className="size-3.5" />
              <span>{t('mon.incidents.settingsDrawer.resetBtn')}</span>
            </Button>
            <Button
              size="xs"
              variant="primary"
              disabled={dirtyItems.length === 0 || saveMut.isPending}
              onClick={() => saveMut.mutate(dirtyItems)}
            >
              <Save className="size-3.5" />
              <span>{t('mon.incidents.settingsDrawer.saveBtn')}</span>
            </Button>
          </>
        ) : undefined
      }
    >
      {settingsQuery.isPending && !settingsQuery.data ? (
        <PanelState status="loading" skeleton="rows" />
      ) : (
        <div className="flex flex-col gap-5">
          {isForbidden && (
            <div className="flex items-center gap-2 rounded-lg border border-warn-border bg-warn-bg px-3 py-2 text-xs text-warn-fg">
              <CircleAlert className="size-4 shrink-0" />
              <span>{t('mon.incidents.settingsDrawer.readOnlyNotice')}</span>
            </div>
          )}

          <DetailSection title={t('mon.incidents.settingsDrawer.groups.incidents')}>
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs text-muted">
                <span>{t('mon.incidents.settingsDrawer.fields.defaultOwnerUserId')}</span>
                <Input
                  type="number"
                  min={1}
                  disabled={!isEditable}
                  value={String(defaultOwner)}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [INCIDENTS_SETTING_KEYS.DEFAULT_OWNER_USER_ID]: Number(e.target.value) || 1,
                    }))
                  }
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-muted">
                <span>{t('mon.incidents.settingsDrawer.fields.dedupWindowMinutes')}</span>
                <Input
                  type="number"
                  min={1}
                  max={10080}
                  disabled={!isEditable}
                  value={String(dedupMinutes)}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [INCIDENTS_SETTING_KEYS.DEDUP_WINDOW_MINUTES]: Number(e.target.value) || 60,
                    }))
                  }
                />
              </label>
            </div>
          </DetailSection>

          <DetailSection title={t('mon.incidents.settingsDrawer.groups.siem')}>
            <div className="flex flex-col gap-3">
              <label className="flex items-center justify-between gap-2 text-xs text-fg-2">
                <span>{t('mon.incidents.settingsDrawer.fields.siemEnabled')}</span>
                <Switch
                  checked={siemEnabled}
                  disabled={!isEditable}
                  onCheckedChange={(checked) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [INCIDENTS_SETTING_KEYS.SIEM_ENABLED]: checked,
                    }))
                  }
                />
              </label>

              <div className="flex flex-col gap-1 text-xs text-muted">
                <span>{t('mon.incidents.settingsDrawer.fields.siemDriver')}</span>
                <Select
                  value={siemDriver}
                  disabled={!isEditable}
                  onValueChange={(v) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [INCIDENTS_SETTING_KEYS.SIEM_DRIVER]: v,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ALL_SIEM_DRIVERS.map((drv) => (
                      <SelectItem key={drv} value={drv}>
                        {t(`mon.incidents.siemDriver.${drv}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="flex flex-col gap-1 text-xs text-muted">
                <span>{t('mon.incidents.settingsDrawer.fields.siemEndpoint')}</span>
                <Input
                  value={siemEndpoint}
                  disabled={!isEditable}
                  placeholder={t('mon.incidents.siemTab.fields.endpointPlaceholder')}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [INCIDENTS_SETTING_KEYS.SIEM_ENDPOINT]: e.target.value,
                    }))
                  }
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-muted">
                <div className="flex items-center justify-between gap-2">
                  <span>{t('mon.incidents.settingsDrawer.fields.siemAuthToken')}</span>
                  <Badge tone={tokenConfigured ? 'ok' : 'unknown'} size="xs">
                    <span>
                      {tokenConfigured
                        ? t('mon.incidents.siemTab.tokenConfigured')
                        : t('mon.incidents.siemTab.tokenNotConfigured')}
                    </span>
                  </Badge>
                </div>
                <Input
                  type="password"
                  disabled={!isEditable}
                  value={tokenDraft}
                  placeholder={t('mon.incidents.siemTab.fields.authTokenPlaceholder')}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN]: e.target.value,
                    }))
                  }
                />
              </label>
            </div>
          </DetailSection>
        </div>
      )}
    </DetailSheet>
  );
};
