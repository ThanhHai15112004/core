import React, { useCallback, useMemo, useState } from 'react';
import { CircleAlert, RotateCcw, Save } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { ApiError } from '@core/services/api';
import { Badge, Button, Hint, Input, Switch } from '@core/ui/primitives';
import {
  DetailSection,
  DetailSheet,
  PanelState,
  type DetailTab,
} from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { HTTP_CLIENT_OPS_KEYS } from '../../services/http-client-ops.api';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type {
  HttpClientOpsConfigDto,
  ResilienceLayersSummaryDto,
} from '../../types/http-client-ops.types';
import type { DynamicSettingItemDto } from '../../types/system-ops.types';
import type { ResilienceSettingsTabId } from './ResilienceLayersTab';
import {
  RESILIENCE_SETTING_SPECS,
  type ResilienceSettingKey,
  type ResilienceSettingSpec,
} from './resilience-settings-specs';

interface ResilienceSettingsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTab: ResilienceSettingsTabId;
  onTabChange: (tab: ResilienceSettingsTabId) => void;
  config?: HttpClientOpsConfigDto;
  resilience?: ResilienceLayersSummaryDto;
}

interface EnvItemRow {
  key: string;
  label: string;
  value: React.ReactNode;
}

export const ResilienceSettingsDrawer: React.FC<ResilienceSettingsDrawerProps> = ({
  open,
  onOpenChange,
  activeTab,
  onTabChange,
  config,
  resilience,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const settingsQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.dynamicSettings,
    systemOpsApi.getDynamicSettings,
    { tier: 'slow', enabled: open },
  );

  const settingsMap = useMemo(() => {
    const map = new Map<string, DynamicSettingItemDto>();
    for (const item of settingsQuery.data ?? []) {
      if (item.key.startsWith('resilience.')) {
        map.set(item.key, item);
      }
    }
    return map;
  }, [settingsQuery.data]);

  const isForbidden =
    settingsQuery.error instanceof ApiError && settingsQuery.error.status === 403;
  const isEditable = !isForbidden && settingsMap.size > 0;

  const bulkSaveMut = useAppMutation({
    mutationFn: (items: Array<{ key: string; value: unknown }>) =>
      systemOpsApi.bulkUpdateDynamicSettings(items),
    invalidate: [
      HTTP_CLIENT_OPS_KEYS.all,
      SYSTEM_OPS_KEYS.dynamicSettings,
      MONITORING_KEYS.overview,
    ],
    success: (_data, vars) =>
      t('mon.resilience.settingsDrawer.savedSuccess', { count: vars.length }),
    error: t('mon.resilience.settingsDrawer.saveError'),
    onSuccess: () => {
      setDrafts({});
      setErrors({});
    },
  });

  const getBaseValue = useCallback(
    (spec: ResilienceSettingSpec): unknown => {
      const remote = settingsMap.get(spec.key);
      if (remote) return remote.value;
      const fallback = spec.fallbackValue(config, resilience);
      return fallback !== undefined ? fallback : spec.defaultValue;
    },
    [settingsMap, config, resilience],
  );

  const getCurrentValue = useCallback(
    (spec: ResilienceSettingSpec): unknown => {
      if (spec.key in drafts) return drafts[spec.key];
      return getBaseValue(spec);
    },
    [drafts, getBaseValue],
  );

  const validateNumber = (
    spec: ResilienceSettingSpec,
    raw: string,
    item?: DynamicSettingItemDto,
  ): string | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return t('mon.resilience.settingsDrawer.invalidNumber');
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return t('mon.resilience.settingsDrawer.invalidNumber');

    const rules = item?.validationRules;
    const min = typeof rules?.['min'] === 'number' ? rules['min'] : spec.min;
    const max = typeof rules?.['max'] === 'number' ? rules['max'] : spec.max;
    const integerOnly =
      typeof rules?.['integerOnly'] === 'boolean' ? rules['integerOnly'] : spec.integerOnly;

    if (integerOnly && !Number.isInteger(num)) {
      return t('mon.resilience.settingsDrawer.invalidInteger');
    }
    if (min !== undefined && max !== undefined && (num < min || num > max)) {
      return t('mon.resilience.settingsDrawer.invalidRange', { min, max });
    }
    return undefined;
  };

  const crossFieldErrors = useMemo(() => {
    const out: Record<string, string> = {};
    const specByKey = new Map<ResilienceSettingKey, ResilienceSettingSpec>(
      RESILIENCE_SETTING_SPECS.map((s) => [s.key, s]),
    );

    const checkPair = (
      lowKey: ResilienceSettingKey,
      highKey: ResilienceSettingKey,
      messageKey: string,
    ) => {
      const lowSpec = specByKey.get(lowKey);
      const highSpec = specByKey.get(highKey);
      if (!lowSpec || !highSpec) return;
      const lowVal = Number(getCurrentValue(lowSpec));
      const highVal = Number(getCurrentValue(highSpec));
      if (Number.isFinite(lowVal) && Number.isFinite(highVal) && lowVal > highVal) {
        const msg = t(messageKey);
        out[lowKey] = msg;
        out[highKey] = msg;
      }
    };

    checkPair(
      'resilience.db.retry_base_delay_ms',
      'resilience.db.retry_max_delay_ms',
      'mon.resilience.settingsDrawer.invalidDelayOrder',
    );
    checkPair(
      'resilience.http.retry_base_delay_ms',
      'resilience.http.retry_max_delay_ms',
      'mon.resilience.settingsDrawer.invalidDelayOrder',
    );
    checkPair(
      'resilience.http.retry_max',
      'resilience.http.retry_max_cap',
      'mon.resilience.settingsDrawer.invalidRetryCapOrder',
    );

    return out;
  }, [getCurrentValue, t]);

  const applyDraftValue = (spec: ResilienceSettingSpec, nextValue: unknown) => {
    const base = getBaseValue(spec);
    if (spec.valueType === 'BOOLEAN') {
      const nextBool = Boolean(nextValue);
      setDrafts((prev) => {
        if (nextBool === Boolean(base)) {
          const copy = { ...prev };
          delete copy[spec.key];
          return copy;
        }
        return { ...prev, [spec.key]: nextBool };
      });
      return;
    }

    const raw = String(nextValue ?? '');
    const err = validateNumber(spec, raw, settingsMap.get(spec.key));
    setErrors((prev) => {
      if (!err) {
        const copy = { ...prev };
        delete copy[spec.key];
        return copy;
      }
      return { ...prev, [spec.key]: err };
    });
    setDrafts((prev) => {
      if (raw === String(base ?? '')) {
        const copy = { ...prev };
        delete copy[spec.key];
        return copy;
      }
      return { ...prev, [spec.key]: raw };
    });
  };

  const dirtyEntries = useMemo(() => {
    const list: Array<{ spec: ResilienceSettingSpec; value: unknown }> = [];
    for (const spec of RESILIENCE_SETTING_SPECS) {
      if (!(spec.key in drafts)) continue;
      const base = getBaseValue(spec);
      const nextVal = drafts[spec.key];
      if (spec.valueType === 'BOOLEAN') {
        if (Boolean(nextVal) !== Boolean(base)) {
          list.push({ spec, value: Boolean(nextVal) });
        }
      } else {
        const parsed = Number(nextVal);
        if (String(nextVal ?? '') !== String(base ?? '') && !Number.isNaN(parsed)) {
          list.push({ spec, value: parsed });
        } else if (String(nextVal ?? '').trim() === '' || Number.isNaN(parsed)) {
          list.push({ spec, value: nextVal });
        }
      }
    }
    return list;
  }, [drafts, getBaseValue]);

  const mergedErrors = useMemo(
    () => ({ ...crossFieldErrors, ...errors }),
    [crossFieldErrors, errors],
  );

  const dirtyCount = Object.keys(drafts).length;
  const hasValidationErrors = Object.keys(mergedErrors).length > 0;

  const dirtyByTab = useMemo(() => {
    const counts: Record<ResilienceSettingsTabId, number> = {
      api: 0,
      db: 0,
      'circuit-retry': 0,
      'bulkhead-storm': 0,
    };
    for (const spec of RESILIENCE_SETTING_SPECS) {
      if (spec.key in drafts) counts[spec.tab] += 1;
    }
    return counts;
  }, [drafts]);

  const handleDiscard = () => {
    setDrafts({});
    setErrors({});
  };

  const handleSave = () => {
    if (dirtyEntries.length === 0 || hasValidationErrors) return;
    const payload = dirtyEntries.map(({ spec, value }) => ({
      key: spec.key,
      value: spec.valueType === 'BOOLEAN' ? Boolean(value) : Number(value),
    }));
    bulkSaveMut.mutate(payload);
  };

  const renderSpecGroup = (group: ResilienceSettingSpec['group']) => {
    const specs = RESILIENCE_SETTING_SPECS.filter((s) => s.group === group);
    return (
      <DetailSection title={t(`mon.resilience.settingsDrawer.groups.${group}`)}>
        <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-panel-2/50">
          {specs.map((spec) => {
            const remote = settingsMap.get(spec.key);
            const currentValue = getCurrentValue(spec);
            const isDirty = spec.key in drafts;
            const err = mergedErrors[spec.key];
            const displayName =
              remote?.name ?? t(`mon.resilience.settingsDrawer.keys.${spec.key}.label`);
            const description =
              remote?.description ?? t(`mon.resilience.settingsDrawer.keys.${spec.key}.desc`);

            return (
              <div
                key={spec.key}
                className={cn(
                  'flex flex-col justify-between gap-3 px-3.5 py-3 transition-colors sm:flex-row sm:items-center',
                  isDirty && 'bg-primary-subtle/30',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-fg">{displayName}</span>
                    {description && (
                      <Hint content={description}>
                        <span className="inline-flex cursor-help items-center text-muted transition-colors hover:text-info-fg">
                          <CircleAlert className="size-3.5" />
                        </span>
                      </Hint>
                    )}
                    {isDirty && (
                      <Badge tone="info" size="xs">
                        {t('mon.resilience.settingsDrawer.unsavedBadge')}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-2xs text-muted">{spec.key}</div>
                  {err && <div className="mt-1 text-2xs text-crit-fg">{err}</div>}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {spec.valueType === 'BOOLEAN' ? (
                    <Switch
                      aria-label={displayName}
                      checked={Boolean(currentValue)}
                      disabled={!isEditable || bulkSaveMut.isPending}
                      onCheckedChange={(checked) => applyDraftValue(spec, checked)}
                    />
                  ) : (
                    <Input
                      type="number"
                      aria-label={displayName}
                      value={
                        currentValue === undefined || currentValue === null
                          ? ''
                          : String(currentValue)
                      }
                      step="1"
                      disabled={!isEditable || bulkSaveMut.isPending}
                      onChange={(e) => applyDraftValue(spec, e.target.value)}
                      className={cn(
                        'h-8 w-28 text-right font-mono text-xs tabular-nums',
                        err && 'border-crit focus-visible:border-crit',
                      )}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </DetailSection>
    );
  };

  const renderEnvSection = (
    groupKey: 'apiEnv' | 'dbEnv' | 'httpRetryEnv' | 'httpOpsEnv',
    rows: readonly EnvItemRow[],
  ) => (
    <DetailSection
      title={t(`mon.resilience.settingsDrawer.groups.${groupKey}`)}
      actions={
        <Badge tone="unknown" size="xs">
          {t('mon.resilience.common.readOnlyEnv')}
        </Badge>
      }
    >
      <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-panel-2/40">
        {rows.map((row) => (
          <div
            key={row.key}
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
          >
            <span className="truncate font-mono font-medium text-fg-2">{row.label}</span>
            <span className="shrink-0 font-mono font-semibold text-fg tabular-nums">
              {row.value}
            </span>
          </div>
        ))}
      </div>
    </DetailSection>
  );

  const boolBadge = (v: boolean | undefined) =>
    v === undefined ? (
      NO_VALUE
    ) : (
      <Badge tone={v ? 'ok' : 'unknown'} size="xs">
        {t(v ? 'mon.resilience.common.enabled' : 'mon.resilience.common.disabled')}
      </Badge>
    );

  const tabLabel = (id: ResilienceSettingsTabId, baseLabel: string) =>
    dirtyByTab[id] > 0 ? `${baseLabel} • ${dirtyByTab[id]}` : baseLabel;

  const isLoadingInitial =
    settingsQuery.isPending && !settingsQuery.data && !config && !resilience;
  const isErrorInitial =
    settingsQuery.error && !isForbidden && !config && !resilience;

  const wrapTabBody = (content: React.ReactNode) => {
    if (isLoadingInitial) return <PanelState status="loading" skeleton="rows" />;
    if (isErrorInitial) {
      return (
        <PanelState
          status="error"
          error={settingsQuery.error}
          onRetry={() => void settingsQuery.refetch()}
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        {isForbidden && (
          <div className="rounded-xl border border-warn-border/60 border-l-[3px] border-l-warn bg-warn-bg/60 p-3 text-xs leading-relaxed text-warn-fg">
            {t('mon.resilience.settingsDrawer.readOnlyFallback')}
          </div>
        )}
        {content}
      </div>
    );
  };

  const tabs: DetailTab[] = [
    {
      id: 'api',
      label: tabLabel('api', t('mon.resilience.settingsDrawer.tabs.api')),
      content: wrapTabBody(
        <>
          {renderSpecGroup('apiDynamic')}
          {renderEnvSection('apiEnv', [
            {
              key: 'connectionTimeoutMs',
              label: t('mon.resilience.settingsDrawer.envLabels.connectionTimeoutMs'),
              value: f.duration(resilience?.api.connectionTimeoutMs),
            },
            {
              key: 'keepAliveTimeoutMs',
              label: t('mon.resilience.settingsDrawer.envLabels.keepAliveTimeoutMs'),
              value: f.duration(resilience?.api.keepAliveTimeoutMs),
            },
          ])}
        </>,
      ),
    },
    {
      id: 'db',
      label: tabLabel('db', t('mon.resilience.settingsDrawer.tabs.db')),
      content: wrapTabBody(
        <>
          {renderSpecGroup('dbDynamic')}
          {renderEnvSection('dbEnv', [
            {
              key: 'connectTimeoutMs',
              label: t('mon.resilience.settingsDrawer.envLabels.connectTimeoutMs'),
              value: f.duration(resilience?.database.connectTimeoutMs),
            },
            {
              key: 'queryTimeoutMs',
              label: t('mon.resilience.settingsDrawer.envLabels.queryTimeoutMs'),
              value: f.duration(resilience?.database.queryTimeoutMs),
            },
            {
              key: 'transactionTimeoutMs',
              label: t('mon.resilience.settingsDrawer.envLabels.transactionTimeoutMs'),
              value: f.duration(resilience?.database.transactionTimeoutMs),
            },
          ])}
        </>,
      ),
    },
    {
      id: 'circuit-retry',
      label: tabLabel('circuit-retry', t('mon.resilience.settingsDrawer.tabs.circuitRetry')),
      content: wrapTabBody(
        <>
          {renderSpecGroup('httpTimeoutRetry')}
          {renderSpecGroup('httpCircuitBreaker')}
          {renderEnvSection('httpRetryEnv', [
            {
              key: 'respectRetryAfter',
              label: t('mon.resilience.settingsDrawer.envLabels.respectRetryAfter'),
              value: boolBadge(config?.retry.respectRetryAfter),
            },
            {
              key: 'retryNonIdempotent',
              label: t('mon.resilience.settingsDrawer.envLabels.retryNonIdempotent'),
              value: boolBadge(config?.retry.retryNonIdempotent),
            },
          ])}
        </>,
      ),
    },
    {
      id: 'bulkhead-storm',
      label: tabLabel('bulkhead-storm', t('mon.resilience.settingsDrawer.tabs.bulkheadStorm')),
      content: wrapTabBody(
        <>
          {renderSpecGroup('httpBulkhead')}
          {renderSpecGroup('httpRetryStorm')}
          {renderEnvSection('httpOpsEnv', [
            {
              key: 'opsResetEnabled',
              label: t('mon.resilience.settingsDrawer.envLabels.opsResetEnabled'),
              value: boolBadge(config?.opsResetEnabled),
            },
            {
              key: 'loggingEnabled',
              label: t('mon.resilience.settingsDrawer.envLabels.loggingEnabled'),
              value: boolBadge(config?.logging.enabled),
            },
            {
              key: 'maxErrorBodyLength',
              label: t('mon.resilience.settingsDrawer.envLabels.maxErrorBodyLength'),
              value: config ? f.number(config.logging.maxErrorBodyLength) : NO_VALUE,
            },
            {
              key: 'configuredServices',
              label: t('mon.resilience.settingsDrawer.envLabels.configuredServicesCount', {
                count: config?.configuredServices.length ?? 0,
              }),
              value:
                config && config.configuredServices.length > 0
                  ? config.configuredServices.map((s) => s.name).join(', ')
                  : NO_VALUE,
            },
          ])}
        </>,
      ),
    },
  ];

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.resilience.settingsDrawer.title')}
      subtitle={t('mon.resilience.settingsDrawer.subtitle')}
      status={
        isEditable
          ? { tone: 'ok', label: t('mon.resilience.common.editable') }
          : { tone: 'unknown', label: t('mon.resilience.common.readOnly') }
      }
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => onTabChange(id as ResilienceSettingsTabId)}
      actions={
        isEditable && (
          <div className="flex flex-wrap items-center gap-2">
            {dirtyCount > 0 && (
              <Badge tone="info" size="xs" className="tabular-nums">
                {t('mon.resilience.settingsDrawer.unsavedCount', { count: dirtyCount })}
              </Badge>
            )}
            <Button
              size="xs"
              variant="secondary"
              disabled={dirtyCount === 0 || bulkSaveMut.isPending}
              onClick={handleDiscard}
            >
              <RotateCcw className="size-3" />
              <span>{t('mon.resilience.settingsDrawer.discardChanges')}</span>
            </Button>
            <Button
              size="xs"
              variant="primary"
              disabled={dirtyCount === 0 || hasValidationErrors || bulkSaveMut.isPending}
              onClick={handleSave}
            >
              <Save className="size-3" />
              <span>
                {t('mon.resilience.settingsDrawer.saveChanges', { count: dirtyCount })}
              </span>
            </Button>
          </div>
        )
      }
    />
  );
};
