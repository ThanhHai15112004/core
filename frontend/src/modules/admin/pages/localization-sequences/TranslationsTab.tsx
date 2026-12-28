import React, { useDeferredValue, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, RefreshCw } from 'lucide-react';
import { useLiveQuery } from '@core/data';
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
  type I18nTranslationSummary,
} from '../../services/admin-localization-sequences.api';
import { UpsertTranslationDialog } from './LocalizationDialogs';
import { ALL_FILTER } from './loc-seq-helpers';

const PAGE_SIZE = 50;

export const TranslationsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage =
    isSuperAdmin || hasPermission('localization.manage') || hasPermission('settings.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [localeFilter, setLocaleFilter] = useState<string>(ALL_FILTER);
  const [namespaceFilter, setNamespaceFilter] = useState<string>(ALL_FILTER);
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<I18nTranslationSummary | null>(null);

  const { data: localesData } = useLiveQuery(['admin', 'loc', 'locales'], () =>
    adminLocalizationSequencesApi.listLocales(),
  );

  const {
    data: translationsData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'loc', 'translations'], () =>
    adminLocalizationSequencesApi.listTranslations(),
  );

  const locales = useMemo(() => localesData ?? [], [localesData]);
  const translations = useMemo(() => translationsData ?? [], [translationsData]);

  const namespaces = useMemo(() => {
    const set = new Set<string>();
    for (const item of translations) {
      if (item.namespace) set.add(item.namespace);
    }
    return Array.from(set).sort();
  }, [translations]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return translations.filter((item) => {
      if (localeFilter !== ALL_FILTER && item.locale !== localeFilter) return false;
      if (namespaceFilter !== ALL_FILTER && item.namespace !== namespaceFilter) return false;
      if (!q) return true;
      return (
        item.key.toLowerCase().includes(q) ||
        item.value.toLowerCase().includes(q) ||
        item.namespace.toLowerCase().includes(q)
      );
    });
  }, [translations, deferredSearch, localeFilter, namespaceFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t('admin.localizationSequences.filters.searchTranslations')}
            className="h-8 w-56 text-xs"
          />

          <Select
            value={localeFilter}
            onValueChange={(val) => {
              setLocaleFilter(val);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.localizationSequences.filters.allLocales')}
              </SelectItem>
              {locales.map((loc) => (
                <SelectItem key={loc.code} value={loc.code}>
                  {`${loc.nativeName} (${loc.code})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={namespaceFilter}
            onValueChange={(val) => {
              setNamespaceFilter(val);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.localizationSequences.filters.allNamespaces')}
              </SelectItem>
              {namespaces.map((ns) => (
                <SelectItem key={ns} value={ns}>
                  {ns}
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
              variant="default"
              size="sm"
              onClick={() => {
                setEditingItem(null);
                setDialogOpen(true);
              }}
            >
              <Plus />
              <span>{t('admin.localizationSequences.actions.upsertTranslation')}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="overflow-x-auto">
          <Table className="w-full table-fixed border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="w-20 px-4 py-2.5">
                  {t('admin.localizationSequences.translations.colLocale')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5">
                  {t('admin.localizationSequences.translations.colNamespace')}
                </TableHead>
                <TableHead className="w-60 px-3 py-2.5">
                  {t('admin.localizationSequences.translations.colKey')}
                </TableHead>
                <TableHead className="px-3 py-2.5">
                  {t('admin.localizationSequences.translations.colValue')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5">
                  {t('admin.localizationSequences.translations.colUpdated')}
                </TableHead>
                <TableHead className="w-16 px-3 py-2.5 text-right">
                  {t('admin.localizationSequences.translations.colActions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {pageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-xs text-muted">
                    {t('admin.localizationSequences.translations.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                pageItems.map((item) => (
                  <TableRow key={`${item.id}-${item.locale}-${item.key}`} className="hover:bg-panel-2">
                    <TableCell className="px-4 py-2.5">
                      <Badge size="xs" tone="info">
                        {item.locale}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge size="xs" className="max-w-full truncate">
                        {item.namespace}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <div className="flex items-center gap-1 font-mono text-2xs font-medium text-fg">
                        <span className="truncate">{item.key}</span>
                        <CopyButton value={item.key} />
                      </div>
                    </TableCell>
                    <TableCell className="truncate px-3 py-2.5 text-fg-2">{item.value}</TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap text-muted">
                      <RelativeTime value={item.updatedAt} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right">
                      {canManage && (
                        <Hint content={t('admin.localizationSequences.actions.edit')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t('admin.localizationSequences.actions.edit')}
                            onClick={() => {
                              setEditingItem(item);
                              setDialogOpen(true);
                            }}
                          >
                            <Pencil />
                          </Button>
                        </Hint>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted">
            <span>
              {t('admin.localizationSequences.translations.pageInfo', {
                from: formatNumber(startIdx + 1, locale),
                to: formatNumber(Math.min(startIdx + PAGE_SIZE, filtered.length), locale),
                total: formatNumber(filtered.length, locale),
              })}
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                disabled={safePage <= 1}
                aria-label={t('admin.localizationSequences.actions.prevPage')}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                disabled={safePage >= totalPages}
                aria-label={t('admin.localizationSequences.actions.nextPage')}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        )}
      </div>

      <UpsertTranslationDialog
        item={editingItem}
        locales={locales}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={() => void refetch()}
      />
    </div>
  );
};
