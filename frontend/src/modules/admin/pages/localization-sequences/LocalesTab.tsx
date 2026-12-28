import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Globe,
  Languages,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { RelativeTime } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Hint,
  Input,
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
  adminLocalizationSequencesApi,
  type I18nLocaleSummary,
} from '../../services/admin-localization-sequences.api';
import { LocaleFormDialog } from './LocalizationDialogs';

export const LocalesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage =
    isSuperAdmin || hasPermission('localization.manage') || hasPermission('settings.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLocale, setEditingLocale] = useState<I18nLocaleSummary | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const {
    data: localesData,
    isFetching,
    refetch: refetchLocales,
  } = useLiveQuery(['admin', 'loc', 'locales'], () => adminLocalizationSequencesApi.listLocales());

  const { data: timezonesData, refetch: refetchTimezones } = useLiveQuery(
    ['admin', 'loc', 'timezones'],
    () => adminLocalizationSequencesApi.listTimezones(),
  );

  const { data: translationsData, refetch: refetchTranslations } = useLiveQuery(
    ['admin', 'loc', 'translations'],
    () => adminLocalizationSequencesApi.listTranslations(),
  );

  const locales = useMemo(() => localesData ?? [], [localesData]);
  const timezones = useMemo(() => timezonesData ?? [], [timezonesData]);
  const translations = useMemo(() => translationsData ?? [], [translationsData]);

  const activeCount = useMemo(
    () => locales.filter((item) => item.status === 1).length,
    [locales],
  );

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return locales;
    return locales.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.bcp47Tag.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.nativeName.toLowerCase().includes(q),
    );
  }, [locales, deferredSearch]);

  const { mutate: syncCatalog, isPending: isSyncing } = useAppMutation({
    mutationFn: () => adminLocalizationSequencesApi.syncI18nCatalog(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.localizationSequences.toast.syncedI18n', {
          locales: formatNumber(res.totalLocales, locale),
          timezones: formatNumber(res.totalTimezones, locale),
          translations: formatNumber(res.totalTranslations, locale),
        }),
      );
      void refetchLocales();
      void refetchTimezones();
      void refetchTranslations();
    },
  });

  const { mutate: updateLocaleQuick } = useAppMutation({
    mutationFn: async ({
      code,
      payload,
    }: {
      code: string;
      payload: { isDefault?: boolean; status?: number };
    }) => {
      setBusyCode(code);
      try {
        return await adminLocalizationSequencesApi.updateLocale(code, payload);
      } finally {
        setBusyCode(null);
      }
    },
    success: false,
    onSuccess: (updated) => {
      toast.success(t('admin.localizationSequences.toast.localeUpdated', { code: updated.code }));
      void refetchLocales();
    },
  });

  const kpiCards = [
    {
      label: t('admin.localizationSequences.kpi.totalLocales'),
      value: locales.length,
      icon: Globe,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.localizationSequences.kpi.activeLocales'),
      value: activeCount,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.localizationSequences.kpi.totalTimezones'),
      value: timezones.length,
      icon: Clock,
      toneClass: 'text-info',
    },
    {
      label: t('admin.localizationSequences.kpi.totalTranslations'),
      value: translations.length,
      icon: Languages,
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
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('admin.localizationSequences.filters.searchLocales')}
          className="h-8 w-64 text-xs"
        />

        <div className="flex flex-wrap items-center gap-2">
          <Hint content={t('admin.localizationSequences.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => void refetchLocales()}
              aria-label={t('admin.localizationSequences.actions.refresh')}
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
                onClick={() => syncCatalog(undefined)}
              >
                <Sparkles />
                <span>{t('admin.localizationSequences.actions.syncI18n')}</span>
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => {
                  setEditingLocale(null);
                  setDialogOpen(true);
                }}
              >
                <Plus />
                <span>{t('admin.localizationSequences.actions.createLocale')}</span>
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
                <TableHead className="px-4 py-2.5">{t('admin.localizationSequences.locales.colLocale')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.localizationSequences.locales.colFormats')}</TableHead>
                <TableHead className="px-3 py-2.5">
                  {t('admin.localizationSequences.locales.colDirection')}
                </TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.localizationSequences.locales.colStatus')}</TableHead>
                <TableHead className="px-3 py-2.5">
                  {t('admin.localizationSequences.locales.colUpdated')}
                </TableHead>
                <TableHead className="px-3 py-2.5 text-right">
                  {t('admin.localizationSequences.locales.colActions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-xs text-muted">
                    {t('admin.localizationSequences.locales.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((item) => {
                  const isBusy = busyCode === item.code;
                  return (
                    <TableRow key={item.code} className="hover:bg-panel-2">
                      <TableCell className="px-4 py-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-fg">{item.nativeName}</span>
                            <Badge size="xs">{item.code}</Badge>
                            {item.isDefault && (
                              <Badge size="xs" tone="ok">
                                <Star className="size-3" />
                                <span>{t('admin.localizationSequences.badges.default')}</span>
                              </Badge>
                            )}
                            {item.isSystem && (
                              <Badge size="xs" variant="outline">
                                {t('admin.localizationSequences.badges.system')}
                              </Badge>
                            )}
                          </div>
                          <div className="font-mono text-2xs text-muted">
                            {`${item.name} · ${item.bcp47Tag}`}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-3 font-mono text-2xs text-fg-2">
                        {`${item.dateFormat} · ${item.currencyCode} (${item.numberDecimalSeparator}/${item.numberGroupSeparator})`}
                      </TableCell>
                      <TableCell className="px-3 py-3">
                        <Badge size="xs">{item.direction.toUpperCase()}</Badge>
                      </TableCell>
                      <TableCell className="px-3 py-3">
                        <Switch
                          checked={item.status === 1}
                          disabled={!canManage || isBusy || item.isDefault}
                          aria-label={t('admin.localizationSequences.locales.toggleAria', {
                            code: item.code,
                          })}
                          onCheckedChange={(checked) =>
                            updateLocaleQuick({
                              code: item.code,
                              payload: { status: checked ? 1 : 2 },
                            })
                          }
                        />
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-muted">
                        <RelativeTime value={item.updatedAt} />
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right">
                        {canManage && (
                          <div className="inline-flex items-center gap-1">
                            {!item.isDefault && item.status === 1 && (
                              <Hint content={t('admin.localizationSequences.actions.setDefault')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  disabled={isBusy}
                                  aria-label={t('admin.localizationSequences.actions.setDefault')}
                                  onClick={() =>
                                    updateLocaleQuick({
                                      code: item.code,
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
                                  setEditingLocale(item);
                                  setDialogOpen(true);
                                }}
                              >
                                <Pencil />
                              </Button>
                            </Hint>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <LocaleFormDialog
        localeItem={editingLocale}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={() => void refetchLocales()}
      />
    </div>
  );
};
