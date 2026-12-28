import React from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { CopyButton, DetailSheet, MaskedValue, PanelState } from '@core/ui/blocks';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';

interface DatabaseConfigDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  environment?: string;
}

export const DatabaseConfigDrawer: React.FC<DatabaseConfigDrawerProps> = ({
  open,
  onOpenChange,
  environment,
}) => {
  const { t } = useLocale();

  const configQuery = useLiveQuery(
    DATABASE_OPS_KEYS.config,
    databaseOpsApi.getConfig,
    { tier: 'slow', enabled: open },
  );

  const items = configQuery.data?.items ?? [];
  const syncItem = items.find((i) => i.key === 'synchronize');
  const isProd = environment?.toLowerCase() === 'production';
  const syncDanger = Boolean(isProd && syncItem?.value === true);

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.database.drawers.config.title')}
      subtitle={t('mon.database.drawers.config.subtitle')}
      status={{ tone: 'unknown', label: t('mon.database.common.readOnlyEnv') }}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-border border-l-[3px] border-l-info bg-panel-2 p-3 text-xs leading-relaxed text-fg-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-info-fg" />
          <span>{t('mon.database.drawers.config.notice')}</span>
        </div>

        {syncDanger && (
          <div className="flex items-start gap-2.5 rounded-xl border border-crit-border border-l-[3px] border-l-crit bg-crit-bg/60 p-3 text-xs font-semibold text-crit-fg">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <span>{t('mon.database.drawers.config.syncProdWarning')}</span>
          </div>
        )}

        {configQuery.isPending && !configQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : configQuery.error && !configQuery.data ? (
          <PanelState
            status="error"
            error={configQuery.error}
            onRetry={() => void configQuery.refetch()}
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
            <Table className="w-full text-left text-xs">
              <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                <TableRow>
                  <TableHead className="px-3.5 py-2 font-semibold">
                    {t('mon.database.drawers.config.colKey')}
                  </TableHead>
                  <TableHead className="px-3.5 py-2 text-right font-semibold">
                    {t('mon.database.drawers.config.colValue')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border/60">
                {items.map((item) => (
                  <TableRow key={item.key} className="hover:bg-panel/60">
                    <TableCell className="px-3.5 py-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-medium text-fg">{item.key}</span>
                        <CopyButton value={item.key} />
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[240px] truncate px-3.5 py-2 text-right font-mono text-xs text-fg-2">
                      {item.sensitive ? (
                        <MaskedValue />
                      ) : item.value === null || item.value === undefined || item.value === '' ? (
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
        )}
      </div>
    </DetailSheet>
  );
};
