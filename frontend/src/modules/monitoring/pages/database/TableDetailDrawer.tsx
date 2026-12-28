import React from 'react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { DetailSection, DetailSheet, KeyValueGrid, PanelState } from '@core/ui/blocks';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';

interface TableDetailDrawerProps {
  tableName: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const TableDetailDrawer: React.FC<TableDetailDrawerProps> = ({
  tableName,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    DATABASE_OPS_KEYS.tableDetail(tableName ?? ''),
    () => databaseOpsApi.getTableDetail(tableName!),
    { enabled: open && Boolean(tableName), tier: 'slow' },
  );

  const detail = detailQuery.data;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.database.drawers.table.title', { name: tableName ?? '' })}
    >
      {detailQuery.isPending && !detail ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.error && !detail ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detail ? (
        <div className="flex flex-col gap-5">
          <DetailSection title={t('mon.database.drawers.table.statsTitle')}>
            <KeyValueGrid
              columns={3}
              items={[
                { label: t('mon.database.storage.colRows'), value: f.compact(detail.rows), mono: true },
                { label: t('mon.database.storage.colData'), value: f.bytes(detail.dataBytes), mono: true },
                { label: t('mon.database.storage.colIndex'), value: f.bytes(detail.indexBytes), mono: true },
                { label: t('mon.database.storage.colTotal'), value: f.bytes(detail.totalBytes), mono: true },
                {
                  label: t('mon.database.storage.colIo'),
                  value: `${f.number(detail.readsPerSec ?? 0, 1)} / ${f.number(detail.writesPerSec ?? 0, 1)}`,
                  mono: true,
                },
                {
                  label: t('mon.database.storage.colGrowth'),
                  value: detail.growthPercent !== null ? f.delta(detail.growthPercent) : NO_VALUE,
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          <DetailSection
            title={t('mon.database.drawers.table.indexesTitle', {
              count: detail.indexes.length,
            })}
          >
            <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
              <Table className="w-full text-left text-xs">
                <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                  <TableRow>
                    <TableHead className="px-3 py-2 font-semibold">
                      {t('mon.database.drawers.table.colName')}
                    </TableHead>
                    <TableHead className="px-3 py-2 font-semibold">
                      {t('mon.database.drawers.table.colColumns')}
                    </TableHead>
                    <TableHead className="px-3 py-2 text-right font-semibold">
                      {t('mon.database.drawers.table.colScans')}
                    </TableHead>
                    <TableHead className="px-3 py-2 text-right font-semibold">
                      {t('mon.database.drawers.table.colSize')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/60">
                  {detail.indexes.map((ix) => (
                    <TableRow key={ix.name}>
                      <TableCell className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-fg">
                          <span>{ix.name}</span>
                          {ix.primary && <Badge tone="info" size="xs">{'PK'}</Badge>}
                          {ix.unique && !ix.primary && <Badge tone="unknown" size="xs">{'UQ'}</Badge>}
                          {ix.scans === 0 && !ix.primary && !ix.unique && (
                            <Badge tone="warn" size="xs">
                              {t('mon.database.drawers.table.unusedIndex')}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2 font-mono text-2xs text-fg-2">
                        {ix.columns.join(', ')}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right font-mono tabular-nums text-fg-2">
                        {ix.scans !== null ? f.compact(ix.scans) : NO_VALUE}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right font-mono tabular-nums text-muted">
                        {f.bytes(ix.sizeBytes)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </DetailSection>

          <DetailSection
            title={t('mon.database.drawers.table.columnsTitle', {
              count: detail.columns.length,
            })}
          >
            <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
              <Table className="w-full text-left text-xs">
                <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                  <TableRow>
                    <TableHead className="px-3 py-2 font-semibold">
                      {t('mon.database.drawers.table.colName')}
                    </TableHead>
                    <TableHead className="px-3 py-2 font-semibold">
                      {t('mon.database.drawers.table.colType')}
                    </TableHead>
                    <TableHead className="px-3 py-2 text-right font-semibold">
                      {t('mon.database.drawers.table.colNullable')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/60">
                  {detail.columns.map((col) => (
                    <TableRow key={col.name}>
                      <TableCell className="px-3 py-2 font-mono font-medium text-fg">{col.name}</TableCell>
                      <TableCell className="px-3 py-2 font-mono text-2xs text-fg-2">{col.type}</TableCell>
                      <TableCell className="px-3 py-2 text-right text-xs text-muted">
                        {t(col.nullable ? 'mon.database.common.yes' : 'mon.database.common.no')}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </DetailSection>
        </div>
      ) : null}
    </DetailSheet>
  );
};
