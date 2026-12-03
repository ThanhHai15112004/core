import React from 'react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { Badge, Button } from '@core/ui/primitives';
import {
  DetailSection,
  DetailSheet,
  LevelBadge,
  PanelState,
} from '@core/ui/blocks';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type { LogRowDto } from '../../types/logs-ops.types';
import { formatLogClockMs, toUiLogLevel } from './logs-format';

interface LogContextDrawerProps {
  entryId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFocusEntry: (id: string) => void;
}

const ContextLineRow: React.FC<{
  row: LogRowDto;
  highlighted?: boolean;
  onSelect?: () => void;
}> = ({ row, highlighted, onSelect }) => (
  <div
    className={cn(
      'flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-xs',
      highlighted
        ? 'border-primary-bg bg-primary-bg/10'
        : 'border-border bg-panel-2/40 hover:bg-panel-2',
    )}
  >
    <span className="shrink-0 pt-0.5 font-mono text-2xs tabular-nums text-muted">
      {formatLogClockMs(row.at)}
    </span>
    <LevelBadge level={toUiLogLevel(row.level)} />
    {row.module && (
      <Badge size="xs">
        <span className="font-mono">{row.module}</span>
      </Badge>
    )}
    <span className="min-w-0 flex-1 break-words font-mono text-fg-2">
      {row.message}
    </span>
    {!highlighted && onSelect && (
      <Button size="xs" variant="ghost" onClick={onSelect}>
        <span>{row.id.slice(0, 8)}</span>
      </Button>
    )}
  </div>
);

export const LogContextDrawer: React.FC<LogContextDrawerProps> = ({
  entryId,
  open,
  onOpenChange,
  onFocusEntry,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    LOGS_OPS_KEYS.entry(entryId ?? ''),
    () => logsOpsApi.getEntry(entryId!),
    { enabled: Boolean(open && entryId) },
  );

  const d = detailQuery.data;

  // Backend returns `after` (newer) newest-first and `before` (older) newest-first.
  // Present chronological reading top-to-bottom: oldest before -> target -> newest after? Or chronological oldest->newest:
  // Chronological oldest->newest: [...before].reverse() -> target -> [...after].reverse()
  const chronologicalBefore = d ? [...d.before].reverse() : [];
  const chronologicalAfter = d ? [...d.after].reverse() : [];

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={t('mon.logs.contextDrawer.title')}
      subtitle={
        d
          ? t('mon.logs.contextDrawer.subtitle', {
              runtime: d.runtime ?? NO_VALUE,
              instance: d.instance ?? NO_VALUE,
              time: f.dateTime(d.at, true),
            })
          : undefined
      }
    >
      {detailQuery.isPending && !d ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.isError && !d ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : d ? (
        <div className="flex flex-col gap-4">
          <DetailSection
            title={t('mon.logs.contextDrawer.beforeTitle', {
              count: chronologicalBefore.length,
            })}
          >
            {chronologicalBefore.length === 0 ? (
              <div className="text-xs text-muted">
                {t('mon.logs.contextDrawer.beforeEmpty')}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {chronologicalBefore.map((row) => (
                  <ContextLineRow
                    key={row.id}
                    row={row}
                    onSelect={() => onFocusEntry(row.id)}
                  />
                ))}
              </div>
            )}
          </DetailSection>

          <DetailSection title={t('mon.logs.contextDrawer.targetTitle')}>
            <ContextLineRow row={d} highlighted />
          </DetailSection>

          <DetailSection
            title={t('mon.logs.contextDrawer.afterTitle', {
              count: chronologicalAfter.length,
            })}
          >
            {chronologicalAfter.length === 0 ? (
              <div className="text-xs text-muted">
                {t('mon.logs.contextDrawer.afterEmpty')}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {chronologicalAfter.map((row) => (
                  <ContextLineRow
                    key={row.id}
                    row={row}
                    onSelect={() => onFocusEntry(row.id)}
                  />
                ))}
              </div>
            )}
          </DetailSection>
        </div>
      ) : null}
    </DetailSheet>
  );
};
