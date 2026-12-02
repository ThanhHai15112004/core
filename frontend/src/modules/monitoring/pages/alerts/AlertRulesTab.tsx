import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  ListFilter,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import {
  Badge,
  Button,
  Hint,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import {
  ConfirmDialog,
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  type ColumnDef,
} from '@core/ui/blocks';
import { METRICS_OPS_KEYS, metricsOpsApi } from '../../services/metrics-ops.api';
import {
  ALL_ALERT_METRIC_KEYS,
  ALL_ALERT_SEVERITIES,
  type AlertMetricKey,
  type AlertRuleView,
  type AlertSeverity,
} from '../../types/metrics-ops.types';
import {
  formatAlertMetricValue,
  formatSecondsShort,
  OPERATOR_SYMBOL,
  severityTone,
} from './alerts-format';

interface AlertRulesTabProps {
  onCreateRule: () => void;
  onEditRule: (rule: AlertRuleView) => void;
  onTestRule: (rule: AlertRuleView) => void;
}

const PAGE_LIMIT = 20;

export const AlertRulesTab: React.FC<AlertRulesTabProps> = ({
  onCreateRule,
  onEditRule,
  onTestRule,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [severityFilter, setSeverityFilter] = useState<'ALL' | AlertSeverity>('ALL');
  const [enabledFilter, setEnabledFilter] = useState<'ALL' | 'true' | 'false'>('ALL');
  const [metricFilter, setMetricFilter] = useState<'ALL' | AlertMetricKey>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [deletingRule, setDeletingRule] = useState<AlertRuleView | null>(null);
  const deferredSearch = useDeferredValue(search);

  const queryParams = useMemo(
    () => ({
      page,
      limit: PAGE_LIMIT,
      severity: severityFilter === 'ALL' ? undefined : severityFilter,
      isEnabled: enabledFilter === 'ALL' ? undefined : enabledFilter === 'true',
      metricKey: metricFilter === 'ALL' ? undefined : metricFilter,
      search: deferredSearch.trim() || undefined,
    }),
    [page, severityFilter, enabledFilter, metricFilter, deferredSearch],
  );

  const rulesQuery = useLiveQuery(
    METRICS_OPS_KEYS.rules(queryParams),
    () => metricsOpsApi.listRules(queryParams),
    { tier: 'live' },
  );

  const toggleMut = useAppMutation({
    mutationFn: (payload: { id: number; isEnabled: boolean }) =>
      metricsOpsApi.updateRule(payload.id, { isEnabled: payload.isEnabled }),
    invalidate: [METRICS_OPS_KEYS.all],
    success: t('mon.alerts.rulesTab.toggleSuccess'),
    error: t('mon.alerts.rulesTab.toggleError'),
  });

  const deleteMut = useAppMutation({
    mutationFn: (id: number) => metricsOpsApi.deleteRule(id),
    invalidate: [METRICS_OPS_KEYS.all],
    success: t('mon.alerts.rulesTab.deleteSuccess'),
    error: t('mon.alerts.rulesTab.deleteError'),
    onSuccess: () => setDeletingRule(null),
  });

  const rules = rulesQuery.data?.data ?? [];
  const meta = rulesQuery.data?.meta;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const total = meta?.total ?? rules.length;

  const columns = useMemo<ColumnDef<AlertRuleView>[]>(
    () => [
      {
        id: 'enabled',
        header: t('mon.alerts.rulesTab.colEnabled'),
        accessorKey: 'isEnabled',
        meta: { width: '64px' },
        cell: ({ row }) => {
          const rule = row.original;
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Switch
                aria-label={rule.name}
                checked={rule.isEnabled}
                disabled={toggleMut.isPending}
                onCheckedChange={(checked) => toggleMut.mutate({ id: rule.id, isEnabled: checked })}
              />
            </div>
          );
        },
      },
      {
        id: 'rule',
        header: t('mon.alerts.rulesTab.colRule'),
        accessorKey: 'name',
        cell: ({ row }) => {
          const r = row.original;
          const sevTone = severityTone(r.severity);
          return (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={sevTone} size="xs">
                  {t(`mon.alerts.severity.${r.severity}`)}
                </Badge>
                <span className="truncate font-semibold text-fg">{r.name}</span>
                {r.isSystem && (
                  <Badge tone="unknown" size="xs">
                    {t('mon.alerts.common.systemTag')}
                  </Badge>
                )}
              </div>
              <div className="mt-0.5 truncate font-mono text-2xs text-muted">{r.code}</div>
            </div>
          );
        },
      },
      {
        id: 'expression',
        header: t('mon.alerts.rulesTab.colExpression'),
        accessorKey: 'metricKey',
        cell: ({ row }) => {
          const r = row.original;
          const op = OPERATOR_SYMBOL[r.operator];
          const thr = formatAlertMetricValue(r.threshold, r.metricKey, f);
          const win = formatSecondsShort(r.windowSeconds);
          const scopeEntries = r.scope
            ? Object.entries(r.scope).filter(([, v]) => Boolean(v))
            : [];

          return (
            <div className="min-w-0">
              <div className="font-mono text-xs text-fg">
                {`${r.metricKey} ${op} ${thr} · ${win}`}
              </div>
              {scopeEntries.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {scopeEntries.map(([k, v]) => (
                    <Badge key={k} tone="unknown" size="xs" className="font-mono">
                      {`${k}=${v}`}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'channels',
        header: t('mon.alerts.rulesTab.colChannels'),
        meta: { width: '210px' },
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.channels.map((ch) => (
              <Badge key={ch} tone="info" size="xs">
                {t(`mon.alerts.channels.${ch}`)}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        id: 'lastTriggered',
        header: t('mon.alerts.rulesTab.colLastTriggered'),
        accessorFn: (r) => r.lastTriggeredAt ?? '',
        meta: { align: 'right', width: '130px' },
        cell: ({ row }) =>
          row.original.lastTriggeredAt ? (
            <RelativeTime value={row.original.lastTriggeredAt} className="text-xs text-fg-2" />
          ) : (
            <span className="text-xs text-faint">{t('mon.alerts.rulesTab.neverTriggered')}</span>
          ),
      },
      {
        id: 'actions',
        header: t('mon.alerts.rulesTab.colActions'),
        meta: { align: 'right', width: '200px' },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div
              className="flex items-center justify-end gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              <Button size="xs" variant="secondary" onClick={() => onTestRule(r)}>
                <FlaskConical className="size-3.5" />
                <span>{t('mon.alerts.rulesTab.testBtn')}</span>
              </Button>
              <Button size="xs" variant="ghost" onClick={() => onEditRule(r)}>
                <Pencil className="size-3.5" />
                <span>{t('mon.alerts.rulesTab.editBtn')}</span>
              </Button>
              {r.isSystem ? (
                <Hint content={t('mon.alerts.rulesTab.systemDeleteHint')}>
                  <span>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled
                      aria-label={t('mon.alerts.rulesTab.deleteBtn')}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </span>
                </Hint>
              ) : (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setDeletingRule(r)}
                  aria-label={t('mon.alerts.rulesTab.deleteBtn')}
                >
                  <Trash2 className="size-3.5 text-crit-fg" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [t, f, toggleMut, onTestRule, onEditRule],
  );

  return (
    <>
      <Panel
        title={t('mon.alerts.tabs.rules')}
        icon={<ListFilter className="size-4" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="unknown" size="xs" className="tabular-nums">
              {t('mon.alerts.common.pageInfo', {
                page: meta?.page ?? page,
                totalPages,
                total,
              })}
            </Badge>
            <Button size="xs" variant="primary" onClick={onCreateRule}>
              <Plus className="size-3.5" />
              <span>{t('mon.alerts.common.newRule')}</span>
            </Button>
          </div>
        }
      >
        {/* Filters */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border/70 bg-panel-2/60 p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={severityFilter}
              onValueChange={(v) => {
                setSeverityFilter(v as 'ALL' | AlertSeverity);
                setPage(1);
              }}
            >
              <SelectTrigger size="sm" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('mon.alerts.common.all')}</SelectItem>
                {ALL_ALERT_SEVERITIES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`mon.alerts.severity.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={enabledFilter}
              onValueChange={(v) => {
                setEnabledFilter(v as 'ALL' | 'true' | 'false');
                setPage(1);
              }}
            >
              <SelectTrigger size="sm" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('mon.alerts.rulesTab.filterEnabled')}</SelectItem>
                <SelectItem value="true">{t('mon.alerts.rulesTab.enabledOnly')}</SelectItem>
                <SelectItem value="false">{t('mon.alerts.rulesTab.disabledOnly')}</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={metricFilter}
              onValueChange={(v) => {
                setMetricFilter(v as 'ALL' | AlertMetricKey);
                setPage(1);
              }}
            >
              <SelectTrigger size="sm" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('mon.alerts.rulesTab.filterMetric')}</SelectItem>
                {ALL_ALERT_METRIC_KEYS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {t(`mon.alerts.metrics.${m}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder={t('mon.alerts.rulesTab.searchPlaceholder')}
            className="w-60"
          />
        </div>

        {rulesQuery.isPending && !rulesQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : rulesQuery.error && !rulesQuery.data ? (
          <PanelState
            status="error"
            error={rulesQuery.error}
            onRetry={() => void rulesQuery.refetch()}
          />
        ) : (
          <DataTable
            data={rules}
            columns={columns}
            getRowId={(r) => String(r.id)}
            onRowClick={onEditRule}
            emptyMessage={t('mon.alerts.rulesTab.empty')}
          />
        )}

        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-xs">
            <span className="text-muted tabular-nums">
              {t('mon.alerts.common.pageInfo', {
                page: meta?.page ?? page,
                totalPages,
                total,
              })}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                size="xs"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-3.5" />
                <span>{t('mon.alerts.common.prevPage')}</span>
              </Button>
              <Button
                size="xs"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>{t('mon.alerts.common.nextPage')}</span>
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(deletingRule)}
        onOpenChange={(o) => {
          if (!o) setDeletingRule(null);
        }}
        tone="danger"
        title={t('mon.alerts.rulesTab.deleteTitle', { code: deletingRule?.code ?? '' })}
        description={t('mon.alerts.rulesTab.deleteDesc')}
        impact={[t('mon.alerts.rulesTab.deleteImpact1'), t('mon.alerts.rulesTab.deleteImpact2')]}
        confirmLabel={t('mon.alerts.rulesTab.deleteConfirm')}
        loading={deleteMut.isPending}
        onConfirm={() => {
          if (deletingRule) deleteMut.mutate(deletingRule.id);
        }}
      />
    </>
  );
};
