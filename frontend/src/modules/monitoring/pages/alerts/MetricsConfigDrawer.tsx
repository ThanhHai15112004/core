import React, { useMemo } from 'react';
import { CircleAlert, Lock } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Hint,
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
  MaskedValue,
  PanelState,
} from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type { ConfigItemDto } from '../../types/system-ops.types';

interface MetricsEnvSpec {
  envVar: string;
  configKey: string;
  unit?: string;
  fallback?: string;
  sensitive?: boolean;
}

const ENGINE_SPECS: readonly MetricsEnvSpec[] = [
  { envVar: 'METRICS_ALERTS_ENABLED', configKey: 'alerts.enabled', fallback: 'true' },
  { envVar: 'METRICS_ALERTS_EVALUATE_MS', configKey: 'alerts.evaluateMs', unit: 'ms', fallback: '30000' },
  { envVar: 'METRICS_ALERTS_DEFAULT_COOLDOWN_SEC', configKey: 'alerts.defaultCooldownSec', unit: 's', fallback: '300' },
  { envVar: 'METRICS_ALERTS_WEBHOOK_TIMEOUT_MS', configKey: 'alerts.webhookTimeoutMs', unit: 'ms', fallback: '5000' },
  { envVar: 'METRICS_PORT', configKey: 'port', fallback: '0' },
  { envVar: 'PROMETHEUS_URL', configKey: 'prometheusUrl', fallback: '' },
  { envVar: 'PROMETHEUS_TIMEOUT_MS', configKey: 'queryTimeoutMs', unit: 'ms', fallback: '3000' },
];

const WEBHOOK_SPECS: readonly MetricsEnvSpec[] = [
  { envVar: 'ALERT_WEBHOOK_INFO_URL', configKey: 'alerts.webhooks.info', fallback: '' },
  { envVar: 'ALERT_WEBHOOK_WARNING_URL', configKey: 'alerts.webhooks.warning', fallback: '' },
  { envVar: 'ALERT_WEBHOOK_CRITICAL_URL', configKey: 'alerts.webhooks.critical', fallback: '' },
  { envVar: 'ALERT_WEBHOOK_SECRET', configKey: 'alerts.webhookSecret', sensitive: true },
  { envVar: 'ALERT_NOTIFY_CHANNELS', configKey: 'alerts.notifyChannels', fallback: 'IN_APP, EMAIL' },
  { envVar: 'ALERT_NOTIFY_ROLE_CODES', configKey: 'alerts.notifyRoleCodes', fallback: '' },
  { envVar: 'ALERT_NOTIFY_USER_IDS', configKey: 'alerts.notifyUserIds', fallback: '' },
];

interface MetricsConfigDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatItemValue(raw: unknown, unit?: string): string {
  if (raw === null || raw === undefined || raw === '') return NO_VALUE;
  if (Array.isArray(raw)) {
    return raw.length > 0 ? raw.join(', ') : NO_VALUE;
  }
  const str = String(raw);
  if (!str) return NO_VALUE;
  return unit ? `${str} ${unit}` : str;
}

export const MetricsConfigDrawer: React.FC<MetricsConfigDrawerProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();

  const configQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.configuration,
    systemOpsApi.getConfiguration,
    { tier: 'slow', enabled: open },
  );

  const metricsMap = useMemo(() => {
    const map = new Map<string, ConfigItemDto>();
    for (const item of configQuery.data ?? []) {
      if (item.domain === 'metrics') {
        map.set(item.key, item);
      }
    }
    return map;
  }, [configQuery.data]);

  const renderTable = (specs: readonly MetricsEnvSpec[]) => (
    <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
      <Table className="w-full text-left text-xs">
        <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
          <TableRow>
            <TableHead className="px-3.5 py-2 font-semibold">
              {t('mon.alerts.configDrawer.colEnvVar')}
            </TableHead>
            <TableHead className="px-3.5 py-2 text-right font-semibold">
              {t('mon.alerts.configDrawer.colValue')}
            </TableHead>
            <TableHead className="px-3.5 py-2 text-right font-semibold">
              {t('mon.alerts.configDrawer.colSource')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-border/60">
          {specs.map((spec) => {
            const remote = metricsMap.get(spec.configKey);
            const source = remote?.source ?? 'default';
            const isMasked = Boolean(spec.sensitive || remote?.sensitive);
            const val = remote?.value ?? spec.fallback;

            return (
              <TableRow key={spec.envVar} className="hover:bg-panel/60">
                <TableCell className="px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-fg">{spec.envVar}</span>
                    <CopyButton value={spec.envVar} />
                    <Hint content={t(`mon.alerts.configDrawer.vars.${spec.envVar}`)}>
                      <span className="inline-flex cursor-help text-muted hover:text-info-fg">
                        <CircleAlert className="size-3.5" />
                      </span>
                    </Hint>
                  </div>
                </TableCell>
                <TableCell className="max-w-[220px] truncate px-3.5 py-2.5 text-right font-mono text-xs text-fg">
                  {isMasked ? (
                    <MaskedValue />
                  ) : (
                    formatItemValue(val, spec.unit)
                  )}
                </TableCell>
                <TableCell className="px-3.5 py-2.5 text-right">
                  <Badge tone={source === 'env' ? 'info' : 'unknown'} size="xs">
                    {t(
                      source === 'env'
                        ? 'mon.alerts.configDrawer.sourceEnv'
                        : 'mon.alerts.configDrawer.sourceDefault',
                    )}
                  </Badge>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.alerts.configDrawer.title')}
      subtitle={t('mon.alerts.configDrawer.subtitle')}
      status={{ tone: 'unknown', label: t('mon.alerts.common.readOnlyEnv') }}
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-border border-l-[3px] border-l-info bg-panel-2 p-3 text-xs leading-relaxed text-fg-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-info-fg" />
          <span>{t('mon.alerts.configDrawer.notice')}</span>
        </div>

        {configQuery.isPending && !configQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : (
          <>
            <DetailSection title={t('mon.alerts.configDrawer.groupEngine')}>
              {renderTable(ENGINE_SPECS)}
            </DetailSection>
            <DetailSection title={t('mon.alerts.configDrawer.groupWebhooks')}>
              {renderTable(WEBHOOK_SPECS)}
            </DetailSection>
          </>
        )}
      </div>
    </DetailSheet>
  );
};
