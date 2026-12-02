import React, { useMemo, useState } from 'react';
import { CircleAlert, RotateCcw, Save } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useAppMutation, useLiveQuery } from '@core/data';
import { cn } from '@core/lib/cn';
import { ApiError } from '@core/services/api';
import { Badge, Button, Hint, Input, Switch } from '@core/ui/primitives';
import { ConfirmDialog, DetailSection, DetailSheet, PanelState } from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { HEALTH_KEYS } from '../../services/health.api';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type { HealthRuntimeConfig } from '../../types/health.types';
import type { DynamicSettingItemDto } from '../../types/system-ops.types';

interface HealthSettingSpec {
  key: string;
  runtimeField: keyof HealthRuntimeConfig;
  valueType: 'NUMBER' | 'BOOLEAN';
  min?: number;
  max?: number;
  integerOnly?: boolean;
  step?: string;
}

interface HealthSettingGroupSpec {
  id: 'process' | 'databaseMigration' | 'redisQueue' | 'storageProviders' | 'publicSecurity';
  items: readonly HealthSettingSpec[];
}

const HEALTH_SETTING_GROUPS: readonly HealthSettingGroupSpec[] = [
  {
    id: 'process',
    items: [
      { key: 'health.liveness.event_loop_lag_warn_ms', runtimeField: 'eventLoopLagWarnMs', valueType: 'NUMBER', min: 20, max: 10000, integerOnly: true, step: '1' },
      { key: 'health.liveness.heap_limit_ratio', runtimeField: 'heapLimitRatio', valueType: 'NUMBER', min: 0.5, max: 0.99, integerOnly: false, step: '0.01' },
    ],
  },
  {
    id: 'databaseMigration',
    items: [
      { key: 'health.db.timeout_ms', runtimeField: 'dbTimeoutMs', valueType: 'NUMBER', min: 200, max: 30000, integerOnly: true, step: '100' },
      { key: 'health.migration.check_enabled', runtimeField: 'migrationCheckEnabled', valueType: 'BOOLEAN' },
      { key: 'health.migration.cache_ttl_sec', runtimeField: 'migrationCacheTtlSec', valueType: 'NUMBER', min: 0, max: 3600, integerOnly: true, step: '1' },
      { key: 'health.readiness.fail_on_pending_migration', runtimeField: 'failOnPendingMigration', valueType: 'BOOLEAN' },
    ],
  },
  {
    id: 'redisQueue',
    items: [
      { key: 'health.redis.timeout_ms', runtimeField: 'redisTimeoutMs', valueType: 'NUMBER', min: 200, max: 30000, integerOnly: true, step: '100' },
      { key: 'health.redis.degraded_latency_ms', runtimeField: 'redisDegradedLatencyMs', valueType: 'NUMBER', min: 10, max: 10000, integerOnly: true, step: '10' },
      { key: 'health.queue.backlog_warn_threshold', runtimeField: 'queueBacklogWarnThreshold', valueType: 'NUMBER', min: 1, max: 1000000, integerOnly: true, step: '10' },
      { key: 'health.queue.failed_warn_threshold', runtimeField: 'queueFailedWarnThreshold', valueType: 'NUMBER', min: 1, max: 1000000, integerOnly: true, step: '1' },
      { key: 'health.queue.require_active_workers', runtimeField: 'queueRequireActiveWorkers', valueType: 'BOOLEAN' },
    ],
  },
  {
    id: 'storageProviders',
    items: [
      { key: 'health.storage.timeout_ms', runtimeField: 'storageTimeoutMs', valueType: 'NUMBER', min: 200, max: 30000, integerOnly: true, step: '100' },
      { key: 'health.storage.write_probe_enabled', runtimeField: 'storageWriteProbeEnabled', valueType: 'BOOLEAN' },
      { key: 'health.providers.active_probe_enabled', runtimeField: 'providersActiveProbeEnabled', valueType: 'BOOLEAN' },
      { key: 'health.providers.timeout_ms', runtimeField: 'providersTimeoutMs', valueType: 'NUMBER', min: 200, max: 30000, integerOnly: true, step: '100' },
    ],
  },
  {
    id: 'publicSecurity',
    items: [
      { key: 'health.public.hide_details', runtimeField: 'hidePublicDetails', valueType: 'BOOLEAN' },
    ],
  },
];

type RiskyToggleKey =
  | 'health.storage.write_probe_enabled'
  | 'health.readiness.fail_on_pending_migration';

interface HealthSettingsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  runtimeConfig?: HealthRuntimeConfig;
}

