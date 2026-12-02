import React from 'react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge } from '@core/ui/primitives';
import { DetailSection, DetailSheet, JsonView, KeyValueGrid } from '@core/ui/blocks';
import type { DrSyncRunView } from '../../types/dr-ops.types';
import { drSyncStatusTone, formatSecondsCompact } from './dr-format';

interface DrSyncDetailDrawerProps {
  syncRun: DrSyncRunView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const DrSyncDetailDrawer: React.FC<DrSyncDetailDrawerProps> = ({
  syncRun,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      title={syncRun ? t('mon.dr.syncDetail.title', { code: syncRun.syncCode }) : NO_VALUE}
      status={
        syncRun
          ? {
              tone: drSyncStatusTone(syncRun.status),
              label: t(`mon.dr.syncStatus.${syncRun.status}`),
            }
          : undefined
      }
      width="lg"
    >
      {syncRun && (
        <div className="flex flex-col gap-5">
          {syncRun.errorMessage && (
            <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 font-mono text-xs text-crit-fg">
              {syncRun.errorMessage}
            </div>
          )}

          <DetailSection title={t('mon.dr.syncDetail.summary')}>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.dr.syncDetail.fields.scope'),
                  value: t(`mon.dr.syncScope.${syncRun.scope}`),
                },
                {
                  label: t('mon.dr.syncDetail.fields.trigger'),
                  value: t(`mon.dr.syncTrigger.${syncRun.triggerSource}`),
                },
                {
                  label: t('mon.dr.syncDetail.fields.dbLag'),
                  value: formatSecondsCompact(syncRun.dbLagSeconds),
                  mono: true,
                },
                {
                  label: t('mon.dr.syncDetail.fields.dbCheckpoint'),
                  value: syncRun.dbCheckpoint ?? NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.dr.syncDetail.fields.actualRpo'),
                  value: (
                    <Badge tone={syncRun.rpoMet ? 'ok' : 'crit'} size="xs">
                      {formatSecondsCompact(syncRun.actualRpoSeconds)}
                    </Badge>
                  ),
                },
                {
                  label: t('mon.dr.syncDetail.fields.targetRpo'),
                  value: formatSecondsCompact(syncRun.rpoTargetSeconds),
                  mono: true,
                },
                {
                  label: t('mon.dr.syncDetail.fields.duration'),
                  value: syncRun.durationMs !== null ? f.duration(syncRun.durationMs) : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.dr.syncDetail.fields.actor'),
                  value: syncRun.actorName ?? NO_VALUE,
                },
              ]}
            />
          </DetailSection>

          <DetailSection title={t('mon.dr.syncDetail.storageSection')}>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.dr.syncDetail.fields.syncedCount'),
                  value: f.number(syncRun.storageSyncedCount),
                  mono: true,
                },
                {
                  label: t('mon.dr.syncDetail.fields.skippedCount'),
                  value: f.number(syncRun.storageSkippedCount),
                  mono: true,
                },
                {
                  label: t('mon.dr.syncDetail.fields.failedCount'),
                  value: (
                    <Badge tone={syncRun.storageFailedCount > 0 ? 'crit' : 'ok'} size="xs">
                      {f.number(syncRun.storageFailedCount)}
                    </Badge>
                  ),
                },
                {
                  label: t('mon.dr.syncDetail.fields.syncedBytes'),
                  value: f.bytes(syncRun.storageSyncedBytes),
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          {syncRun.summary && (
            <DetailSection title={t('mon.dr.syncDetail.summaryJson')}>
              <JsonView value={syncRun.summary} />
            </DetailSection>
          )}
        </div>
      )}
    </DetailSheet>
  );
};
