import React, { useMemo } from 'react';
import { Lock } from 'lucide-react';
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
import {
  AvailableView,
  CopyButton,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  MaskedValue,
  PanelState,
  UsageBar,
} from '@core/ui/blocks';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../../services/messaging-ops.api';
import type { MessagingConfigDto } from '../../types/messaging-ops.types';

interface MessagingConfigDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const MessagingConfigDrawer: React.FC<MessagingConfigDrawerProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const configQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.config,
    messagingOpsApi.getConfig,
    { tier: 'slow', enabled: open },
  );

  const brokerQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.broker,
    messagingOpsApi.getBroker,
    { tier: 'slow', enabled: open },
  );

  const grouped = useMemo(() => {
    const map = new Map<string, MessagingConfigDto['items']>();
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
      title={t('mon.messaging.drawers.config.title')}
      subtitle={t('mon.messaging.drawers.config.subtitle')}
      status={{ tone: 'unknown', label: t('mon.dr.badge.readOnlyEnv') }}
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-border border-l-[3px] border-l-info bg-panel-2 p-3 text-xs leading-relaxed text-fg-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-info-fg" />
          <span>{t('mon.messaging.drawers.config.notice')}</span>
        </div>

        <DetailSection title={t('mon.messaging.drawers.config.brokerSection')}>
          <AvailableView source={brokerQuery.data?.broker} onRetry={() => void brokerQuery.refetch()}>
            {(broker) => {
              const memPct =
                broker.usedMemoryBytes !== null &&
                broker.maxMemoryBytes !== null &&
                broker.maxMemoryBytes > 0
                  ? (broker.usedMemoryBytes / broker.maxMemoryBytes) * 100
                  : null;
              return (
                <div className="flex flex-col gap-3">
                  <KeyValueGrid
                    columns={2}
                    items={[
                      {
                        label: t('mon.messaging.drawers.config.brokerFields.version'),
                        value: broker.version ?? NO_VALUE,
                        mono: true,
                      },
                      {
                        label: t('mon.messaging.drawers.config.brokerFields.uptime'),
                        value: f.uptime(broker.uptimeSec),
                        mono: true,
                      },
                      {
                        label: t('mon.messaging.drawers.config.brokerFields.clients'),
                        value: f.number(broker.connectedClients),
                        mono: true,
                      },
                      {
                        label: t('mon.messaging.drawers.config.brokerFields.memory'),
                        value: `${f.bytes(broker.usedMemoryBytes)} / ${f.bytes(broker.maxMemoryBytes)}`,
                        mono: true,
                      },
                    ]}
                  />
                  {memPct !== null && (
                    <UsageBar percent={memPct} thresholds={{ warn: 75, crit: 90 }} />
                  )}
                  {broker.connections.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-2xs text-muted">
                        {t('mon.messaging.drawers.config.brokerFields.connections')}
                      </span>
                      {broker.connections.map((c) => (
                        <Badge key={c.runtime} tone="unknown" size="xs" className="font-mono">
                          {`${c.runtime}: ${c.count}`}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              );
            }}
          </AvailableView>
        </DetailSection>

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
                        {t('mon.messaging.drawers.config.colKey')}
                      </TableHead>
                      <TableHead className="px-3.5 py-2 text-right font-semibold">
                        {t('mon.messaging.drawers.config.colValue')}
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
                        <TableCell className="max-w-60 truncate px-3.5 py-2 text-right font-mono text-xs text-fg-2">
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