export const HealthSettingsDrawer: React.FC<HealthSettingsDrawerProps> = ({
  open,
  onOpenChange,
  runtimeConfig,
}) => {
  const { t } = useLocale();
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [riskyConfirmKey, setRiskyConfirmKey] = useState<RiskyToggleKey | null>(null);

  const settingsQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.dynamicSettings,
    systemOpsApi.getDynamicSettings,
    { tier: 'slow', enabled: open },
  );

  const settingsMap = useMemo(() => {
    const map = new Map<string, DynamicSettingItemDto>();
    for (const item of settingsQuery.data ?? []) {
      if (item.key.startsWith('health.')) {
        map.set(item.key, item);
      }
    }
    return map;
  }, [settingsQuery.data]);

  const isForbidden = settingsQuery.error instanceof ApiError && settingsQuery.error.status === 403;
  const isEditable = !isForbidden && settingsMap.size > 0;

  const bulkSaveMut = useAppMutation({
    mutationFn: (items: Array<{ key: string; value: unknown }>) =>
      systemOpsApi.bulkUpdateDynamicSettings(items),
    invalidate: [
      HEALTH_KEYS.all,
      SYSTEM_OPS_KEYS.dynamicSettings,
      MONITORING_KEYS.healthPing,
      MONITORING_KEYS.overview,
    ],
    success: (_data, vars) => t('mon.health.settingsDrawer.savedSuccess', { count: vars.length }),
    error: t('mon.health.settingsDrawer.saveError'),
    onSuccess: () => {
      setDrafts({});
      setErrors({});
    },
  });

  const getBaseValue = (spec: HealthSettingSpec): unknown => {
    const remote = settingsMap.get(spec.key);
    if (remote) return remote.value;
    if (runtimeConfig) return runtimeConfig[spec.runtimeField];
    return undefined;
  };

  const getCurrentValue = (spec: HealthSettingSpec): unknown => {
    if (spec.key in drafts) return drafts[spec.key];
    return getBaseValue(spec);
  };

  const dirtyEntries = useMemo(() => {
    const list: Array<{ spec: HealthSettingSpec; value: unknown }> = [];
    for (const group of HEALTH_SETTING_GROUPS) {
      for (const spec of group.items) {
        if (!(spec.key in drafts)) continue;
        const base = settingsMap.get(spec.key)?.value ?? runtimeConfig?.[spec.runtimeField];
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
  }, [drafts, settingsMap, runtimeConfig]);

  const validateNumber = (spec: HealthSettingSpec, raw: string, item?: DynamicSettingItemDto): string | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return t('mon.health.settingsDrawer.invalidNumber');
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return t('mon.health.settingsDrawer.invalidNumber');

    const rules = item?.validationRules;
    const min = typeof rules?.['min'] === 'number' ? rules['min'] : spec.min;
    const max = typeof rules?.['max'] === 'number' ? rules['max'] : spec.max;
    const integerOnly =
      typeof rules?.['integerOnly'] === 'boolean' ? rules['integerOnly'] : spec.integerOnly;

    if (integerOnly && !Number.isInteger(num)) {
      return t('mon.health.settingsDrawer.invalidInteger');
    }
    if (min !== undefined && max !== undefined && (num < min || num > max)) {
      return t('mon.health.settingsDrawer.invalidRange', { min, max });
    }
    return undefined;
  };

  const applyDraftValue = (spec: HealthSettingSpec, nextValue: unknown) => {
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

  const handleToggleChange = (spec: HealthSettingSpec, nextChecked: boolean) => {
    if (
      nextChecked &&
      (spec.key === 'health.storage.write_probe_enabled' ||
        spec.key === 'health.readiness.fail_on_pending_migration')
    ) {
      setRiskyConfirmKey(spec.key);
      return;
    }
    applyDraftValue(spec, nextChecked);
  };

  const handleDiscard = () => {
    setDrafts({});
    setErrors({});
  };

  const handleSave = () => {
    if (dirtyEntries.length === 0 || Object.keys(errors).length > 0) return;
    const payload = dirtyEntries.map(({ spec, value }) => ({
      key: spec.key,
      value: spec.valueType === 'BOOLEAN' ? Boolean(value) : Number(value),
    }));
    bulkSaveMut.mutate(payload);
  };

  const riskySpec = useMemo(() => {
    if (!riskyConfirmKey) return null;
    for (const g of HEALTH_SETTING_GROUPS) {
      const found = g.items.find((i) => i.key === riskyConfirmKey);
      if (found) return found;
    }
    return null;
  }, [riskyConfirmKey]);

  const dirtyCount = Object.keys(drafts).length;
  const hasValidationErrors = Object.keys(errors).length > 0;

  return (
    <>
      <DetailSheet
        open={open}
        onOpenChange={onOpenChange}
        title={t('mon.health.settingsDrawer.title')}
        subtitle={t('mon.health.settingsDrawer.subtitle')}
        status={
          isEditable
            ? { tone: 'ok', label: t('mon.health.common.editable') }
            : { tone: 'unknown', label: t('mon.health.common.readOnly') }
        }
        width="lg"
        actions={
          isEditable && (
            <div className="flex flex-wrap items-center gap-2">
              {dirtyCount > 0 && (
                <Badge tone="info" size="xs" className="tabular-nums">
                  {t('mon.health.settingsDrawer.unsavedCount', { count: dirtyCount })}
                </Badge>
              )}
              <Button
                size="xs"
                variant="secondary"
                disabled={dirtyCount === 0 || bulkSaveMut.isPending}
                onClick={handleDiscard}
              >
                <RotateCcw />
                <span>{t('mon.health.settingsDrawer.discardChanges')}</span>
              </Button>
              <Button
                size="xs"
                variant="primary"
                disabled={dirtyCount === 0 || hasValidationErrors || bulkSaveMut.isPending}
                onClick={handleSave}
              >
                <Save />
                <span>{t('mon.health.settingsDrawer.saveChanges', { count: dirtyCount })}</span>
              </Button>
            </div>
          )
        }
      >
        {settingsQuery.isPending && !settingsQuery.data && !runtimeConfig ? (
          <PanelState status="loading" skeleton="rows" />
        ) : settingsQuery.error && !isForbidden && !runtimeConfig ? (
          <PanelState
            status="error"
            error={settingsQuery.error}
            onRetry={() => void settingsQuery.refetch()}
          />
        ) : (
          <div className="flex flex-col gap-5">
            {isForbidden && (
              <div className="rounded-xl border border-warn-border/60 border-l-[3px] border-l-warn bg-warn-bg/60 p-3 text-xs leading-relaxed text-warn-fg">
                {t('mon.health.settingsDrawer.readOnlyFallback')}
              </div>
            )}

            {HEALTH_SETTING_GROUPS.map((group) => (
              <DetailSection
                key={group.id}
                title={t(`mon.health.settingsDrawer.groups.${group.id}`)}
              >
                <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-panel-2/50">
                  {group.items.map((spec) => {
                    const remote = settingsMap.get(spec.key);
                    const currentValue = getCurrentValue(spec);
                    const isDirty = spec.key in drafts;
                    const err = errors[spec.key];
                    const displayName = remote?.name ?? spec.key;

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
                            {remote?.description && (
                              <Hint content={remote.description}>
                                <span className="inline-flex cursor-help items-center text-muted transition-colors hover:text-info-fg">
                                  <CircleAlert className="size-3.5" />
                                </span>
                              </Hint>
                            )}
                            {isDirty && (
                              <Badge tone="info" size="xs">
                                {t('mon.health.settingsDrawer.unsavedBadge')}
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
                              onCheckedChange={(checked) => handleToggleChange(spec, checked)}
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
                              step={spec.step}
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
          </div>
        )}
      </DetailSheet>

      <ConfirmDialog
        open={Boolean(riskyConfirmKey)}
        onOpenChange={(o) => {
          if (!o) setRiskyConfirmKey(null);
        }}
        tone="primary"
        title={
          riskyConfirmKey === 'health.storage.write_probe_enabled'
            ? t('mon.health.settingsDrawer.confirmRisky.writeProbeTitle')
            : t('mon.health.settingsDrawer.confirmRisky.failMigrationTitle')
        }
        description={
          riskyConfirmKey === 'health.storage.write_probe_enabled'
            ? t('mon.health.settingsDrawer.confirmRisky.writeProbeDesc')
            : t('mon.health.settingsDrawer.confirmRisky.failMigrationDesc')
        }
        impact={
          riskyConfirmKey === 'health.storage.write_probe_enabled'
            ? [
                t('mon.health.settingsDrawer.confirmRisky.writeProbeImpact1'),
                t('mon.health.settingsDrawer.confirmRisky.writeProbeImpact2'),
              ]
            : [
                t('mon.health.settingsDrawer.confirmRisky.failMigrationImpact1'),
                t('mon.health.settingsDrawer.confirmRisky.failMigrationImpact2'),
              ]
        }
        confirmLabel={t('mon.health.settingsDrawer.confirmRisky.confirmEnable')}
        onConfirm={() => {
          if (riskySpec) {
            applyDraftValue(riskySpec, true);
          }
          setRiskyConfirmKey(null);
        }}
      />
    </>
  );
};
