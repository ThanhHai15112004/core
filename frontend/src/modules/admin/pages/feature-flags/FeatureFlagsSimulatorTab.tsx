import React, { useMemo, useState } from 'react';
import { FlaskConical, Play, RotateCcw } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatNumber } from '@core/lib/format';
import { RelativeTime } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminFeatureFlagsApi } from '../../services/admin-feature-flags.api';
import { ALL_FILTER, fromDateTimeLocal } from './feature-flag-helpers';

const NO_UNIT = '__none__';

export const FeatureFlagsSimulatorTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { user, hasPermission } = useAdminAuth();
  const canReadOrgs = hasPermission('organizations.read');

  const [selectedKey, setSelectedKey] = useState<string>(ALL_FILTER);
  const [selectedModule, setSelectedModule] = useState<string>(ALL_FILTER);
  const [userId, setUserId] = useState<string>(user?.id ? String(user.id) : '1');
  const [roles, setRoles] = useState<string>('super_admin');
  const [orgUnitId, setOrgUnitId] = useState<string>(NO_UNIT);
  const [atLocal, setAtLocal] = useState<string>('');

  const [appliedQuery, setAppliedQuery] = useState<{
    key?: string;
    module?: string;
    userId?: string;
    roles?: string;
    organizationUnitId?: string;
    at?: string;
  }>({
    userId: user?.id ? String(user.id) : '1',
    roles: 'super_admin',
  });

  const { data: flags } = useLiveQuery(
    ['admin', 'feature-flags', 'list'],
    () => adminFeatureFlagsApi.listFeatureFlags(),
  );

  const { data: orgUnits } = useLiveQuery(
    ['admin', 'feature-flags', 'org-units'],
    () => adminFeatureFlagsApi.listOrganizationUnits(),
    { enabled: canReadOrgs },
  );

  const { data: results, isFetching, refetch } = useLiveQuery(
    ['admin', 'feature-flags', 'evaluate', JSON.stringify(appliedQuery)],
    () => adminFeatureFlagsApi.evaluateFeatureFlags(appliedQuery),
  );

  const modules = useMemo(() => {
    const unique = new Set<string>();
    for (const flag of flags ?? []) {
      unique.add(flag.module);
    }
    return Array.from(unique).sort();
  }, [flags]);

  const evalList = useMemo(() => results ?? [], [results]);
  const enabledCount = useMemo(
    () => evalList.filter((item) => item.enabled).length,
    [evalList],
  );

  const handleEvaluate = (e: React.FormEvent) => {
    e.preventDefault();
    const nextQuery = {
      ...(selectedKey !== ALL_FILTER ? { key: selectedKey } : {}),
      ...(selectedModule !== ALL_FILTER ? { module: selectedModule } : {}),
      ...(userId.trim() ? { userId: userId.trim() } : {}),
      ...(roles.trim() ? { roles: roles.trim() } : {}),
      ...(orgUnitId !== NO_UNIT ? { organizationUnitId: orgUnitId } : {}),
      ...(atLocal.trim() ? { at: fromDateTimeLocal(atLocal) ?? undefined } : {}),
    };
    const isSame = JSON.stringify(nextQuery) === JSON.stringify(appliedQuery);
    setAppliedQuery(nextQuery);
    if (isSame) {
      void refetch();
    }
  };

  const handleReset = () => {
    const defaultUser = user?.id ? String(user.id) : '1';
    setSelectedKey(ALL_FILTER);
    setSelectedModule(ALL_FILTER);
    setUserId(defaultUser);
    setRoles('super_admin');
    setOrgUnitId(NO_UNIT);
    setAtLocal('');
    setAppliedQuery({ userId: defaultUser, roles: 'super_admin' });
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleEvaluate}
        className="space-y-4 rounded-2xl border border-border bg-panel p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <FlaskConical className="size-4 text-primary" />
            <div>
              <h2 className="text-sm font-semibold text-fg">
                {t('admin.featureFlags.simulator.title')}
              </h2>
              <p className="text-2xs text-muted">
                {t('admin.featureFlags.simulator.subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleReset}>
              <RotateCcw />
              <span>{t('admin.featureFlags.actions.reset')}</span>
            </Button>
            <Button type="submit" variant="default" size="sm" disabled={isFetching}>
              <Play />
              <span>{t('admin.featureFlags.actions.evaluate')}</span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="space-y-1 lg:col-span-2">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.featureFlags.simulator.flagLabel')}
            </label>
            <Select value={selectedKey} onValueChange={setSelectedKey}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>{t('admin.featureFlags.simulator.allFlags')}</SelectItem>
                {(flags ?? []).map((flag) => (
                  <SelectItem key={flag.key} value={flag.key}>
                    {flag.key}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.featureFlags.simulator.moduleLabel')}
            </label>
            <Select value={selectedModule} onValueChange={setSelectedModule}>
              <SelectTrigger className="h-9 w-full text-xs">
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
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.featureFlags.simulator.userIdLabel')}
            </label>
            <Input
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder={t('admin.featureFlags.simulator.userIdPlaceholder')}
              className="h-9 font-mono text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.featureFlags.simulator.rolesLabel')}
            </label>
            <Input
              value={roles}
              onChange={(e) => setRoles(e.target.value)}
              placeholder={t('admin.featureFlags.simulator.rolesPlaceholder')}
              className="h-9 font-mono text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.featureFlags.simulator.unitLabel')}
            </label>
            <Select value={orgUnitId} onValueChange={setOrgUnitId}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_UNIT}>{t('admin.featureFlags.simulator.anyUnit')}</SelectItem>
                {(orgUnits ?? []).map((unit) => (
                  <SelectItem key={unit.id} value={String(unit.id)}>
                    {unit.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1 lg:col-span-2">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.featureFlags.simulator.atLabel')}
            </label>
            <Input
              type="datetime-local"
              value={atLocal}
              onChange={(e) => setAtLocal(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        </div>
      </form>

      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-xs text-muted">
          <span>
            {t('admin.featureFlags.simulator.summaryTotal', {
              total: formatNumber(evalList.length, locale),
              enabled: formatNumber(enabledCount, locale),
              disabled: formatNumber(evalList.length - enabledCount, locale),
            })}
          </span>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.simulator.colKey')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.simulator.colModule')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.simulator.colResult')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.simulator.colReason')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.simulator.colRollout')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.simulator.colCache')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.featureFlags.simulator.colEvaluatedAt')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {evalList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-12 text-center text-xs text-muted">
                    {t('admin.featureFlags.simulator.emptyResult')}
                  </TableCell>
                </TableRow>
              ) : (
                evalList.map((item) => (
                  <TableRow key={item.key} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5 font-mono text-2xs font-medium text-fg">
                      {item.key}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge>{item.module}</Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone={item.enabled ? 'ok' : undefined}>
                        {item.enabled
                          ? t('admin.featureFlags.simulator.on')
                          : t('admin.featureFlags.simulator.off')}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg-2">{item.reason}</TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-muted">
                      {item.userBucket !== null
                        ? `${item.rolloutPercentage}% · ${t('admin.featureFlags.simulator.bucketLabel', { bucket: item.userBucket })}`
                        : `${item.rolloutPercentage}%`}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone={item.fromCache ? 'info' : undefined}>
                        {item.fromCache
                          ? t('admin.featureFlags.simulator.cacheHit')
                          : t('admin.featureFlags.simulator.liveEval')}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap text-muted">
                      <RelativeTime value={item.evaluatedAt} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
};
