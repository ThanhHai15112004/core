import React, { useMemo, useState } from 'react';
import { CircleAlert, RotateCcw, Save } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { ApiError } from '@core/services/api';
import { Badge, Button, Hint, Input, Switch } from '@core/ui/primitives';
import { DetailSection, DetailSheet, PanelState } from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { RUNTIMES_KEYS } from '../../services/runtimes.api';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type { AutoscalingOverviewDto } from '../../types/runtimes.types';
import type { ConfigItemDto, DynamicSettingItemDto } from '../../types/system-ops.types';

interface ScalingSettingSpec {
  key: string;
  i18nId: string;
  valueType: 'NUMBER' | 'BOOLEAN';
  min?: number;
  max?: number;
  integerOnly?: boolean;
  fallbackValue: (autoscaling?: AutoscalingOverviewDto) => unknown;
}

interface ScalingGroupSpec {
  id: 'general' | 'api' | 'worker' | 'database';
  items: readonly ScalingSettingSpec[];
}

const SCALING_GROUPS: readonly ScalingGroupSpec[] = [
  {
    id: 'general',
    items: [
      {
        key: 'autoscaling.enabled',
        i18nId: 'enabled',
        valueType: 'BOOLEAN',
        fallbackValue: (a) => a?.enabled,
      },
      {
        key: 'autoscaling.tolerance_percent',
        i18nId: 'tolerance_percent',
        valueType: 'NUMBER',
        min: 0,
        max: 50,
        integerOnly: true,
        fallbackValue: (a) => a?.tolerancePercent,
      },
    ],
  },
  {
    id: 'api',
    items: [
      {
        key: 'autoscaling.api.min_replicas',
        i18nId: 'api_min_replicas',
        valueType: 'NUMBER',
        min: 1,
        max: 200,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.api.policy.minReplicas,
      },
      {
        key: 'autoscaling.api.max_replicas',
        i18nId: 'api_max_replicas',
        valueType: 'NUMBER',
        min: 1,
        max: 500,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.api.policy.maxReplicas,
      },
      {
        key: 'autoscaling.api.scale_up_cooldown_sec',
        i18nId: 'api_scale_up_cooldown_sec',
        valueType: 'NUMBER',
        min: 0,
        max: 3600,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.api.policy.scaleUpCooldownSec,
      },
      {
        key: 'autoscaling.api.scale_down_cooldown_sec',
        i18nId: 'api_scale_down_cooldown_sec',
        valueType: 'NUMBER',
        min: 0,
        max: 7200,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.api.policy.scaleDownCooldownSec,
      },
      {
        key: 'autoscaling.api.scale_up_max_step',
        i18nId: 'api_scale_up_max_step',
        valueType: 'NUMBER',
        min: 1,
        max: 50,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.api.policy.scaleUpMaxStep,
      },
      {
        key: 'autoscaling.api.scale_down_max_step',
        i18nId: 'api_scale_down_max_step',
        valueType: 'NUMBER',
        min: 1,
        max: 50,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.api.policy.scaleDownMaxStep,
      },
      {
        key: 'autoscaling.api.target_cpu_percent',
        i18nId: 'api_target_cpu_percent',
        valueType: 'NUMBER',
        min: 10,
        max: 95,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.api.policy.targetCpuPercent,
      },
      {
        key: 'autoscaling.api.target_memory_percent',
        i18nId: 'api_target_memory_percent',
        valueType: 'NUMBER',
        min: 10,
        max: 95,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.api.policy.targetMemoryPercent,
      },
      {
        key: 'autoscaling.api.target_in_flight',
        i18nId: 'api_target_in_flight',
        valueType: 'NUMBER',
        min: 1,
        max: 100000,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.api.policy.targetInFlightPerInstance,
      },
    ],
  },
  {
    id: 'worker',
    items: [
      {
        key: 'autoscaling.worker.min_replicas',
        i18nId: 'worker_min_replicas',
        valueType: 'NUMBER',
        min: 1,
        max: 200,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.worker.policy.minReplicas,
      },
      {
        key: 'autoscaling.worker.max_replicas',
        i18nId: 'worker_max_replicas',
        valueType: 'NUMBER',
        min: 1,
        max: 500,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.worker.policy.maxReplicas,
      },
      {
        key: 'autoscaling.worker.scale_up_cooldown_sec',
        i18nId: 'worker_scale_up_cooldown_sec',
        valueType: 'NUMBER',
        min: 0,
        max: 3600,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.worker.policy.scaleUpCooldownSec,
      },
      {
        key: 'autoscaling.worker.scale_down_cooldown_sec',
        i18nId: 'worker_scale_down_cooldown_sec',
        valueType: 'NUMBER',
        min: 0,
        max: 7200,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.worker.policy.scaleDownCooldownSec,
      },
      {
        key: 'autoscaling.worker.scale_up_max_step',
        i18nId: 'worker_scale_up_max_step',
        valueType: 'NUMBER',
        min: 1,
        max: 50,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.worker.policy.scaleUpMaxStep,
      },
      {
        key: 'autoscaling.worker.scale_down_max_step',
        i18nId: 'worker_scale_down_max_step',
        valueType: 'NUMBER',
        min: 1,
        max: 50,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.worker.policy.scaleDownMaxStep,
      },
      {
        key: 'autoscaling.worker.target_cpu_percent',
        i18nId: 'worker_target_cpu_percent',
        valueType: 'NUMBER',
        min: 10,
        max: 95,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.worker.policy.targetCpuPercent,
      },
      {
        key: 'autoscaling.worker.target_memory_percent',
        i18nId: 'worker_target_memory_percent',
        valueType: 'NUMBER',
        min: 10,
        max: 95,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.worker.policy.targetMemoryPercent,
      },
      {
        key: 'autoscaling.worker.target_backlog',
        i18nId: 'worker_target_backlog',
        valueType: 'NUMBER',
        min: 1,
        max: 1000000,
        integerOnly: true,
        fallbackValue: (a) => a?.workloads.worker.policy.targetBacklogPerInstance,
      },
    ],
  },
  {
    id: 'database',
    items: [
      {
        key: 'autoscaling.db.max_connections_budget',
        i18nId: 'db_max_connections_budget',
        valueType: 'NUMBER',
        min: 10,
        max: 100000,
        integerOnly: true,
        fallbackValue: (a) => a?.databaseImpact.maxConnectionsBudget,
      },
      {
        key: 'autoscaling.db.warn_utilization_percent',
        i18nId: 'db_warn_utilization_percent',
        valueType: 'NUMBER',
        min: 10,
        max: 100,
        integerOnly: true,
        fallbackValue: () => 80,
      },
    ],
  },
];

