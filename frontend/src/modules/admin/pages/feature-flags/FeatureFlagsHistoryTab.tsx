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
import { adminFeatureFlagsApi } from '../../services/admin-feature-flags.api';
import { ALL_FILTER, formatFlagStateDiff } from './feature-flag-helpers';

const ACTION_BADGE_MAP: Record<string, { labelKey: string; tone?: 'ok' | 'info' | 'warn' }> = {
  CREATE: { labelKey: 'admin.featureFlags.history.actionCreate', tone: 'ok' },
  UPDATE: { labelKey: 'admin.featureFlags.history.actionUpdate', tone: 'info' },
  TOGGLE: { labelKey: 'admin.featureFlags.history.actionToggle' },
  ARCHIVE: { labelKey: 'admin.featureFlags.history.actionArchive', tone: 'warn' },
};

export const FeatureFlagsHistoryTab: React.FC = () => {
  const { t } = useLocale();
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<string>(ALL_FILTER);
  const deferredSearch = useDeferredValue(search);

  const { data: records, isFetching, refetch } = useLiveQuery(
    ['admin', 'feature-flags', 'history-all'],
    () => adminFeatureFlagsApi.listHistory({ limit: 100 }),
  );

  const rows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return (records ?? []).filter((rec) => {
      if (actionFilter !== ALL_FILTER && rec.action !== actionFilter) return false;
      if (!q) return true;
      return (
        rec.flagKey.toLowerCase().includes(q) ||
        (rec.actorIdentifier ?? '').toLowerCase().includes(q) ||
        (rec.reason ?? '').toLowerCase().includes(q)
      );
    });
  }, [records, deferredSearch, actionFilter]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <History className="size-4 text-primary" />
          <span>{t('admin.featureFlags.history.title')}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.featureFlags.history.searchPlaceholder')}
            className="h-8 w-56 text-xs"
          />
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="h-8 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.featureFlags.filters.allActions')}</SelectItem>
              <SelectItem value="CREATE">{t('admin.featureFlags.history.actionCreate')}</SelectItem>
              <SelectItem value="UPDATE">{t('admin.featureFlags.history.actionUpdate')}</SelectItem>
              <SelectItem value="TOGGLE">{t('admin.featureFlags.history.actionToggle')}</SelectItem>
              <SelectItem value="ARCHIVE">{t('admin.featureFlags.history.actionArchive')}</SelectItem>
            </SelectContent>
          </Select>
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
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table className="w-full border-collapse text-left text-xs">
          <TableHeader>
            <TableRow className="border-b border-border bg-bg text-muted">
              <TableHead className="px-3 py-2.5">{t('admin.featureFlags.history.colKey')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.featureFlags.history.colAction')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.featureFlags.history.colDiff')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.featureFlags.history.colActor')}</TableHead>
              <TableHead className="px-3 py-2.5">{t('admin.featureFlags.history.colTime')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-xs text-muted">
                  {t('admin.featureFlags.history.empty')}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((rec) => {
                const badgeMeta = ACTION_BADGE_MAP[rec.action];
                return (
                  <TableRow key={rec.id} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5 font-mono text-2xs font-medium text-fg">
                      {rec.flagKey}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone={badgeMeta?.tone}>
                        {badgeMeta ? t(badgeMeta.labelKey) : rec.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-80 truncate px-3 py-2.5 font-mono text-2xs text-muted">
                      {`${formatFlagStateDiff(rec.oldState, rec.newState)}${rec.reason ? ` · ${rec.reason}` : ''}`}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-fg-2">{rec.actorIdentifier || '—'}</TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap text-muted">
                      <RelativeTime value={rec.createdAt} />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};
