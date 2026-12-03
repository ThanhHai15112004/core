import React from 'react';
import {
  AlignJustify,
  ArrowUpRight,
  GitBranch,
  Layers,
  Lock,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { Badge, Button } from '@core/ui/primitives';
import { CodeBlock, CopyButton, JsonView, PanelState } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import { dependencyToPageId } from './logs-format';

interface LogEntryExpandedRowProps {
  entryId: string;
  onOpenContext: (entryId: string) => void;
  onInspectErrorGroup: (fingerprint: string) => void;
}

export const LogEntryExpandedRow: React.FC<LogEntryExpandedRowProps> = ({
  entryId,
  onOpenContext,
  onInspectErrorGroup,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const detailQuery = useLiveQuery(
    LOGS_OPS_KEYS.entry(entryId),
    () => logsOpsApi.getEntry(entryId),
    { tier: 'static' },
  );

  if (detailQuery.isPending && !detailQuery.data) {
    return (
      <div className="border-t border-border/60 bg-panel-2/50 px-4 py-3">
        <PanelState status="loading" skeleton="rows" compact />
      </div>
    );
  }

  if (detailQuery.isError && !detailQuery.data) {
    return (
      <div className="border-t border-border/60 bg-panel-2/50 px-4 py-3">
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
          compact
        />
      </div>
    );
  }

  const d = detailQuery.data;
  if (!d) return null;

  const traceTarget = d.links.traceId ?? d.links.correlationId ?? d.links.request?.id ?? null;
  const depPageId = dependencyToPageId(d.links.dependency);

  return (
    <div className="flex flex-col gap-3 border-t border-border/70 bg-panel-2/50 px-4 py-3">
      {/* 1-Click Action Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="xs" variant="secondary" onClick={() => onOpenContext(d.id)}>
          <AlignJustify className="size-3" />
          <span>{t('mon.logs.expand.contextBtn')}</span>
        </Button>

        {traceTarget && (
          <Button
            size="xs"
            variant="secondary"
            onClick={() => navigate('traces', { id: traceTarget })}
          >
            <GitBranch className="size-3" />
            <span>{t('mon.logs.expand.traceBtn')}</span>
          </Button>
        )}

        {d.group && (
          <Button
            size="xs"
            variant="secondary"
            onClick={() => onInspectErrorGroup(d.group!.fingerprint)}
          >
            <Layers className="size-3" />
            <span>{t('mon.logs.expand.errorGroupBtn')}</span>
            <Badge tone="crit" size="xs">
              <span className="font-mono tabular-nums">{d.group.count}</span>
            </Badge>
          </Button>
        )}

        {d.links.job && (
          <Button
            size="xs"
            variant="secondary"
            onClick={() =>
              navigate('jobs', {
                jobId: d.links.job!.id,
                ...(d.links.job!.queue ? { queue: d.links.job!.queue } : {}),
              })
            }
          >
            <span>{t('mon.logs.expand.openJobBtn')}</span>
            <ArrowUpRight className="size-3" />
          </Button>
        )}

        {d.links.execution && (
          <Button
            size="xs"
            variant="secondary"
            onClick={() => navigate('scheduler')}
          >
            <span>{t('mon.logs.expand.openSchedulerBtn')}</span>
            <ArrowUpRight className="size-3" />
          </Button>
        )}

        {d.links.message && (
          <Button
            size="xs"
            variant="secondary"
            onClick={() => navigate('messaging')}
          >
            <span>{t('mon.logs.expand.openMessagingBtn')}</span>
            <ArrowUpRight className="size-3" />
          </Button>
        )}

        {depPageId && d.links.dependency && (
          <Button
            size="xs"
            variant="secondary"
            onClick={() => navigate(depPageId)}
          >
            <span>{t(`mon.logs.expand.dependencyBtn.${d.links.dependency}`)}</span>
            <ArrowUpRight className="size-3" />
          </Button>
        )}
      </div>

      {/* Contextual IDs */}
      <div className="flex flex-wrap items-center gap-2 text-2xs text-muted">
        {d.instance && (
          <Badge size="xs">
            <span className="font-mono">{d.instance}</span>
          </Badge>
        )}
        {d.action && (
          <Badge size="xs">
            <span className="font-mono">{d.action}</span>
          </Badge>
        )}
        {d.correlationId && (
          <span className="inline-flex items-center gap-1 rounded border border-border bg-panel px-1.5 py-0.5 font-mono">
            <span>corr:{d.correlationId}</span>
            <CopyButton value={d.correlationId} size="xs" />
          </span>
        )}
        {d.traceId && (
          <span className="inline-flex items-center gap-1 rounded border border-border bg-panel px-1.5 py-0.5 font-mono">
            <span>trace:{d.traceId}</span>
            <CopyButton value={d.traceId} size="xs" />
          </span>
        )}
        {d.requestId && (
          <span className="inline-flex items-center gap-1 rounded border border-border bg-panel px-1.5 py-0.5 font-mono">
            <span>req:{d.requestId}</span>
            <CopyButton value={d.requestId} size="xs" />
          </span>
        )}
        {d.userId && (
          <span className="rounded border border-border bg-panel px-1.5 py-0.5 font-mono">
            user:{d.userId}
          </span>
        )}
        {d.durationMs !== null && (
          <span className="rounded border border-border bg-panel px-1.5 py-0.5 font-mono">
            {f.duration(d.durationMs)}
          </span>
        )}
      </div>

      {d.detailsHidden && (
        <div className="flex items-center gap-2 rounded-md border border-border bg-panel px-3 py-2 text-xs text-muted">
          <Lock className="size-4 shrink-0" />
          <span>{t('mon.logs.expand.detailsHidden')}</span>
        </div>
      )}

      {d.stack && (
        <div className="flex flex-col gap-1">
          <div className="text-2xs font-semibold uppercase tracking-wide text-crit-fg">
            {t('mon.logs.expand.stackTitle')}
          </div>
          <CodeBlock code={d.stack} wrap maxHeight={220} />
        </div>
      )}

      {d.metadata && Object.keys(d.metadata).length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="text-2xs font-semibold uppercase tracking-wide text-muted">
            {t('mon.logs.expand.metadataTitle')}
          </div>
          <JsonView value={d.metadata} maxHeight={240} />
        </div>
      )}

      {!d.detailsHidden && !d.stack && (!d.metadata || Object.keys(d.metadata).length === 0) && (
        <div className="text-xs text-faint">{t('mon.logs.expand.emptyMetadata')}</div>
      )}
    </div>
  );
};
