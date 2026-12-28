import React, { useCallback, useMemo, useState } from 'react';
import { CircleAlert, Lock, RotateCcw, Save } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { ApiError } from '@core/services/api';
import {
  Badge,
  Button,
  Hint,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import {
  CopyButton,
  DetailSection,
  DetailSheet,
  PanelState,
  type DetailTab,
} from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import { WORKER_OPS_KEYS, workerOpsApi } from '../../services/worker-ops.api';
import type { DynamicSettingItemDto } from '../../types/system-ops.types';
import type { WorkerConfigDto } from '../../types/worker-ops.types';
import { WORKER_SETTING_SPECS, type WorkerSettingSpec } from './worker-settings-specs';

export type WorkerSettingsTabId = 'runtime' | 'env';

interface WorkerSettingsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTab: WorkerSettingsTabId;
  onTabChange: (tab: WorkerSettingsTabId) => void;
}

const GROUPS: readonly WorkerSettingSpec['group'][] = [
  'concurrency',
  'retryBackoff',
  'executionRbac',
];

export const WorkerSettingsDrawer: React.FC<WorkerSettingsDrawerProps> = ({
  open,
  onOpenChange,
  activeTab,
  onTabChange,
}) => {
  const { t } = useLocale();
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const settingsQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.dynamicSettings,
    systemOpsApi.getDynamicSettings,
    { tier: 'slow', enabled: open },
  );

  const envConfigQuery = useLiveQuery(
    WORKER_OPS_KEYS.config,
    workerOpsApi.getConfig,
    { tier: 'slow', enabled: open },
  );

  const settingsMap = useMemo(() => {
    const map = new Map<string, DynamicSettingItemDto>();
    for (const item of settingsQuery.data ?? []) {
      if (item.key.startsWith('queue.')) {
        map.set(item.key, item);
      }
    }
    return map;
  }, [settingsQuery.data]);

  const groupedEnvItems = useMemo(() => {
    const map = new Map<string, WorkerConfigDto['items']>();
    for (const item of envConfigQuery.data?.items ?? []) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [envConfigQuery.data]);

  const isForbidden =
    settingsQuery.error instanceof ApiError && settingsQuery.error.status === 403;
  const isEditable = !isForbidden && settingsMap.size > 0;

  const bulkSaveMut = useAppMutation({
    mutationFn: (items: Array<{ key: string; value: unknown }>) =>
      systemOpsApi.bulkUpdateDynamicSettings(items),
    invalidate: [
      WORKER_OPS_KEYS.all,
      SYSTEM_OPS_KEYS.dynamicSettings,
      MONITORING_KEYS.overview,
    ],
    success: (_data, vars) =>
      t('mon.workers.settingsDrawer.savedSuccess', { count: vars.length }),
    error: t('mon.workers.settingsDrawer.saveError'),
    onSuccess: () => {
      setDrafts({});
      setErrors({});
    },
  });

  const getBaseValue = useCallback(
    (spec: WorkerSettingSpec): unknown => {
      const remote = settingsMap.get(spec.key);
      if (remote) return remote.value;
      return spec.defaultValue;
    },
    [settingsMap],
  );

  const getCurrentValue = useCallback(
    (spec: WorkerSettingSpec): unknown => {
      if (spec.key in drafts) return drafts[spec.key];
      return getBaseValue(spec);
    },
    [drafts, getBaseValue],
  );

  const validateNumber = (
    spec: WorkerSettingSpec,
    raw: string,
    item?: DynamicSettingItemDto,
  ): string | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return t('mon.workers.settingsDrawer.invalidNumber');
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return t('mon.workers.settingsDrawer.invalidNumber');

    const rules = item?.validationRules;
    const min = typeof rules?.['min'] === 'number' ? rules['min'] : spec.min;
    const max = typeof rules?.['max'] === 'number' ? rules['max'] : spec.max;
    const integerOnly =
      typeof rules?.['integerOnly'] === 'boolean' ? rules['integerOnly'] : spec.integerOnly;

    if (integerOnly && !Number.isInteger(num)) {
      return t('mon.workers.settingsDrawer.invalidInteger');
    }
    if (min !== undefined && max !== undefined && (num < min || num > max)) {
      return t('mon.workers.settingsDrawer.invalidRange', { min, max });
    }
    return undefined;
  };

  const crossFieldErrors = useMemo(() => {
    const out: Record<string, string> = {};
    const attemptsSpec = WORKER_SETTING_SPECS.find((s) => s.key === 'queue.retry.max_attempts');
    const capSpec = WORKER_SETTING_SPECS.find((s) => s.key === 'queue.retry.max_attempts_cap');
    if (attemptsSpec && capSpec) {
      const attempts = Number(getCurrentValue(attemptsSpec));
      const cap = Number(getCurrentValue(capSpec));
      if (Number.isFinite(attempts) && Number.isFinite(cap) && attempts > cap) {
        const msg = t('mon.workers.settingsDrawer.invalidAttemptsCapOrder');
        out[attemptsSpec.key] = msg;
        out[capSpec.key] = msg;
      }
    }
    return out;
  }, [getCurrentValue, t]);

  const applyDraftValue = (spec: WorkerSettingSpec, nextValue: unknown) => {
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

    if (spec.valueType === 'SELECT') {
      const nextStr = String(nextValue ?? '');
      setDrafts((prev) => {
        if (nextStr === String(base ?? '')) {
          const copy = { ...prev };
          delete copy[spec.key];
          return copy;
        }
        return { ...prev, [spec.key]: nextStr };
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
    const list: Array<{ spec: WorkerSettingSpec; value: unknown }> = [];
    for (const spec of WORKER_SETTING_SPECS) {
      if (!(spec.key in drafts)) continue;
      const base = getBaseValue(spec);
      const nextVal = drafts[spec.key];
      if (spec.valueType === 'BOOLEAN') {
        if (Boolean(nextVal) !== Boolean(base)) list.push({ spec, value: Boolean(nextVal) });
      } else if (spec.valueType === 'SELECT') {
        if (String(nextVal) !== String(base)) list.push({ spec, value: String(nextVal) });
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

  const handleDiscard = () => {
    setDrafts({});
    setErrors({});
  };

  const handleSave = () => {
    if (dirtyEntries.length === 0 || hasValidationErrors) return;
    const payload = dirtyEntries.map(({ spec, value }) => ({
      key: spec.key,
      value:
        spec.valueType === 'BOOLEAN'
          ? Boolean(value)
          : spec.valueType === 'SELECT'
            ? String(value)
            : Number(value),
    }));
    bulkSaveMut.mutate(payload);
  };

  const tabs: DetailTab[] = [
    {
      id: 'runtime',
      label:
        dirtyCount > 0
          ? `${t('mon.workers.settingsDrawer.tabs.runtime')} • ${dirtyCount}`
          : t('mon.workers.settingsDrawer.tabs.runtime'),
      content: settingsQuery.isPending && !settingsQuery.data ? (
        <PanelState status="loading" skeleton="rows" />
      ) : settingsQuery.error && !isForbidden && !settingsQuery.data ? (
        <PanelState
          status="error"
          error={settingsQuery.error}
          onRetry={() => void settingsQuery.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {isForbidden && (
            <div className="rounded-xl border border-warn-border/60 border-l-[3px] border-l-warn bg-warn-bg/60 p-3 text-xs leading-relaxed text-warn-fg">
              {t('mon.workers.settingsDrawer.readOnlyFallback')}
            </div>
          )}

          {GROUPS.map((group) => {
            const specs = WORKER_SETTING_SPECS.filter((s) => s.group === group);
            return (
              <DetailSection
                key={group}
                title={t(`mon.workers.settingsDrawer.groups.${group}`)}
              >
                <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-panel-2/50">
                  {specs.map((spec) => {
                    const remote = settingsMap.get(spec.key);
                    const currentValue = getCurrentValue(spec);
                    const isDirty = spec.key in drafts;
                    const err = mergedErrors[spec.key];
                    const displayName =
                      remote?.name ?? t(`mon.workers.settingsDrawer.keys.${spec.key}.label`);
                    const description =
                      remote?.description ??
                      t(`mon.workers.settingsDrawer.keys.${spec.key}.desc`);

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
                                {t('mon.workers.settingsDrawer.unsavedBadge')}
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
                          ) : spec.valueType === 'SELECT' ? (
                            <Select
                              value={String(currentValue ?? 'exponential')}
                              disabled={!isEditable || bulkSaveMut.isPending}
                              onValueChange={(v) => applyDraftValue(spec, v)}
                            >
                              <SelectTrigger size="sm" className="w-44 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {(spec.options ?? []).map((opt) => (
                                  <SelectItem key={opt} value={opt}>
                                    {t(`mon.workers.settingsDrawer.backoffOptions.${opt}`)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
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
            );
          })}
        </div>
      ),
    },
    {
      id: 'env',
      label: t('mon.workers.settingsDrawer.tabs.env'),
      content: (
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-border border-l-[3px] border-l-info bg-panel-2 p-3 text-xs leading-relaxed text-fg-2">
            <Lock className="mt-0.5 size-4 shrink-0 text-info-fg" />
            <span>{t('mon.workers.settingsDrawer.envNotice')}</span>
          </div>

          {envConfigQuery.isPending && !envConfigQuery.data ? (
            <PanelState status="loading" skeleton="rows" />
          ) : envConfigQuery.isError && !envConfigQuery.data ? (
            <PanelState
              status="error"
              error={envConfigQuery.error}
              onRetry={() => void envConfigQuery.refetch()}
            />
          ) : (
            groupedEnvItems.map(([group, items]) => (
              <DetailSection
                key={group}
                title={
                  group === 'provider' ||
                  group === 'worker' ||
                  group === 'jobs' ||
                  group === 'thresholds' ||
                  group === 'actions'
                    ? t(`mon.workers.settingsDrawer.envGroups.${group}`)
                    : group
                }
              >
                <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
                  <Table className="w-full text-left text-xs">
                    <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                      <TableRow>
                        <TableHead className="px-3.5 py-2 font-semibold">
                          {t('mon.workers.settingsDrawer.envColKey')}
                        </TableHead>
                        <TableHead className="px-3.5 py-2 text-right font-semibold">
                          {t('mon.workers.settingsDrawer.envColValue')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-border/60">
                      {items.map((item) => (
                        <TableRow key={`${group}-${item.key}`} className="hover:bg-panel/60">
                          <TableCell className="px-3.5 py-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-medium text-fg">
                                {item.key}
                              </span>
                              <CopyButton value={item.key} />
                            </div>
                          </TableCell>
                          <TableCell className="max-w-60 truncate px-3.5 py-2 text-right font-mono text-xs text-fg-2">
                            {typeof item.value === 'boolean' ? (
                              <Badge tone={item.value ? 'ok' : 'unknown'} size="xs">
                                {t(
                                  item.value
                                    ? 'mon.workers.common.enabled'
                                    : 'mon.workers.common.disabled',
                                )}
                              </Badge>
                            ) : item.value === null ||
                              item.value === undefined ||
                              item.value === '' ? (
                              NO_VALUE
                            ) : (
                              String(item.value)
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </DetailSection>
            ))
          )}
        </div>
      ),
    },
  ];

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.workers.settingsDrawer.title')}
      subtitle={t('mon.workers.settingsDrawer.subtitle')}
      status={
        activeTab === 'env'
          ? { tone: 'unknown', label: t('mon.workers.common.readOnlyEnv') }
          : isEditable
            ? { tone: 'ok', label: t('mon.workers.common.editable') }
            : { tone: 'unknown', label: t('mon.workers.common.readOnly') }
      }
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => onTabChange(id as WorkerSettingsTabId)}
      actions={
        activeTab === 'runtime' &&
        isEditable && (
          <div className="flex flex-wrap items-center gap-2">
            {dirtyCount > 0 && (
              <Badge tone="info" size="xs" className="tabular-nums">
                {t('mon.workers.settingsDrawer.unsavedCount', { count: dirtyCount })}
              </Badge>
            )}
            <Button
              size="xs"
              variant="secondary"
              disabled={dirtyCount === 0 || bulkSaveMut.isPending}
              onClick={handleDiscard}
            >
              <RotateCcw className="size-3" />
              <span>{t('mon.workers.settingsDrawer.discardChanges')}</span>
            </Button>
            <Button
              size="xs"
              variant="default"
              disabled={dirtyCount === 0 || hasValidationErrors || bulkSaveMut.isPending}
              onClick={handleSave}
            >
              <Save className="size-3" />
              <span>
                {t('mon.workers.settingsDrawer.saveChanges', { count: dirtyCount })}
              </span>
            </Button>
          </div>
        )
      }
    />
  );
};
