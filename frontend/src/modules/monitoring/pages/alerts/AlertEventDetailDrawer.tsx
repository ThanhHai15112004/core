import React, { useState } from 'react';
import { Check, CheckCircle2, XCircle } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Input,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import {
  CopyButton,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
  StatusDot,
} from '@core/ui/blocks';
import { METRICS_OPS_KEYS, metricsOpsApi } from '../../services/metrics-ops.api';
import type { AlertEventView } from '../../types/metrics-ops.types';
import {
  deliveryStatusTone,
  eventStatusTone,
  formatAlertMetricValue,
  OPERATOR_SYMBOL,
  severityTone,
} from './alerts-format';

interface AlertEventDetailDrawerProps {
  event: AlertEventView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AlertEventDetailDrawer: React.FC<AlertEventDetailDrawerProps> = ({
  event,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [note, setNote] = useState('');

  const ackMut = useAppMutation({
    mutationFn: (payload: { id: number; note?: string }) =>
      metricsOpsApi.acknowledgeEvent(payload.id, payload.note ? { note: payload.note } : {}),
    invalidate: [METRICS_OPS_KEYS.all],
    success: t('mon.alerts.eventsTab.ackSuccess'),
    error: t('mon.alerts.eventsTab.ackError'),
    onSuccess: () => {
      setNote('');
      onOpenChange(false);
    },
  });

  const resolveMut = useAppMutation({
    mutationFn: (payload: { id: number; note?: string }) =>
      metricsOpsApi.resolveEvent(payload.id, payload.note ? { note: payload.note } : {}),
    invalidate: [METRICS_OPS_KEYS.all],
    success: t('mon.alerts.eventsTab.resolveSuccess'),
    error: t('mon.alerts.eventsTab.resolveError'),
    onSuccess: () => {
      setNote('');
      onOpenChange(false);
    },
  });

  if (!event) return null;

  const sevTone = severityTone(event.severity);
  const stTone = eventStatusTone(event.status);
  const measured = formatAlertMetricValue(event.metricValue, event.metricKey, f);
  const threshold = formatAlertMetricValue(event.threshold, event.metricKey, f);
  const labelEntries = Object.entries(event.labels);
  const isBusy = ackMut.isPending || resolveMut.isPending;

  return (
    <DetailSheet
      open={open}
      onOpenChange={(o) => {
        if (!o) setNote('');
        onOpenChange(o);
      }}
      width="lg"
      title={event.ruleName}
      subtitle={t('mon.alerts.eventDrawer.subtitle', {
        code: event.ruleCode,
        metric: t(`mon.alerts.metrics.${event.metricKey}`),
      })}
      status={{ tone: stTone, label: t(`mon.alerts.status.${event.status}`) }}
    >
      <div className="flex flex-col gap-5">
        {/* Highlight Measured vs Threshold */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-panel-2 p-3.5">
          <div>
            <div className="text-2xs uppercase tracking-wide text-muted">
              {t('mon.alerts.eventDrawer.measuredCard')}
            </div>
            <div className="mt-1 font-mono text-md font-semibold tabular-nums text-fg">
              {`${measured} ${OPERATOR_SYMBOL[event.operator]} ${threshold}`}
            </div>
          </div>
          <Badge tone={sevTone} size="sm">
            <StatusDot tone={sevTone} size="xs" />
            <span>{t(`mon.alerts.severity.${event.severity}`)}</span>
          </Badge>
        </div>

        {/* Summary & Labels */}
        <DetailSection title={t('mon.alerts.eventDrawer.summaryTitle')}>
          <p className="mb-3 text-xs leading-relaxed text-fg-2">{event.summary}</p>
          <div className="mb-2.5 flex items-center gap-2 text-2xs">
            <span className="text-muted">{t('mon.alerts.eventDrawer.fingerprintLabel')}</span>
            <span className="truncate font-mono text-fg">{event.fingerprint}</span>
            <CopyButton value={event.fingerprint} />
          </div>
          {labelEntries.length === 0 ? (
            <p className="text-2xs text-muted">{t('mon.alerts.eventDrawer.labelsEmpty')}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {labelEntries.map(([k, v]) => (
                <Badge key={k} tone="unknown" size="xs" className="font-mono">
                  {`${k}=${v}`}
                </Badge>
              ))}
            </div>
          )}
        </DetailSection>

        {/* Timeline */}
        <DetailSection title={t('mon.alerts.eventDrawer.timelineTitle')}>
          <KeyValueGrid
            columns={2}
            items={[
              {
                label: t('mon.alerts.eventDrawer.firedAt'),
                value: f.dateTime(event.firedAt, true),
                mono: true,
              },
              {
                label: t('mon.alerts.eventDrawer.lastEvaluatedAt'),
                value: f.dateTime(event.lastEvaluatedAt, true),
                mono: true,
              },
              {
                label: t('mon.alerts.eventDrawer.lastNotifiedAt'),
                value: event.lastNotifiedAt ? f.dateTime(event.lastNotifiedAt, true) : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.alerts.eventDrawer.acknowledgedAt'),
                value: event.acknowledgedAt ? f.dateTime(event.acknowledgedAt, true) : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.alerts.eventDrawer.resolvedAt'),
                value: event.resolvedAt ? f.dateTime(event.resolvedAt, true) : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.alerts.eventDrawer.acknowledgeNote'),
                value: event.acknowledgeNote ?? NO_VALUE,
              },
            ]}
          />
        </DetailSection>

        {/* Channel Delivery Status */}
        <DetailSection title={t('mon.alerts.eventDrawer.deliveryTitle')}>
          {event.deliveryStatus.length === 0 ? (
            <PanelState
              status="empty"
              compact
              message={t('mon.alerts.eventDrawer.deliveryEmpty')}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
              <Table className="w-full text-left text-xs">
                <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                  <TableRow>
                    <TableHead className="px-3 py-2 font-semibold">
                      {t('mon.alerts.eventDrawer.colChannel')}
                    </TableHead>
                    <TableHead className="px-3 py-2 font-semibold">
                      {t('mon.alerts.eventDrawer.colStatus')}
                    </TableHead>
                    <TableHead className="px-3 py-2 font-semibold">
                      {t('mon.alerts.eventDrawer.colTarget')}
                    </TableHead>
                    <TableHead className="px-3 py-2 text-right font-semibold">
                      {t('mon.alerts.eventDrawer.colTime')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/60">
                  {event.deliveryStatus.map((d, idx) => {
                    const dTone = deliveryStatusTone(d.status);
                    return (
                      <React.Fragment key={`${d.channel}-${idx}`}>
                        <TableRow>
                          <TableCell className="px-3 py-2 font-medium text-fg">
                            {t(`mon.alerts.channels.${d.channel}`)}
                          </TableCell>
                          <TableCell className="px-3 py-2">
                            <Badge tone={dTone} size="xs">
                              {d.status === 'sent' ? (
                                <Check className="size-3" />
                              ) : d.status === 'failed' ? (
                                <XCircle className="size-3" />
                              ) : null}
                              <span>{t(`mon.alerts.deliveryStatus.${d.status}`)}</span>
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-[180px] truncate px-3 py-2 font-mono text-2xs text-fg-2">
                            {d.target ?? NO_VALUE}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right font-mono text-2xs tabular-nums text-muted">
                            {f.dateTime(d.at, true)}
                          </TableCell>
                        </TableRow>
                        {d.error && (
                          <TableRow className="bg-crit-bg/30">
                            <TableCell colSpan={4} className="px-3 py-1.5 font-mono text-2xs text-crit-fg">
                              {`${t('mon.alerts.eventDrawer.colError')}: ${d.error}`}
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </DetailSection>

        {/* Action Box */}
        {event.status !== 'RESOLVED' && (
          <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-panel-2 p-3.5">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('mon.alerts.eventDrawer.notePlaceholder')}
              className="h-8 text-xs"
            />
            <div className="flex flex-wrap justify-end gap-2">
              {event.status === 'FIRING' && (
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={isBusy}
                  onClick={() => ackMut.mutate({ id: event.id, note: note.trim() || undefined })}
                >
                  <Check className="size-3.5" />
                  <span>{t('mon.alerts.eventDrawer.ackBtn')}</span>
                </Button>
              )}
              <Button
                size="xs"
                variant="default"
                disabled={isBusy}
                onClick={() => resolveMut.mutate({ id: event.id, note: note.trim() || undefined })}
              >
                <CheckCircle2 className="size-3.5" />
                <span>{t('mon.alerts.eventDrawer.resolveBtn')}</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </DetailSheet>
  );
};
