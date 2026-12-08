import React, { useDeferredValue, useMemo, useState } from 'react';
import { Pencil, Plus, RefreshCw, Star } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { CopyButton } from '@core/ui/blocks';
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
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminLocalizationSequencesApi,
  type I18nTimezoneSummary,
} from '../../services/admin-localization-sequences.api';
import { TimezoneFormDialog } from './LocalizationDialogs';
import { ALL_FILTER } from './loc-seq-helpers';

export const TimezonesTab: React.FC = () => {
  const { t } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage =
    isSuperAdmin || hasPermission('localization.manage') || hasPermission('settings.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [regionFilter, setRegionFilter] = useState<string>(ALL_FILTER);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTz, setEditingTz] = useState<I18nTimezoneSummary | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const {
    data: timezonesData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'loc', 'timezones'], () =>
    adminLocalizationSequencesApi.listTimezones(),
  );

  const timezones = useMemo(() => timezonesData ?? [], [timezonesData]);

  const regions = useMemo(() => {
    const set = new Set<string>();
    for (const tz of timezones) {
      if (tz.region) set.add(tz.region);
    }
    return Array.from(set).sort();
  }, [timezones]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return timezones.filter((tz) => {
      if (regionFilter !== ALL_FILTER && tz.region !== regionFilter) return false;
      if (!q) return true;
      return (
        tz.code.toLowerCase().includes(q) ||
        tz.name.toLowerCase().includes(q) ||
        tz.utcOffset.toLowerCase().includes(q) ||
        tz.region.toLowerCase().includes(q)
      );
    });
  }, [timezones, deferredSearch, regionFilter]);

  const { mutate: updateTzQuick } = useAppMutation({
    mutationFn: async ({
      code,
      payload,
    }: {
      code: string;
      payload: { isDefault?: boolean; status?: number };
    }) => {
      setBusyCode(code);
      try {
        return await adminLocalizationSequencesApi.updateTimezone(code, payload);
      } finally {
        setBusyCode(null);
      }
    },
    success: false,
    onSuccess: (updated) => {
      toast.success(
        t('admin.localizationSequences.toast.timezoneUpdated', { code: updated.code }),
      );
      void refetch();
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.localizationSequences.filters.searchTimezones')}
            className="h-8 w-64 text-xs"
          />

          <Select value={regionFilter} onValueChange={setRegionFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.localizationSequences.filters.allRegions')}
              </SelectItem>
              {regions.map((region) => (
                <SelectItem key={region} value={region}>
                  {region}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Hint content={t('admin.localizationSequences.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => void refetch()}
              aria-label={t('admin.localizationSequences.actions.refresh')}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} />
            </Button>
          </Hint>

          {canManage && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingTz(null);
                setDialogOpen(true);
              }}
            >
              <Plus />
              <span>{t('admin.localizationSequences.actions.createTimezone')}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-bg text-muted">
                <th className="px-4 py-2.5">
                  {t('admin.localizationSequences.timezones.colTimezone')}
                </th>
                <th className="px-3 py-2.5">
                  {t('admin.localizationSequences.timezones.colOffset')}
                </th>
                <th className="px-3 py-2.5">
                  {t('admin.localizationSequences.timezones.colRegion')}
                </th>
                <th className="px-3 py-2.5">
                  {t('admin.localizationSequences.timezones.colStatus')}
                </th>
                <th className="px-3 py-2.5 text-right">
                  {t('admin.localizationSequences.timezones.colActions')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-xs text-muted">
                    {t('admin.localizationSequences.timezones.empty')}
                  </td>
                </tr>
              ) : (
                filtered.map((tz) => {
                  const isBusy = busyCode === tz.code;
                  return (
                    <tr key={tz.code} className="hover:bg-panel-2">
                      <td className="px-4 py-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-fg">{tz.name}</span>
                            {tz.isDefault && (
                              <Badge size="xs" tone="ok">
                                <Star className="size-3" />
                                <span>{t('admin.localizationSequences.badges.default')}</span>
                              </Badge>
                            )}
                            {tz.isSystem && (
                              <Badge size="xs" variant="outline">
                                {t('admin.localizationSequences.badges.system')}
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-1 font-mono text-2xs text-muted">
                            <span>{tz.code}</span>
                            <CopyButton value={tz.code} />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <Badge size="xs" tone="info">
                          {`UTC ${tz.utcOffset}`}
                        </Badge>
                      </td>
                      <td className="px-3 py-3">
                        <Badge size="xs">{tz.region}</Badge>
                      </td>
                      <td className="px-3 py-3">
                        <Switch
                          checked={tz.status === 1}
                          disabled={!canManage || isBusy || tz.isDefault}
                          aria-label={t('admin.localizationSequences.timezones.toggleAria', {
                            code: tz.code,
                          })}
                          onCheckedChange={(checked) =>
                            updateTzQuick({
                              code: tz.code,
                              payload: { status: checked ? 1 : 2 },
                            })
                          }
                        />
                      </td>
                      <td className="px-3 py-3 text-right">
                        {canManage && (
                          <div className="inline-flex items-center gap-1">
                            {!tz.isDefault && tz.status === 1 && (
                              <Hint content={t('admin.localizationSequences.actions.setDefault')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  disabled={isBusy}
                                  aria-label={t('admin.localizationSequences.actions.setDefault')}
                                  onClick={() =>
                                    updateTzQuick({
                                      code: tz.code,
                                      payload: { isDefault: true },
                                    })
                                  }
                                >
                                  <Star />
                                </Button>
                              </Hint>
                            )}
                            <Hint content={t('admin.localizationSequences.actions.edit')}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={t('admin.localizationSequences.actions.edit')}
                                onClick={() => {
                                  setEditingTz(tz);
                                  setDialogOpen(true);
                                }}
                              >
                                <Pencil />
                              </Button>
                            </Hint>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <TimezoneFormDialog
        timezoneItem={editingTz}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={() => void refetch()}
      />
    </div>
  );
};
