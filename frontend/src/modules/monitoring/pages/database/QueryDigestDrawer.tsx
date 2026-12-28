import React from 'react';
import { AlertTriangle } from 'lucide-react';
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
  CodeBlock,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
} from '@core/ui/blocks';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';

interface QueryDigestDrawerProps {
  digestId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const QueryDigestDrawer: React.FC<QueryDigestDrawerProps> = ({
  digestId,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    DATABASE_OPS_KEYS.queryDetail(digestId ?? ''),
    () => databaseOpsApi.getQueryDetail(digestId!),
    { enabled: open && Boolean(digestId), tier: 'slow' },
  );

  const explainQuery = useLiveQuery(
    DATABASE_OPS_KEYS.queryExplain(digestId ?? ''),
    () => databaseOpsApi.getQueryExplain(digestId!),
    { enabled: open && Boolean(digestId), tier: 'slow' },
  );

  const stat = detailQuery.data?.stat;
  const explain = explainQuery.data;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.database.drawers.queryDigest.title')}
      subtitle={digestId ?? undefined}
    >
      {detailQuery.isPending && !stat ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.error && !stat ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : stat ? (
        <div className="flex flex-col gap-5">
          <DetailSection title={t('mon.database.drawers.queryDigest.sqlTitle')}>
            <CodeBlock code={stat.sql} wrap maxHeight={200} />
          </DetailSection>

          <DetailSection title={t('mon.database.drawers.queryDigest.statsTitle')}>
            <KeyValueGrid
              columns={3}
              items={[
                { label: t('mon.database.queries.colCalls'), value: f.compact(stat.calls), mono: true },
                {
                  label: t('mon.database.queries.colAvgMs'),
                  value: stat.timingReliable ? f.duration(stat.avgMs) : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.database.queries.colMaxMs'),
                  value: stat.timingReliable ? f.duration(stat.maxMs) : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.database.queries.colRows'),
                  value: f.compact(stat.rowsExamined),
                  mono: true,
                },
                {
                  label: t('mon.database.queries.noIndexOnly'),
                  value: f.compact(stat.noIndexUsed ?? 0),
                  mono: true,
                },
                {
                  label: t('mon.database.overview.modeErrors'),
                  value: f.compact(stat.errors),
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          <DetailSection title={t('mon.database.drawers.queryDigest.explainTitle')}>
            {explainQuery.isPending && !explain ? (
              <PanelState status="loading" skeleton="rows" />
            ) : explain && !explain.available ? (
              <div className="flex items-start gap-2 rounded-xl border border-border bg-panel-2 p-3 text-xs text-muted">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn-fg" />
                <span>
                  {t('mon.database.drawers.queryDigest.explainUnavailable', {
                    reason: explain.reason ?? NO_VALUE,
                  })}
                </span>
              </div>
            ) : explain?.plan?.steps.length ? (
              <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
                <Table className="w-full text-left text-xs">
                  <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                    <TableRow>
                      <TableHead className="px-3 py-2 font-semibold">
                        {t('mon.database.drawers.queryDigest.colStep')}
                      </TableHead>
                      <TableHead className="px-3 py-2 font-semibold">
                        {t('mon.database.drawers.queryDigest.colAccess')}
                      </TableHead>
                      <TableHead className="px-3 py-2 text-right font-semibold">
                        {t('mon.database.drawers.queryDigest.colRows')}
                      </TableHead>
                      <TableHead className="px-3 py-2 text-right font-semibold">
                        {t('mon.database.drawers.queryDigest.colFlags')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-border/60">
                    {explain.plan.steps.map((step, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="px-3 py-2">
                          <div
                            className="font-mono text-xs font-medium text-fg"
                            style={{ paddingLeft: `${step.depth * 12}px` }}
                          >
                            {`${step.operation}${step.table ? ` (${step.table})` : ''}`}
                          </div>
                          {step.condition && (
                            <div className="truncate font-mono text-2xs text-muted">
                              {step.condition}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="px-3 py-2 font-mono text-2xs text-fg-2">
                          <div>{step.accessType ?? NO_VALUE}</div>
                          {step.key && <div className="text-ok-fg">{step.key}</div>}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right font-mono text-2xs tabular-nums text-fg-2">
                          <div>{step.rows !== null ? f.compact(step.rows) : NO_VALUE}</div>
                          {step.cost !== null && (
                            <div className="text-muted">{f.number(step.cost, 1)}</div>
                          )}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right">
                          <div className="flex flex-wrap justify-end gap-1">
                            {step.flags.map((fl) => (
                              <Badge
                                key={fl}
                                tone={fl === 'full_scan' || fl === 'no_index' ? 'crit' : 'warn'}
                                size="xs"
                                className="font-mono"
                              >
                                {fl}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <PanelState status="empty" compact message={t('mon.database.common.noData')} />
            )}
          </DetailSection>
        </div>
      ) : null}
    </DetailSheet>
  );
};
