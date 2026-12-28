import React, { useEffect } from 'react';
import { AlertTriangle, Check, CheckCircle2, FlaskConical, Send, XCircle } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { DetailSection, DetailSheet, PanelState } from '@core/ui/blocks';
import { metricsOpsApi } from '../../services/metrics-ops.api';
import type { AlertRuleView } from '../../types/metrics-ops.types';
import { deliveryStatusTone, formatAlertMetricValue } from './alerts-format';

interface AlertRuleTestDrawerProps {
  rule: AlertRuleView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const AlertRuleTestBody: React.FC<{ rule: AlertRuleView }> = ({ rule }) => {
  const { t } = useLocale();
  const f = useFormat();

  const dryMut = useAppMutation({
    mutationFn: (id: number) => metricsOpsApi.testRule(id, false),
    success: false,
    error: t('mon.alerts.testDrawer.testError'),
  });

  const dispatchMut = useAppMutation({
    mutationFn: (id: number) => metricsOpsApi.testRule(id, true),
    success: t('mon.alerts.testDrawer.dispatchSuccess'),
    error: t('mon.alerts.testDrawer.testError'),
  });

  const runDry = dryMut.mutate;
  useEffect(() => {
    runDry(rule.id);
  }, [rule.id, runDry]);

  const result = dispatchMut.data ?? dryMut.data;
  const activeError = dispatchMut.error ?? dryMut.error;
  const isBusy = dryMut.isPending || dispatchMut.isPending;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="xs"
          variant="secondary"
          disabled={isBusy}
          onClick={() => dryMut.mutate(rule.id)}
        >
          <FlaskConical className="size-3.5" />
          <span>{t('mon.alerts.testDrawer.rerunDry')}</span>
        </Button>
        <Button
          size="xs"
          variant="default"
          disabled={isBusy}
          onClick={() => dispatchMut.mutate(rule.id)}
        >
          <Send className="size-3.5" />
          <span>{t('mon.alerts.testDrawer.dispatchBtn')}</span>
        </Button>
      </div>

      {isBusy && !result ? (
        <PanelState status="loading" skeleton="rows" />
      ) : activeError && !result ? (
        <PanelState
          status="error"
          error={activeError}
          onRetry={() => dryMut.mutate(rule.id)}
        />
      ) : result ? (
        <>
          {/* Match / Safe Banner */}
          <div
            className={
              result.matched
                ? 'flex items-start gap-2.5 rounded-xl border border-crit-border/70 border-l-[3px] border-l-crit bg-crit-bg/50 p-3.5 text-xs font-medium text-crit-fg'
                : 'flex items-start gap-2.5 rounded-xl border border-ok-border/70 border-l-[3px] border-l-ok bg-ok-bg/50 p-3.5 text-xs font-medium text-ok-fg'
            }
          >
            {result.matched ? (
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            )}
            <span>
              {t(
                result.matched
                  ? 'mon.alerts.testDrawer.matchedBanner'
                  : 'mon.alerts.testDrawer.notMatchedBanner',
              )}
            </span>
          </div>

          {/* Live Samples */}
          <DetailSection title={t('mon.alerts.testDrawer.samplesTitle')}>
            {result.samples.length === 0 ? (
              <PanelState
                status="empty"
                compact
                message={t('mon.alerts.testDrawer.samplesEmpty')}
              />
            ) : (
              <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
                <Table className="w-full text-left text-xs">
                  <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                    <TableRow>
                      <TableHead className="px-3 py-2 font-semibold">
                        {t('mon.alerts.testDrawer.colValue')}
                      </TableHead>
                      <TableHead className="px-3 py-2 font-semibold">
                        {t('mon.alerts.testDrawer.colLabels')}
                      </TableHead>
                      <TableHead className="px-3 py-2 text-right font-semibold">
                        {t('mon.alerts.testDrawer.colResult')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-border/60">
                    {result.samples.map((s, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="px-3 py-2 font-mono font-semibold tabular-nums text-fg">
                          {formatAlertMetricValue(s.value, result.metricKey, f)}
                        </TableCell>
                        <TableCell className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(s.labels).map(([k, v]) => (
                              <Badge key={k} tone="unknown" size="xs" className="font-mono">
                                {`${k}=${v}`}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right">
                          <Badge tone={s.breached ? 'crit' : 'ok'} size="xs">
                            {t(
                              s.breached
                                ? 'mon.alerts.testDrawer.breachedBadge'
                                : 'mon.alerts.testDrawer.safeBadge',
                            )}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </DetailSection>

          {/* Dispatched Results */}
          {result.dispatched.length > 0 && (
            <DetailSection title={t('mon.alerts.testDrawer.dispatchedTitle')}>
              <div className="flex flex-col gap-2">
                {result.dispatched.map((d, idx) => (
                  <div
                    key={`${d.channel}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-panel-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-fg">
                        {t(`mon.alerts.channels.${d.channel}`)}
                      </div>
                      <div className="truncate font-mono text-2xs text-muted">
                        {d.error ?? d.target ?? NO_VALUE}
                      </div>
                    </div>
                    <Badge tone={deliveryStatusTone(d.status)} size="xs">
                      {d.status === 'sent' ? (
                        <Check className="size-3" />
                      ) : d.status === 'failed' ? (
                        <XCircle className="size-3" />
                      ) : null}
                      <span>{t(`mon.alerts.deliveryStatus.${d.status}`)}</span>
                    </Badge>
                  </div>
                ))}
              </div>
            </DetailSection>
          )}
        </>
      ) : null}
    </div>
  );
};

export const AlertRuleTestDrawer: React.FC<AlertRuleTestDrawerProps> = ({
  rule,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  if (!rule) return null;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="md"
      title={t('mon.alerts.testDrawer.title')}
      subtitle={t('mon.alerts.testDrawer.subtitle', { name: rule.name, code: rule.code })}
    >
      {open && <AlertRuleTestBody key={rule.id} rule={rule} />}
    </DetailSheet>
  );
};
