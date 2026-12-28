import React, { useDeferredValue, useMemo, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { RelativeTime } from '@core/ui/blocks';
import {
  Button,
  Hint,
  Input,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { adminSettingsApi } from '../../services/admin-settings.api';
import { formatSettingValuePreview } from './setting-helpers';

export const SettingsHistoryTab: React.FC = () => {
  const { t } = useLocale();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  const { data: records, isFetching, refetch } = useLiveQuery(
    ['admin', 'settings', 'history-all'],
    () => adminSettingsApi.listSettingHistory({ limit: 100 }),
  );

  const rows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return (records ?? []).filter((r) => {
      if (!q) return true;
      return (
        r.settingKey.toLowerCase().includes(q) ||
        (r.actorIdentifier ?? '').toLowerCase().includes(q) ||
        (r.reason ?? '').toLowerCase().includes(q)
      );
    });
  }, [records, deferredSearch]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <History className="size-4 text-primary" />
          <span>{t('admin.settings.history.title')}</span>
        </div>

        <div className="flex items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.settings.filters.searchPlaceholder')}
            className="h-8 w-56 text-xs"
          />
          <Hint content={t('admin.settings.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => void refetch()}
              aria-label={t('admin.settings.actions.refresh')}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} />
            </Button>
          </Hint>
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table className="w-full border-collapse text-left text-xs">
          <TableHeader>
            <TableRow className="border-b border-border bg-bg text-muted">
              <TableHead className="px-3 py-2.5">{t('admin.settings.history.colKey')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.settings.history.colScope')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.settings.history.colChange')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.settings.history.colActor')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.settings.history.colTime')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-xs text-muted">
                  {t('admin.settings.history.empty')}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((rec) => (
                <TableRow key={rec.id} className="hover:bg-panel-2">
                  <TableCell className="px-3 py-2.5 font-mono text-2xs font-medium text-fg">
                    {rec.settingKey}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg-2">
                    {`${rec.environment}${rec.organizationUnitId ? ` · #${rec.organizationUnitId}` : ''}`}
                  </TableCell>
                  <TableCell className="max-w-72 truncate px-3 py-2.5 font-mono text-2xs text-muted">
                    {`${formatSettingValuePreview(rec.oldValue)} → ${formatSettingValuePreview(rec.newValue)}`}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 text-fg-2">{rec.actorIdentifier || '—'}</TableCell>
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
