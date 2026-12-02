import React from 'react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import { Badge } from '@core/ui/primitives';
import { DetailSection, DetailSheet, KeyValueGrid } from '@core/ui/blocks';
import type { DrDrillView } from '../../types/dr-ops.types';
import { drDrillStatusTone, formatSecondsCompact } from './dr-format';

interface DrDrillDetailDrawerProps {
  drill: DrDrillView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const DrDrillDetailDrawer: React.FC<DrDrillDetailDrawerProps> = ({
  drill,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      title={drill ? t('mon.dr.drillDetail.title', { code: drill.drillCode }) : NO_VALUE}
      status={
        drill
          ? {
              tone: drDrillStatusTone(drill.status),
              label: t(`mon.dr.drillStatus.${drill.status}`),
            }
          : undefined
      }
      width="lg"
    >
      {drill && (
        <div className="flex flex-col gap-5">
          {drill.errorMessage && (
            <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 font-mono text-xs text-crit-fg">
              {drill.errorMessage}
            </div>
          )}

          <DetailSection title={t('mon.dr.drillDetail.summary')}>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.dr.drillDetail.fields.type'),
                  value: t(`mon.dr.drillType.${drill.drillType}`),
                },
                {
                  label: t('mon.dr.drillDetail.fields.actor'),
                  value: drill.actorName,
                },
                {
                  label: t('mon.dr.drillDetail.fields.rpo'),
                  value: (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                      <span>
                        {`${formatSecondsCompact(drill.measuredRpoSeconds)} / ${formatSecondsCompact(drill.rpoTargetSeconds)}`}
                      </span>
                      <Badge tone={drill.rpoMet ? 'ok' : 'crit'} size="xs">
                        {drill.rpoMet ? t('mon.dr.badge.rpoMet') : t('mon.dr.badge.rpoBreached')}
                      </Badge>
                    </span>
                  ),
                },
                {
                  label: t('mon.dr.drillDetail.fields.rto'),
                  value: (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                      <span>
                        {`${formatSecondsCompact(drill.measuredRtoSeconds)} / ${formatSecondsCompact(drill.rtoTargetSeconds)}`}
                      </span>
                      <Badge tone={drill.rtoMet ? 'ok' : 'crit'} size="xs">
                        {drill.rtoMet ? t('mon.dr.badge.rtoMet') : t('mon.dr.badge.rtoBreached')}
                      </Badge>
                    </span>
                  ),
                },
                {
                  label: t('mon.dr.drillDetail.fields.duration'),
                  value: drill.durationMs !== null ? f.duration(drill.durationMs) : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.dr.drillDetail.fields.switchId'),
                  value: drill.switchExecutionId !== null ? `#${drill.switchExecutionId}` : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.dr.drillDetail.fields.reconcileId'),
                  value:
                    drill.reconciliationReportId !== null
                      ? `#${drill.reconciliationReportId}`
                      : NO_VALUE,
                  mono: true,
                },
              ]}
            />

            <div className="mt-3 rounded-lg border border-border/70 bg-panel-2/60 px-3 py-2 text-xs">
              <div className="text-2xs font-medium text-muted">
                {t('mon.dr.drillDetail.fields.scenario')}
              </div>
              <p className="mt-0.5 text-fg">{drill.scenario}</p>
            </div>
          </DetailSection>

          {drill.steps.length > 0 && (
            <DetailSection title={t('mon.dr.drillDetail.stepsTitle')}>
              <div className="flex flex-col gap-2">
                {drill.steps.map((step, idx) => (
                  <div
                    key={`${step.name}-${idx}`}
                    className="rounded-lg border border-border/70 bg-panel-2/50 px-3 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-fg">{step.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-2xs text-muted">
                          {f.duration(step.durationMs)}
                        </span>
                        <Badge
                          tone={
                            step.status === 'PASSED'
                              ? 'ok'
                              : step.status === 'WARNING'
                                ? 'warn'
                                : toneOf(step.status.toLowerCase())
                          }
                          size="xs"
                        >
                          {step.status}
                        </Badge>
                      </div>
                    </div>
                    {step.detail && (
                      <div className="mt-1 font-mono text-2xs text-muted">{step.detail}</div>
                    )}
                  </div>
                ))}
              </div>
            </DetailSection>
          )}

          {drill.lessonsLearned && (
            <DetailSection title={t('mon.dr.drillDetail.lessonsTitle')}>
              <div className="rounded-lg border border-border/70 bg-panel-2/60 px-3 py-2 text-xs text-fg">
                {drill.lessonsLearned}
              </div>
            </DetailSection>
          )}
        </div>
      )}
    </DetailSheet>
  );
};
