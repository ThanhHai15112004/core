import React, { useState } from 'react';
import { XCircle } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import {
  CodeBlock,
  ConfirmDialog,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
} from '@core/ui/blocks';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';

interface SessionDetailDrawerProps {
  sessionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const SessionDetailDrawer: React.FC<SessionDetailDrawerProps> = ({
  sessionId,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [confirmMode, setConfirmMode] = useState<'cancel' | 'terminate' | null>(null);

  const detailQuery = useLiveQuery(
    DATABASE_OPS_KEYS.connectionDetail(sessionId ?? ''),
    () => databaseOpsApi.getConnectionDetail(sessionId!),
    { enabled: open && Boolean(sessionId), tier: 'live' },
  );

  const cancelMut = useAppMutation({
    mutationFn: (id: string) => databaseOpsApi.cancelQuery(id),
    invalidate: [DATABASE_OPS_KEYS.connections, DATABASE_OPS_KEYS.liveQueries],
    success: (_d, id) => t('mon.database.queries.cancelSuccess', { id }),
    error: t('mon.database.queries.cancelError'),
    onSuccess: () => {
      setConfirmMode(null);
      onOpenChange(false);
    },
  });

  const terminateMut = useAppMutation({
    mutationFn: (id: string) => databaseOpsApi.terminateConnection(id),
    invalidate: [DATABASE_OPS_KEYS.connections, DATABASE_OPS_KEYS.liveQueries],
    success: (_d, id) => t('mon.database.connections.terminateSuccess', { id }),
    error: t('mon.database.connections.terminateError'),
    onSuccess: () => {
      setConfirmMode(null);
      onOpenChange(false);
    },
  });

  const detail = detailQuery.data;
  const s = detail?.session;

  return (
    <>
      <DetailSheet
        open={open}
        onOpenChange={onOpenChange}
        width="lg"
        title={t('mon.database.drawers.session.title', { id: sessionId ?? '' })}
        status={
          s
            ? {
                tone: s.state === 'blocked' ? 'crit' : toneOf(s.state),
                label: t(`mon.database.status.${s.state}`),
              }
            : undefined
        }
        actions={
          detail?.actionsEnabled &&
          s &&
          !s.isSelf && (
            <div className="flex flex-wrap items-center gap-2">
              {s.state !== 'idle' && (
                <Button
                  size="xs"
                  variant="destructive-outline"
                  onClick={() => setConfirmMode('cancel')}
                >
                  <XCircle className="size-3.5" />
                  <span>{t('mon.database.queries.cancelBtn')}</span>
                </Button>
              )}
              <Button
                size="xs"
                variant="destructive-outline"
                onClick={() => setConfirmMode('terminate')}
              >
                <XCircle className="size-3.5" />
                <span>{t('mon.database.connections.terminateBtn')}</span>
              </Button>
            </div>
          )
        }
      >
        {detailQuery.isPending && !detail ? (
          <PanelState status="loading" skeleton="rows" />
        ) : detailQuery.error && !detail ? (
          <PanelState
            status="error"
            error={detailQuery.error}
            onRetry={() => void detailQuery.refetch()}
          />
        ) : detail && s ? (
          <div className="flex flex-col gap-5">
            <DetailSection title={t('mon.database.drawers.session.metaTitle')}>
              <KeyValueGrid
                columns={2}
                items={[
                  { label: t('mon.database.queries.colRuntime'), value: s.runtime ?? s.program ?? NO_VALUE, mono: true },
                  { label: t('mon.database.connections.colClient'), value: s.client ?? NO_VALUE, mono: true },
                  { label: t('mon.database.queries.colDuration'), value: f.duration(s.queryMs), mono: true },
                  {
                    label: t('mon.database.connections.colTxAge'),
                    value: s.transactionSec !== null ? f.uptime(s.transactionSec) : NO_VALUE,
                    mono: true,
                  },
                ]}
              />
            </DetailSection>

            {s.query && (
              <DetailSection title={t('mon.database.drawers.session.sqlTitle')}>
                <CodeBlock code={s.query} wrap maxHeight={200} />
              </DetailSection>
            )}

            {detail.transaction && (
              <DetailSection title={t('mon.database.drawers.session.txTitle')}>
                <KeyValueGrid
                  columns={2}
                  items={[
                    { label: t('mon.database.connections.colTxId'), value: detail.transaction.id, mono: true },
                    { label: t('mon.database.connections.colTxAge'), value: f.uptime(detail.transaction.ageSec), mono: true },
                    { label: t('mon.database.connections.colLocksHeld'), value: f.compact(detail.transaction.locksHeld), mono: true },
                    { label: t('mon.database.queries.colState'), value: detail.transaction.state, mono: true },
                  ]}
                />
              </DetailSection>
            )}

            {detail.waits.length > 0 && (
              <DetailSection title={t('mon.database.drawers.session.waitsTitle')}>
                <div className="flex flex-col gap-2">
                  {detail.waits.map((w, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-warn-border/60 bg-warn-bg/40 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="crit" size="xs" className="font-mono">
                          {`#${w.blockingSession}`}
                        </Badge>
                        <span className="font-mono text-2xs text-warn-fg">
                          {w.lockMode ?? NO_VALUE}
                        </span>
                      </div>
                      {w.object && (
                        <div className="mt-1 font-mono text-2xs text-fg">{w.object}</div>
                      )}
                    </div>
                  ))}
                </div>
              </DetailSection>
            )}
          </div>
        ) : null}
      </DetailSheet>

      <ConfirmDialog
        open={Boolean(confirmMode)}
        onOpenChange={(o) => {
          if (!o) setConfirmMode(null);
        }}
        tone="danger"
        typeToConfirm={confirmMode === 'terminate' ? 'TERMINATE' : 'CANCEL'}
        title={t(
          confirmMode === 'terminate'
            ? 'mon.database.confirm.terminateTitle'
            : 'mon.database.confirm.cancelTitle',
          { id: sessionId ?? '' },
        )}
        description={t(
          confirmMode === 'terminate'
            ? 'mon.database.confirm.terminateDesc'
            : 'mon.database.confirm.cancelDesc',
        )}
        impact={
          confirmMode === 'terminate' ? [t('mon.database.confirm.terminateImpact')] : undefined
        }
        confirmLabel={t(
          confirmMode === 'terminate'
            ? 'mon.database.confirm.terminateLabel'
            : 'mon.database.confirm.cancelLabel',
        )}
        loading={cancelMut.isPending || terminateMut.isPending}
        onConfirm={() => {
          if (!sessionId) return;
          if (confirmMode === 'terminate') terminateMut.mutate(sessionId);
          else if (confirmMode === 'cancel') cancelMut.mutate(sessionId);
        }}
      />
    </>
  );
};
