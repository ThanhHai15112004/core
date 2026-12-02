import React, { useDeferredValue, useMemo, useState } from 'react';
import { HardDrive, Table2 } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  AvailableView,
  DataTable,
  KeyValueGrid,
  Panel,
  SearchInput,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import { TimeSeriesChart, type TimeSeries } from '@core/ui/charts';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';
import type { DbTableRowDto } from '../../types/database-ops.types';

interface DatabaseStorageTabProps {
  active: boolean;
  driver?: string;
  onSelectTable: (tableName: string) => void;
}

export const DatabaseStorageTab: React.FC<DatabaseStorageTabProps> = ({
  active,
  driver,
  onSelectTable,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  const storageQuery = useLiveQuery(
    DATABASE_OPS_KEYS.storage,
    databaseOpsApi.getStorage,
    { tier: 'slow', enabled: active },
  );

  const tablesQuery = useLiveQuery(
    DATABASE_OPS_KEYS.tables,
    databaseOpsApi.getTables,
    { tier: 'slow', enabled: active },
  );

  const storage = storageQuery.data;

  const historySeries: TimeSeries[] = useMemo(() => {
    if (!storage?.history.length) return [];
    return [
      {
        id: 'storage-bytes',
        label: t('mon.database.storage.totalUsed'),
        color: 'series-1',
        area: true,
        points: storage.history.map((p) => ({ t: p.t, v: p.value })),
      },
    ];
  }, [storage?.history, t]);

  const tableColumns = useMemo<ColumnDef<DbTableRowDto>[]>(
    () => [
      {
        id: 'name',
        header: t('mon.database.storage.colTable'),
        accessorKey: 'name',
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">{row.original.name}</span>
        ),
      },
      {
        id: 'rows',
        header: t('mon.database.storage.colRows'),
        accessorFn: (r) => r.rows ?? -1,
        meta: { align: 'right', mono: true, width: '110px' },
        cell: ({ row }) => f.compact(row.original.rows),
      },
      {
        id: 'dataBytes',
        header: t('mon.database.storage.colData'),
        accessorFn: (r) => r.dataBytes ?? -1,
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => f.bytes(row.original.dataBytes),
      },
      {
        id: 'indexBytes',
        header: t('mon.database.storage.colIndex'),
        accessorFn: (r) => r.indexBytes ?? -1,
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => f.bytes(row.original.indexBytes),
      },
      {
        id: 'totalBytes',
        header: t('mon.database.storage.colTotal'),
        accessorFn: (r) => r.totalBytes ?? -1,
        meta: { align: 'right', mono: true, width: '100px' },
        cell: ({ row }) => (
          <span className="font-semibold text-fg">{f.bytes(row.original.totalBytes)}</span>
        ),
      },
      {
        id: 'io',
        header: t('mon.database.storage.colIo'),
        accessorFn: (r) => (r.readsPerSec ?? 0) + (r.writesPerSec ?? 0),
        meta: { align: 'right', mono: true, width: '120px' },
        cell: ({ row }) => {
          const r = row.original.readsPerSec;
          const w = row.original.writesPerSec;
          if (r === null && w === null) return NO_VALUE;
          return `${f.number(r ?? 0, 1)} / ${f.number(w ?? 0, 1)}`;
        },
      },
      {
        id: 'growth',
        header: t('mon.database.storage.colGrowth'),
        accessorFn: (r) => r.growthPercent ?? -999,
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) =>
          row.original.growthPercent !== null
            ? f.delta(row.original.growthPercent)
            : NO_VALUE,
      },
    ],
    [t, f],
  );

  const filterTables = (list: DbTableRowDto[]) => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((tb) => tb.name.toLowerCase().includes(q));
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Storage Summary & Growth Chart */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          title={t('mon.database.storage.summaryTitle')}
          icon={<HardDrive className="size-4" />}
          hint={t('mon.database.storage.summaryHint')}
          className="xl:col-span-5"
        >
          <AvailableView
            source={storage?.storage}
            product={driver}
            onRetry={() => void storageQuery.refetch()}
          >
            {(s) => (
              <div className="flex flex-col gap-3">
                {storage?.percent !== null && storage?.percent !== undefined && (
                  <UsageBar
                    percent={storage.percent}
                    thresholds={{ warn: 80, crit: 90 }}
                  />
                )}
                <KeyValueGrid
                  columns={2}
                  items={[
                    {
                      label: t('mon.database.storage.totalUsed'),
                      value: f.bytes(s.totalBytes),
                      mono: true,
                    },
                    {
                      label: t('mon.database.storage.tablesCount'),
                      value: f.compact(s.tables),
                      mono: true,
                    },
                    {
                      label: t('mon.database.storage.dataSize'),
                      value: f.bytes(s.dataBytes),
                      mono: true,
                    },
                    {
                      label: t('mon.database.storage.indexSize'),
                      value: f.bytes(s.indexBytes),
                      mono: true,
                    },
                    {
                      label: t('mon.database.storage.growthToday'),
                      value: f.signedBytes(storage?.growthTodayBytes),
                      mono: true,
                    },
                    {
                      label: t('mon.database.storage.growth30d'),
                      value: f.signedBytes(storage?.growth30dBytes),
                      mono: true,
                    },
                  ]}
                />
              </div>
            )}
          </AvailableView>
        </Panel>

        <Panel
          title={t('mon.database.storage.chartTitle')}
          icon={<HardDrive className="size-4" />}
          className="xl:col-span-7"
        >
          <TimeSeriesChart
            series={historySeries}
            format={(v) => f.bytes(v)}
            height="sm"
            emptyMessage={t('mon.database.storage.chartEmpty')}
            ariaLabel={t('mon.database.storage.chartTitle')}
          />
        </Panel>
      </div>

      {/* 2. Tables DataTable */}
      <Panel
        title={t('mon.database.storage.tablesTitle')}
        icon={<Table2 className="size-4" />}
        hint={t('mon.database.storage.tablesHint')}
        actions={
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('mon.database.storage.searchPlaceholder')}
            className="w-60"
          />
        }
      >
        <AvailableView
          source={tablesQuery.data?.tables}
          product={driver}
          onRetry={() => void tablesQuery.refetch()}
        >
          {(tables) => (
            <DataTable
              data={filterTables(tables)}
              columns={tableColumns}
              getRowId={(r) => r.name}
              onRowClick={(r) => onSelectTable(r.name)}
              initialSorting={[{ id: 'totalBytes', desc: true }]}
              maxHeight={460}
              virtual={tables.length > 40}
              emptyMessage={t('mon.database.storage.tablesEmpty')}
            />
          )}
        </AvailableView>
      </Panel>
    </div>
  );
};
