import React from 'react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge } from '@core/ui/primitives';
import { DetailSection, DetailSheet, KeyValueGrid, RelativeTime } from '@core/ui/blocks';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import type { DrSwitchExecutionView } from '../../types/dr-ops.types';
import {
  drChecklistStepTone,
  drSwitchStatusTone,
  evaluateChecklistProgress,
  formatSecondsCompact,
} from './dr-format';

interface DrSwitchDetailDrawerProps {
  switchExec: DrSwitchExecutionView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const DrSwitchDetailDrawer: React.FC<DrSwitchDetailDrawerProps> = ({
  switchExec,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    DR_OPS_KEYS.switchDetail(switchExec?.id ?? 0),
    () => drOpsApi.getSwitch(switchExec!.id),
    { enabled: Boolean(open && switchExec?.id) },
  );

  const item = detailQuery.data ?? switchExec;
  const progress = item ? evaluateChecklistProgress(item.checklist) : null;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t('mon.dr.switchDetail.title', { code: item.switchCode }) : NO_VALUE}
      status={
        item
          ? {
              tone: drSwitchStatusTone(item.status),
              label: t(`mon.dr.switchStatus.${item.status}`),
            }
          : undefined
      }
      width="lg"
    >
      {item && (
        <div className="flex flex-col gap-5">
          {item.errorMessage && (
            <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 font-mono text-xs text-crit-fg">
              {item.errorMessage}
            </div>
          )}

          <DetailSection title={t('mon.dr.switchDetail.summary')}>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.dr.switchDetail.fields.direction'),
                  value: t(`mon.dr.switchDirection.${item.direction}`),
                },
                {
                  label: t('mon.dr.switchDetail.fields.mode'),
                  value: (
                    <Badge tone={item.mode === 'LIVE' ? 'crit' : 'info'} size="xs">
                      {t(`mon.dr.switchMode.${item.mode}`)}
                    </Badge>
                  ),
                },
                {
                  label: t('mon.dr.switchDetail.fields.route'),
                  value: `${item.fromSite} → ${item.toSite}`,
                  mono: true,
                },
                {
                  label: t('mon.dr.switchDetail.fields.rto'),
                  value: (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                      <span>
                        {`${formatSecondsCompact(item.actualRtoSeconds)} / ${formatSecondsCompact(item.rtoTargetSeconds)}`}
                      </span>
                      {item.rtoMet !== null && (
                        <Badge tone={item.rtoMet ? 'ok' : 'crit'} size="xs">
                          {item.rtoMet ? t('mon.dr.badge.rtoMet') : t('mon.dr.badge.rtoBreached')}
                        </Badge>
                      )}
                    </span>
                  ),
                },
                {
                  label: t('mon.dr.switchDetail.fields.initiatedBy'),
                  value: item.initiatedByName,
                },
                {
                  label: t('mon.dr.switchDetail.fields.completedBy'),
                  value: item.completedByName ?? NO_VALUE,
                },
                {
                  label: t('mon.dr.switchDetail.fields.reconcileId'),
                  value: item.reconciliationReportId !== null ? `#${item.reconciliationReportId}` : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.dr.switchDetail.fields.duration'),
                  value: item.durationMs !== null ? f.duration(item.durationMs) : NO_VALUE,
                  mono: true,
                },
              ]}
            />
            <div className="mt-3 rounded-lg border border-border/70 bg-panel-2/60 px-3 py-2 text-xs">
              <div className="text-2xs font-medium text-muted">
                {t('mon.dr.switchDetail.fields.reason')}
              </div>
              <p className="mt-0.5 text-fg">{item.reason}</p>
            </div>
          </DetailSection>

          <DetailSection
            title={t('mon.dr.switchDetail.checklistSection', {
              done: progress?.requiredCompleted ?? 0,
              total: progress?.requiredTotal ?? 0,
            })}
          >
            <div className="flex flex-col gap-2">
              {item.checklist.map((step) => (
                <div
                  key={step.stepKey}
                  className="rounded-lg border border-border/70 bg-panel-2/50 px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-fg">
                      {`${step.order}. ${step.title}`}
                    </span>
                    <Badge tone={drChecklistStepTone(step.status)} size="xs">
                      {t(`mon.dr.checklistStatus.${step.status}`)}
                    </Badge>
                  </div>
                  {(step.completedBy || step.note) && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-2xs text-muted">
                      {step.completedBy && <span>{step.completedBy}</span>}
                      {step.completedAt && <RelativeTime value={step.completedAt} />}
                      {step.note && <span className="font-mono text-fg-2">{step.note}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </DetailSection>
        </div>
      )}
    </DetailSheet>
  );
};
