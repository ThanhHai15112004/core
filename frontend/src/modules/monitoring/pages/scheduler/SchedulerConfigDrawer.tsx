import React, { useMemo } from 'react';
import { Lock } from 'lucide-react';
import { useLiveQuery } from '@core/data';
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
import { CopyButton, DetailSection, DetailSheet, PanelState } from '@core/ui/blocks';
import { SCHEDULER_OPS_KEYS, schedulerOpsApi } from '../../services/scheduler-ops.api';
import type { SchedulerConfigDto } from '../../types/scheduler-ops.types';

interface SchedulerConfigDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const SchedulerConfigDrawer: React.FC<SchedulerConfigDrawerProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();

  const configQuery = useLiveQuery(
    SCHEDULER_OPS_KEYS.config,
    schedulerOpsApi.getConfig,
    { tier: 'slow', enabled: open },
  );

  const grouped = useMemo(() => {
    const map = new Map<string, SchedulerConfigDto['items']>();
    for (const item of configQuery.data?.items ?? []) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [configQuery.data]);

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.scheduler.configDrawer.title')}
      subtitle={t('mon.scheduler.configDrawer.subtitle')}
      status={{ tone: 'unknown', label: t('mon.scheduler.common.readOnlyEnv') }}
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-border border-l-[3px] border-l-info bg-panel-2 p-3 text-xs leading-relaxed text-fg-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-info-fg" />
          <span>{t('mon.scheduler.configDrawer.notice')}</span>
        </div>

        {configQuery.isPending && !configQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : configQuery.isError && !configQuery.data ? (
          <PanelState
            status="error"
            error={configQuery.error}
            onRetry={() => void configQuery.refetch()}
          />
        ) : (
          <>
            {grouped.map(([group, items]) => (
              <DetailSection
                key={group}
                title={
                  group === 'core' || group === 'history' || group === 'thresholds'
                    ? t(`mon.scheduler.configDrawer.groups.${group}`)
                    : group
                }
              >
                <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
                  <Table className="w-full text-left text-xs">
                    <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                      <TableRow>
                        <TableHead className="px-3.5 py-2 font-semibold">
                          {t('mon.scheduler.configDrawer.colKey')}
                        </TableHead>
                        <TableHead className="px-3.5 py-2 text-right font-semibold">
                          {t('mon.scheduler.configDrawer.colValue')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-border/60">
                      {items.map((item) => (
                        <TableRow key={`${group}-${item.key}`} className="hover:bg-panel/60">
                          <TableCell className="px-3.5 py-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-medium text-fg">
                                {item.key}
                              </span>
                              <CopyButton value={item.key} />
                            </div>
                          </TableCell>
                          <TableCell className="px-3.5 py-2 text-right font-mono text-xs text-fg-2">
                            {typeof item.value === 'boolean' ? (
                              <Badge tone={item.value ? 'ok' : 'unknown'} size="xs">
                                {t(
                                  item.value
                                    ? 'mon.scheduler.common.enabled'
                                    : 'mon.scheduler.common.disabled',
                                )}
                              </Badge>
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
            ))}

            {(configQuery.data?.tasks.length ?? 0) > 0 && (
              <DetailSection title={t('mon.scheduler.configDrawer.tasksSection')}>
                <div className="flex flex-col gap-2.5">
                  {configQuery.data!.tasks.map((task) => (
                    <div
                      key={task.id}
                      className="overflow-hidden rounded-xl border border-border bg-panel-2/50"
                    >
                      <div className="border-b border-border bg-panel px-3.5 py-2 font-mono text-xs font-semibold text-fg">
                        {`${task.name} (${task.id})`}
                      </div>
                      <div className="divide-y divide-border/50">
                        {task.items.map((it) => (
                          <div
                            key={`${task.id}-${it.key}`}
                            className="flex items-center justify-between gap-2 px-3.5 py-1.5 text-xs"
                          >
                            <span className="font-mono text-muted">{it.key}</span>
                            <span className="font-mono text-fg-2">
                              {it.value !== null && it.value !== undefined && it.value !== ''
                                ? String(it.value)
                                : NO_VALUE}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </DetailSection>
            )}
          </>
        )}
      </div>
    </DetailSheet>
  );
};