const ENV_DISPLAY_KEYS: Array<{ domain: string; key: string; envName: string }> = [
  { domain: 'app', key: 'nodeEnv', envName: 'NODE_ENV' },
  { domain: 'runtime', key: 'supervisor', envName: 'RUNTIME_SUPERVISOR' },
  { domain: 'runtime', key: 'drainDelayMs', envName: 'RUNTIME_DRAIN_DELAY_MS' },
  { domain: 'runtime', key: 'scheduler.maintenanceCron', envName: 'SCHEDULER_MAINTENANCE_CRON' },
  { domain: 'runtime', key: 'actionsEnabled', envName: 'OPS_RUNTIME_ACTIONS_ENABLED' },
];

interface ScalingSettingsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  autoscaling?: AutoscalingOverviewDto;
}

export const ScalingSettingsDrawer: React.FC<ScalingSettingsDrawerProps> = ({
  open,
  onOpenChange,
  autoscaling,
}) => {
  const { t } = useLocale();
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const settingsQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.dynamicSettings,
    systemOpsApi.getDynamicSettings,
    { tier: 'slow', enabled: open },
  );

  const configQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.configuration,
    systemOpsApi.getConfiguration,
    { tier: 'slow', enabled: open },
  );

  const settingsMap = useMemo(() => {
    const map = new Map<string, DynamicSettingItemDto>();
    for (const item of settingsQuery.data ?? []) {
      if (item.key.startsWith('autoscaling.')) {
        map.set(item.key, item);
      }
    }
    return map;
  }, [settingsQuery.data]);

  const overriddenSet = useMemo(
    () => new Set(autoscaling?.overriddenKeys ?? []),
    [autoscaling?.overriddenKeys],
  );

  const envItems = useMemo(() => {
    const all: ConfigItemDto[] = configQuery.data ?? [];
    return ENV_DISPLAY_KEYS.map((spec) => {
      const found = all.find((c) => c.domain === spec.domain && c.key === spec.key);
      return {
        envName: spec.envName,
        value: found ? String(found.value ?? NO_VALUE) : NO_VALUE,
        source: found?.source ?? null,
      };
    });
  }, [configQuery.data]);

  const isForbidden = settingsQuery.error instanceof ApiError && settingsQuery.error.status === 403;
  const isEditable = !isForbidden && settingsMap.size > 0;

  const bulkSaveMut = useAppMutation({
    mutationFn: (items: Array<{ key: string; value: unknown }>) =>
      systemOpsApi.bulkUpdateDynamicSettings(items),
    invalidate: [
      RUNTIMES_KEYS.autoscaling,
      RUNTIMES_KEYS.hpaAll,
      SYSTEM_OPS_KEYS.dynamicSettings,
      MONITORING_KEYS.runtimes,
    ],
    success: (_data, vars) => t('mon.runtimes.settingsDrawer.savedSuccess', { count: vars.length }),
    error: t('mon.runtimes.settingsDrawer.saveError'),
    onSuccess: () => {
      setDrafts({});
      setErrors({});
    },
  });

  const getBaseValue = (spec: ScalingSettingSpec): unknown => {
    const remote = settingsMap.get(spec.key);
    if (remote) return remote.value;
    return spec.fallbackValue(autoscaling);
  };

  const getCurrentValue = (spec: ScalingSettingSpec, nextDrafts = drafts): unknown => {
    if (spec.key in nextDrafts) return nextDrafts[spec.key];
    return getBaseValue(spec);
  };

  const validateNumber = (
    spec: ScalingSettingSpec,
    raw: string,
    item?: DynamicSettingItemDto,
  ): string | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return t('mon.runtimes.settingsDrawer.invalidNumber');
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return t('mon.runtimes.settingsDrawer.invalidNumber');

    const rules = item?.validationRules;
    const min = typeof rules?.['min'] === 'number' ? rules['min'] : spec.min;
    const max = typeof rules?.['max'] === 'number' ? rules['max'] : spec.max;
    const integerOnly =
      typeof rules?.['integerOnly'] === 'boolean' ? rules['integerOnly'] : spec.integerOnly;

    if (integerOnly && !Number.isInteger(num)) {
      return t('mon.runtimes.settingsDrawer.invalidInteger');
    }
    if (min !== undefined && max !== undefined && (num < min || num > max)) {
      return t('mon.runtimes.settingsDrawer.invalidRange', { min, max });
    }
    return undefined;
  };

  const minMaxCrossError = useMemo(() => {
    const nextErrors: Record<string, string> = {};
    const pairs: Array<[string, string]> = [
      ['autoscaling.api.min_replicas', 'autoscaling.api.max_replicas'],
      ['autoscaling.worker.min_replicas', 'autoscaling.worker.max_replicas'],
    ];
    for (const [minKey, maxKey] of pairs) {
      const minSpec = SCALING_GROUPS.flatMap((g) => g.items).find((i) => i.key === minKey)!;
      const maxSpec = SCALING_GROUPS.flatMap((g) => g.items).find((i) => i.key === maxKey)!;
      const minNum = Number(getCurrentValue(minSpec));
      const maxNum = Number(getCurrentValue(maxSpec));
      if (Number.isFinite(minNum) && Number.isFinite(maxNum) && minNum > maxNum) {
        const msg = t('mon.runtimes.settingsDrawer.invalidMinMaxOrder');
        nextErrors[minKey] = msg;
        nextErrors[maxKey] = msg;
      }
    }
    return nextErrors;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drafts, settingsMap, autoscaling, t]);

  const applyDraftValue = (spec: ScalingSettingSpec, nextValue: unknown) => {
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
    const list: Array<{ spec: ScalingSettingSpec; value: unknown }> = [];
    for (const group of SCALING_GROUPS) {
      for (const spec of group.items) {
        if (!(spec.key in drafts)) continue;
        const base = settingsMap.get(spec.key)?.value ?? spec.fallbackValue(autoscaling);
        const nextVal = drafts[spec.key];
        if (spec.valueType === 'BOOLEAN') {
          if (Boolean(nextVal) !== Boolean(base)) list.push({ spec, value: Boolean(nextVal) });
        } else {
          const parsed = Number(nextVal);
          if (String(nextVal ?? '') !== String(base ?? '') && !Number.isNaN(parsed)) {
            list.push({ spec, value: parsed });
          } else if (String(nextVal ?? '').trim() === '' || Number.isNaN(parsed)) {
            list.push({ spec, value: nextVal });
          }
        }
      }
    }
    return list;
  }, [drafts, settingsMap, autoscaling]);

  const mergedErrors = useMemo(() => ({ ...minMaxCrossError, ...errors }), [minMaxCrossError, errors]);
  const dirtyCount = Object.keys(drafts).length;
  const hasValidationErrors = Object.keys(mergedErrors).length > 0;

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

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.runtimes.settingsDrawer.title')}
      subtitle={t('mon.runtimes.settingsDrawer.subtitle')}
      status={
        isEditable
          ? { tone: 'ok', label: t('mon.runtimes.common.editable') }
          : { tone: 'unknown', label: t('mon.runtimes.common.readOnly') }
      }
      actions={
        isEditable && (
          <div className="flex flex-wrap items-center gap-2">
            {dirtyCount > 0 && (
              <Badge tone="info" size="xs" className="tabular-nums">
                {t('mon.runtimes.settingsDrawer.unsavedCount', { count: dirtyCount })}
              </Badge>
            )}
            <Button
              size="xs"
              variant="secondary"
              disabled={dirtyCount === 0 || bulkSaveMut.isPending}
              onClick={handleDiscard}
            >
              <RotateCcw />
              <span>{t('mon.runtimes.settingsDrawer.discardChanges')}</span>
            </Button>
            <Button
              size="xs"
              variant="primary"
              disabled={dirtyCount === 0 || hasValidationErrors || bulkSaveMut.isPending}
              onClick={handleSave}
            >
              <Save />
              <span>{t('mon.runtimes.settingsDrawer.saveChanges', { count: dirtyCount })}</span>
            </Button>
          </div>
        )
      }
    >
      {settingsQuery.isPending && !settingsQuery.data && !autoscaling ? (
        <PanelState status="loading" skeleton="rows" />
      ) : settingsQuery.error && !isForbidden && !autoscaling ? (
        <PanelState
          status="error"
          error={settingsQuery.error}
          onRetry={() => void settingsQuery.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {isForbidden && (
            <div className="rounded-xl border border-warn-border/60 border-l-[3px] border-l-warn bg-warn-bg/60 p-3 text-xs leading-relaxed text-warn-fg">
              {t('mon.runtimes.settingsDrawer.readOnlyFallback')}
            </div>
          )}

          {SCALING_GROUPS.map((group) => (
            <DetailSection
              key={group.id}
              title={t(`mon.runtimes.settingsDrawer.groups.${group.id}`)}
            >
              <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-panel-2/50">
                {group.items.map((spec) => {
                  const remote = settingsMap.get(spec.key);
                  const currentValue = getCurrentValue(spec);
                  const isDirty = spec.key in drafts;
                  const isOverridden = overriddenSet.has(spec.key);
                  const err = mergedErrors[spec.key];
                  const displayName =
                    remote?.name ?? t(`mon.runtimes.settingsDrawer.keys.${spec.i18nId}.label`);
                  const description =
                    remote?.description ?? t(`mon.runtimes.settingsDrawer.keys.${spec.i18nId}.desc`);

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
                          {isOverridden && (
                            <Badge tone="warn" size="xs">
                              {t('mon.runtimes.common.overriddenBadge')}
                            </Badge>
                          )}
                          {isDirty && (
                            <Badge tone="info" size="xs">
                              {t('mon.runtimes.settingsDrawer.unsavedBadge')}
                            </Badge>
                          )}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-2xs text-muted">
                          {spec.key}
                        </div>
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
          ))}

          {/* Read-only .env Config */}
          <DetailSection
            title={t('mon.runtimes.settingsDrawer.groups.envReadOnly')}
            actions={
              <Badge tone="unknown" size="xs">
                {t('mon.runtimes.common.readOnly')}
              </Badge>
            }
          >
            <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-panel-2/40">
              {envItems.map((env) => (
                <div
                  key={env.envName}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-mono font-medium text-fg-2">{env.envName}</span>
                  <div className="flex items-center gap-2">
                    {env.source && (
                      <Badge size="xs" className="font-mono">
                        {env.source}
                      </Badge>
                    )}
                    <span className="font-mono font-semibold text-fg">{env.value}</span>
                  </div>
                </div>
              ))}
            </div>
          </DetailSection>
        </div>
      )}
    </DetailSheet>
  );
};
