import React, { useMemo } from 'react';
import { Lock } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { CopyButton, DetailSection, DetailSheet, MaskedValue, PanelState } from '@core/ui/blocks';
import { STORAGE_OPS_KEYS, storageOpsApi } from '../../services/storage-ops.api';
import type { StorageConfigDto } from '../../types/storage-ops.types';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';

interface StorageConfigDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const StorageConfigDrawer: React.FC<StorageConfigDrawerProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();

  const configQuery = useLiveQuery(
    STORAGE_OPS_KEYS.config,
    storageOpsApi.getConfig,
    { tier: 'slow', enabled: open },
  );

  const grouped = useMemo(() => {
    const map = new Map<string, StorageConfigDto['items']>();
    for (const item of configQuery.data?.items ?? []) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return [...map.entries()];
  }, [configQuery.data]);

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.storage.drawers.config.title')}
      subtitle={t('mon.storage.drawers.config.subtitle')}
      status={{ tone: 'unknown', label: t('mon.storage.common.readOnlyEnv') }}
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-border border-l-[3px] border-l-info bg-panel-2 p-3 text-xs leading-relaxed text-fg-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-info-fg" />
          <span>{t('mon.storage.drawers.config.notice')}</span>
        </div>

        {configQuery.isPending && !configQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : configQuery.error && !configQuery.data ? (
          <PanelState
            status="error"
            error={configQuery.error}
            onRetry={() => void configQuery.refetch()}
          />
        ) : (
          grouped.map(([group, items]) => (
            <DetailSection key={group} title={group}>
              <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
                <Table className="w-full text-left text-xs">
                  <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                    <TableRow>
                      <TableHead className="px-3.5 py-2 font-semibold">
                        {t('mon.storage.drawers.config.colKey')}
                      </TableHead>
                      <TableHead className="px-3.5 py-2 text-right font-semibold">
                        {t('mon.storage.drawers.config.colValue')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-border/60">
                    {items.map((item) => (
                      <TableRow key={item.key} className="hover:bg-panel/60">
                        <TableCell className="px-3.5 py-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-medium text-fg">
                              {item.key}
                            </span>
                            <CopyButton value={item.key} />
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[240px] truncate px-3.5 py-2 text-right font-mono text-xs text-fg-2">
                          {item.sensitive ? (
                            <MaskedValue />
                          ) : item.value === null ||
                            item.value === undefined ||
                            item.value === '' ? (
                            NO_VALUE
                          ) : (
                            String(item.value)
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </DetailSection>
          ))
        )}
      </div>
    </DetailSheet>
  );
};
