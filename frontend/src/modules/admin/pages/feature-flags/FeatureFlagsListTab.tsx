import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  Archive,
  Clock,
  Flag,
  History,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  ToggleRight,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { CopyButton, RelativeTime } from '@core/ui/blocks';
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
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminFeatureFlagsApi,
  type FeatureFlagSummary,
} from '../../services/admin-feature-flags.api';
import {
  CreateFeatureFlagDialog,
  EditFeatureFlagSheet,
  FeatureFlagHistoryDrawer,
} from './FeatureFlagDialogs';
import { ALL_FILTER, hasTargetingRules, resolveScheduleState } from './feature-flag-helpers';

export const FeatureFlagsListTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage =
    isSuperAdmin || hasPermission('feature-flags.manage') || hasPermission('settings.manage');
  const canReadOrgs = hasPermission('organizations.read');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [moduleFilter, setModuleFilter] = useState<string>(ALL_FILTER);
  const [stateFilter, setStateFilter] = useState<string>(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState<string>(ALL_FILTER);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingFlag, setEditingFlag] = useState<FeatureFlagSummary | null>(null);
  const [historyFlag, setHistoryFlag] = useState<FeatureFlagSummary | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  const {
    data: flagsData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'feature-flags', 'list'], () =>
    adminFeatureFlagsApi.listFeatureFlags(),
  );

  const { data: orgUnits } = useLiveQuery(
    ['admin', 'feature-flags', 'org-units'],
    () => adminFeatureFlagsApi.listOrganizationUnits(),
    { enabled: canReadOrgs },
  );

  const flags = useMemo(() => flagsData ?? [], [flagsData]);

  const modules = useMemo(() => {
    const unique = new Set<string>();
    for (const flag of flags) {
      unique.add(flag.module);
    }
    return Array.from(unique).sort();
  }, [flags]);

  const kpi = useMemo(() => {
    let enabled = 0;
    let targeted = 0;
    let archived = 0;
    for (const flag of flags) {
      if (flag.isEnabled) enabled += 1;
      if (hasTargetingRules(flag)) targeted += 1;
      if (flag.status === 2) archived += 1;
    }
    return {
      total: flags.length,
      enabled,
      targeted,
      archived,
    };
  }, [flags]);

  const filteredFlags = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return flags.filter((flag) => {
      if (moduleFilter !== ALL_FILTER && flag.module !== moduleFilter) return false;
      if (stateFilter === 'enabled' && !flag.isEnabled) return false;
      if (stateFilter === 'disabled' && flag.isEnabled) return false;
      if (statusFilter === 'active' && flag.status !== 1) return false;
      if (statusFilter === 'archived' && flag.status !== 2) return false;
      if (!q) return true;
      return (
        flag.key.toLowerCase().includes(q) ||
        flag.name.toLowerCase().includes(q) ||
        flag.description.toLowerCase().includes(q) ||
        flag.module.toLowerCase().includes(q)
      );
    });
  }, [flags, deferredSearch, moduleFilter, stateFilter, statusFilter]);

  const { mutate: syncFlags, isPending: isSyncing } = useAppMutation({
    mutationFn: () => adminFeatureFlagsApi.syncFeatureFlags(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.featureFlags.toast.synced', {
          count: formatNumber(res.totalFlags, locale),
        }),
      );
      void refetch();
    },
  });

  const { mutate: toggleFlag } = useAppMutation({
    mutationFn: async ({ key, isEnabled }: { key: string; isEnabled: boolean }) => {
      setTogglingKey(key);
      try {
        return await adminFeatureFlagsApi.toggleFeatureFlag(key, { isEnabled });
      } finally {
        setTogglingKey(null);
      }
    },
    success: false,
    onSuccess: (updated) => {
      toast.success(
        t(
          updated.isEnabled
            ? 'admin.featureFlags.toast.toggledOn'
            : 'admin.featureFlags.toast.toggledOff',
          { key: updated.key },
        ),
      );
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.featureFlags.kpi.totalFlags'),
      value: kpi.total,
      icon: Flag,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.featureFlags.kpi.enabledFlags'),
      value: kpi.enabled,
      icon: ToggleRight,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.featureFlags.kpi.targetedFlags'),
      value: kpi.targeted,
      icon: SlidersHorizontal,
      toneClass: 'text-info',
    },
    {
      label: t('admin.featureFlags.kpi.archivedFlags'),
      value: kpi.archived,
      icon: Archive,
      toneClass: 'text-warn',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex items-start justify-between rounded-2xl border border-border bg-panel p-4"
            >
              <div className="space-y-1">
                <span className="text-xs text-muted">{card.label}</span>
                <div className="text-xl font-bold tracking-tight text-fg tabular-nums">
                  {formatNumber(card.value, locale)}
                </div>
              </div>
              <Icon className={cn('size-4', card.toneClass)} />
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.featureFlags.filters.searchPlaceholder')}
            className="h-8 w-56 text-xs"
          />

          <Select value={moduleFilter} onValueChange={setModuleFilter}>
            <SelectTrigger className="h-8 w-40 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.featureFlags.filters.allModules')}</SelectItem>
              {modules.map((mod) => (
                <SelectItem key={mod} value={mod}>
                  {mod}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={stateFilter} onValueChange={setStateFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.featureFlags.filters.allStates')}</SelectItem>
              <SelectItem value="enabled">{t('admin.featureFlags.filters.stateEnabled')}</SelectItem>
              <SelectItem value="disabled">{t('admin.featureFlags.filters.stateDisabled')}</SelectItem>
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.featureFlags.filters.allStatuses')}</SelectItem>
              <SelectItem value="active">{t('admin.featureFlags.filters.statusActive')}</SelectItem>
              <SelectItem value="archived">
                {t('admin.featureFlags.filters.statusArchived')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Hint content={t('admin.featureFlags.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => void refetch()}
              aria-label={t('admin.featureFlags.actions.refresh')}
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
                disabled={isSyncing}
                onClick={() => syncFlags(undefined)}
              >
                <Sparkles />
                <span>{t('admin.featureFlags.actions.sync')}</span>
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => setCreateOpen(true)}
              >
                <Plus />
                <span>{t('admin.featureFlags.actions.create')}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-4 py-2.5">{t('admin.featureFlags.table.colFlag')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.table.colState')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.table.colRollout')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.table.colWindow')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.table.colUpdated')}</TableHead>
                <TableHead className="px-3 py-2.5 text-right">
                  {t('admin.featureFlags.table.colActions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filteredFlags.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-xs text-muted">
                    {t('admin.featureFlags.table.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                filteredFlags.map((flag) => {
                  const scheduleState = resolveScheduleState(flag);
                  const isTargeted =
                    flag.targetUserIds.length > 0 ||
                    flag.targetRoles.length > 0 ||
                    flag.targetOrganizationUnitIds.length > 0;
                  const toggleDisabled =
                    !canManage || !flag.isModuleInstalled || togglingKey === flag.key;

                  return (
                    <TableRow key={flag.key} className="hover:bg-panel-2">
                      <TableCell className="px-4 py-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-fg">{flag.name}</span>
                            <Badge size="xs">{flag.module}</Badge>
                            {flag.isSystem && (
                              <Badge size="xs" variant="outline">
                                {t('admin.featureFlags.targeting.systemFlag')}
                              </Badge>
                            )}
                            {!flag.isModuleInstalled && (
                              <Badge size="xs" tone="warn">
                                {t('admin.featureFlags.targeting.moduleNotInstalled')}
                              </Badge>
                            )}
                            {flag.status === 2 && (
                              <Badge size="xs" tone="warn">
                                {t('admin.featureFlags.targeting.archivedBadge')}
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-1 font-mono text-2xs text-muted">
                            <span>{flag.key}</span>
                            <CopyButton value={flag.key} />
                          </div>

                          <p className="max-w-md truncate text-2xs text-muted">
                            {flag.description}
                          </p>
                        </div>
                      </TableCell>

                      <TableCell className="px-3 py-3">
                        <Switch
                          checked={flag.isEnabled}
                          disabled={toggleDisabled}
                          aria-label={t('admin.featureFlags.table.toggleAria', { key: flag.key })}
                          onCheckedChange={(checked) =>
                            toggleFlag({ key: flag.key, isEnabled: checked })
                          }
                        />
                      </TableCell>

                      <TableCell className="px-3 py-3">
                        <div className="min-w-44 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-panel-3">
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${flag.rolloutPercentage}%` }}
                              />
                            </div>
                            <span className="font-mono text-2xs font-medium text-fg-2 tabular-nums">
                              {`${flag.rolloutPercentage}%`}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            {!isTargeted ? (
                              <span className="text-2xs text-muted">
                                {t('admin.featureFlags.targeting.allUsers')}
                              </span>
                            ) : (
                              <>
                                {flag.targetRoles.length > 0 && (
                                  <Badge size="xs" tone="info">
                                    {t('admin.featureFlags.targeting.rolesCount', {
                                      count: formatNumber(flag.targetRoles.length, locale),
                                    })}
                                  </Badge>
                                )}
                                {flag.targetUserIds.length > 0 && (
                                  <Badge size="xs">
                                    {t('admin.featureFlags.targeting.usersCount', {
                                      count: formatNumber(flag.targetUserIds.length, locale),
                                    })}
                                  </Badge>
                                )}
                                {flag.targetOrganizationUnitIds.length > 0 && (
                                  <Badge size="xs">
                                    {t('admin.featureFlags.targeting.unitsCount', {
                                      count: formatNumber(
                                        flag.targetOrganizationUnitIds.length,
                                        locale,
                                      ),
                                    })}
                                  </Badge>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="px-3 py-3">
                        <Badge
                          size="xs"
                          tone={
                            scheduleState === 'inWindow'
                              ? 'ok'
                              : scheduleState === 'expired'
                                ? 'crit'
                                : scheduleState === 'scheduled'
                                  ? 'info'
                                  : undefined
                          }
                        >
                          <Clock className="size-3" />
                          <span>{t(`admin.featureFlags.schedule.${scheduleState}`)}</span>
                        </Badge>
                      </TableCell>

                      <TableCell className="px-3 py-3 whitespace-nowrap text-muted">
                        <RelativeTime value={flag.updatedAt} />
                      </TableCell>

                      <TableCell className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canManage && (
                            <Hint content={t('admin.featureFlags.actions.edit')}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={t('admin.featureFlags.actions.edit')}
                                onClick={() => setEditingFlag(flag)}
                              >
                                <Pencil />
                              </Button>
                            </Hint>
                          )}
                          <Hint content={t('admin.featureFlags.actions.history')}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={t('admin.featureFlags.actions.history')}
                              onClick={() => setHistoryFlag(flag)}
                            >
                              <History />
                            </Button>
                          </Hint>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <CreateFeatureFlagDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => void refetch()}
      />

      <EditFeatureFlagSheet
        flag={editingFlag}
        orgUnits={orgUnits ?? []}
        open={editingFlag !== null}
        onOpenChange={(open) => {
          if (!open) setEditingFlag(null);
        }}
        onUpdated={() => void refetch()}
      />

      <FeatureFlagHistoryDrawer
        flag={historyFlag}
        open={historyFlag !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryFlag(null);
        }}
      />
    </div>
  );
};
