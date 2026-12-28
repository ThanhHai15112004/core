import React, { useDeferredValue, useMemo, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { RelativeTime } from '@core/ui/blocks';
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
import { adminNavigationFieldsApi } from '../../services/admin-navigation-fields.api';
import { ALL_FILTER } from './nav-fields-helpers';

export const CustomFieldsHistoryTab: React.FC = () => {
  const { t } = useLocale();
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<string>(ALL_FILTER);
  const deferredSearch = useDeferredValue(search);

  const { data: recordsData, isFetching, refetch } = useLiveQuery(
    ['admin', 'custom-fields', 'history-all'],
    () => adminNavigationFieldsApi.listAllHistories({ limit: 100 }),
  );

  const records = useMemo(() => recordsData ?? [], [recordsData]);

  const actions = useMemo(() => {
    const set = new Set<string>();
    for (const rec of records) {
      set.add(rec.actionType);
    }
    return Array.from(set).sort();
  }, [records]);

  const rows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return records.filter((rec) => {
      if (actionFilter !== ALL_FILTER && rec.actionType !== actionFilter) return false;
      if (!q) return true;
      return (
        rec.entityCode.toLowerCase().includes(q) ||
        rec.fieldKey.toLowerCase().includes(q) ||
        (rec.reason ?? '').toLowerCase().includes(q)
      );
    });
  }, [records, deferredSearch, actionFilter]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <History className="size-4 text-primary" />
          <span>{t('admin.navigationFields.history.title')}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.navigationFields.filters.searchHistory')}
            className="h-8 w-56 text-xs"
          />
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.navigationFields.filters.allActions')}
              </SelectItem>
              {actions.map((act) => (
                <SelectItem key={act} value={act}>
                  {act}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Hint content={t('admin.navigationFields.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => void refetch()}
              aria-label={t('admin.navigationFields.actions.refresh')}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} />
            </Button>
          </Hint>
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table className="w-full table-fixed border-collapse text-left text-xs">
          <TableHeader>
            <TableRow className="border-b border-border bg-bg text-muted">
              <TableHead className="w-60 px-4 py-2.5">
                {t('admin.navigationFields.history.colField')}
              </TableHead>
              <TableHead className="w-36 px-3 py-2.5">
                {t('admin.navigationFields.history.colAction')}
              </TableHead>
              <TableHead className="px-3 py-2.5">
                {t('admin.navigationFields.history.colChanged')}
              </TableHead>
              <TableHead className="w-32 px-3 py-2.5">
                {t('admin.navigationFields.history.colActor')}
              </TableHead>
              <TableHead className="w-28 px-3 py-2.5">
                {t('admin.navigationFields.history.colTime')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-xs text-muted">
                  {t('admin.navigationFields.history.empty')}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((rec) => (
                <TableRow key={rec.id} className="hover:bg-panel-2">
                  <TableCell className="truncate px-4 py-2.5 font-mono text-2xs font-medium text-fg">
                    {`${rec.entityCode}.${rec.fieldKey}`}
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <Badge size="xs">{rec.actionType}</Badge>
                  </TableCell>
                  <TableCell className="truncate px-3 py-2.5 font-mono text-2xs text-muted">
                    {`${rec.changedFields.join(', ') || '—'}${rec.reason ? ` · ${rec.reason}` : ''}`}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 text-fg-2">
                    {rec.actorUserId ? `#${rec.actorUserId}` : '—'}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 whitespace-nowrap text-muted">
                    <RelativeTime value={rec.createdAt} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};
