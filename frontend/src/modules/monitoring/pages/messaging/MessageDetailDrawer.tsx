import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  FileSearch,
  Lock,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  CodeBlock,
  DetailSection,
  DetailSheet,
  JsonView,
  KeyValueGrid,
  PanelState,
  Timeline,
  type TimelineItem,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../../services/messaging-ops.api';
import type { MessageDetailDto, RedactedPayloadDto } from '../../types/messaging-ops.types';
import { idempotencyTone, lifecycleTone, messageStatusTone } from './messaging-format';
import type { ReplayTarget } from './MessagingReplayDialog';

export interface MessageTarget {
  id: string;
  queue?: string | null;
}

interface MessageDetailDrawerProps {
  target: MessageTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestReplay: (target: ReplayTarget, idempotent: boolean | null, replayEnabled: boolean) => void;
  onRequestDiscard: (target: ReplayTarget) => void;
}

const MessageDetailBody: React.FC<{
  target: MessageTarget;
  onOpenChange: (open: boolean) => void;
  onRequestReplay: (target: ReplayTarget, idempotent: boolean | null, replayEnabled: boolean) => void;
  onRequestDiscard: (target: ReplayTarget) => void;
}> = ({ target, onOpenChange, onRequestReplay, onRequestDiscard }) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();
  const [loadedPayload, setLoadedPayload] = useState<RedactedPayloadDto | null>(null);

  const detailQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.messageDetail(target.id, target.queue ?? null),
    () => messagingOpsApi.getMessageDetail(target.id, target.queue ?? null),
  );

  const payloadMut = useAppMutation({
    mutationFn: (d: MessageDetailDto) => messagingOpsApi.getMessagePayload(d.id, d.queue),
    success: false,
    error: t('mon.messaging.drawers.message.payloadError'),
    onSuccess: (res) => setLoadedPayload(res),
  });

  const retryMut = useAppMutation({
    mutationFn: (d: MessageDetailDto) => messagingOpsApi.retryMessage(d.id, d.queue),
    invalidate: [MESSAGING_OPS_KEYS.all],
    success: (_res, vars) => t('mon.messaging.dlqTab.retrySuccess', { id: vars.id }),
    error: t('mon.messaging.dlqTab.retryError'),
  });

  const detail = detailQuery.data;

  const timelineItems = useMemo<TimelineItem[]>(() => {
    if (!detail) return [];
    return detail.lifecycle.map((entry, idx) => {
      const metaParts = [
        entry.consumer,
        entry.runtime,
        entry.attempt !== null ? `#${entry.attempt}` : null,
        entry.ms !== null ? f.duration(entry.ms) : null,
        entry.delayMs !== null ? `+${f.duration(entry.delayMs)}` : null,
      ].filter(Boolean);

      return {
        id: `${entry.at}-${entry.type}-${idx}`,
        tone: lifecycleTone(entry.type),
        time: f.dateTime(entry.at, true),
        title: t(`mon.messaging.lifecycleType.${entry.type}`),
        detail: (
          <div className="flex flex-col gap-0.5">
            {metaParts.length > 0 && (
              <span className="font-mono text-2xs text-muted">{metaParts.join(' · ')}</span>
            )}
            {entry.error && <span className="font-mono text-2xs text-crit-fg">{entry.error}</span>}
          </div>
        ),
      };
    });
  }, [detail, f, t]);

  if (detailQuery.isPending && !detail) {
    return <PanelState status="loading" skeleton="rows" />;
  }

  if (detailQuery.error && !detail) {
    return (
      <PanelState
        status="error"
        error={detailQuery.error}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  if (!detail) return null;

  return (
    <div className="flex flex-col gap-5">
      {/* Contextual Actions */}
      <div className="flex flex-wrap items-center gap-2">
        {detail.malformed && (
          <Badge tone="crit" size="xs">
            <AlertTriangle className="size-3" />
            <span>{t('mon.messaging.drawers.message.malformedBadge')}</span>
          </Badge>
        )}
        {detail.large && (
          <Badge tone="warn" size="xs">
            <span>{t('mon.messaging.drawers.message.largeBadge')}</span>
          </Badge>
        )}
        {detail.status === 'retrying' && (
          <Button
            size="xs"
            variant="default"
            disabled={!detail.settings.retry || retryMut.isPending}
            onClick={() => retryMut.mutate(detail)}
          >
            <RotateCw className="size-3.5" />
            <span>{t('mon.messaging.dlqTab.retryNowBtn')}</span>
          </Button>
        )}
        {detail.status === 'dead_letter' && (
          <>
            <Button
              size="xs"
              variant="default"
              disabled={!detail.settings.replay}
              onClick={() =>
                onRequestReplay(
                  { id: detail.id, queue: detail.queue, channel: detail.channel },
                  detail.idempotent,
                  detail.settings.replay,
                )
              }
            >
              <RotateCcw className="size-3.5" />
              <span>{t('mon.messaging.dlqTab.replayBtn')}</span>
            </Button>
            <Button
              size="xs"
              variant="destructive"
              disabled={!detail.settings.discard}
              onClick={() =>
                onRequestDiscard({ id: detail.id, queue: detail.queue, channel: detail.channel })
              }
            >
              <Trash2 className="size-3.5" />
              <span>{t('mon.messaging.dlqTab.discardBtn')}</span>
            </Button>
          </>
        )}
        {detail.correlationId && (
          <Button
            size="xs"
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
              navigate('logs', { correlationId: detail.correlationId });
            }}
          >
            <FileSearch className="size-3.5" />
            <span>{t('mon.messaging.drawers.message.openLogsBtn')}</span>
          </Button>
        )}
      </div>

      {detail.error && (
        <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 font-mono text-xs text-crit-fg">
          {detail.error}
        </div>
      )}

      <DetailSection title={t('mon.messaging.drawers.message.metadataSection')}>
        <KeyValueGrid
          columns={2}
          items={[
            {
              label: t('mon.messaging.drawers.message.fields.id'),
              value: detail.id,
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.channel'),
              value: detail.channel,
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.queue'),
              value: detail.queue,
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.producer'),
              value: detail.producer ?? NO_VALUE,
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.correlationId'),
              value: detail.correlationId ?? NO_VALUE,
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.attempts'),
              value: `${detail.attempts} / ${detail.maxAttempts}`,
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.size'),
              value: f.bytes(detail.size),
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.waitMs'),
              value: f.duration(detail.waitMs),
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.durationMs'),
              value: f.duration(detail.durationMs),
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.backoff'),
              value: detail.backoff
                ? `${detail.backoff.type} (${f.duration(detail.backoff.delayMs)})`
                : NO_VALUE,
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.consumers'),
              value: detail.consumers.length > 0 ? detail.consumers.join(', ') : NO_VALUE,
              mono: true,
            },
            {
              label: t('mon.messaging.drawers.message.fields.idempotent'),
              value: (
                <Badge tone={idempotencyTone(detail.idempotent)} size="xs">
                  {t(
                    `mon.messaging.idempotency.${
                      detail.idempotent === null ? 'unknown' : String(detail.idempotent)
                    }`,
                  )}
                </Badge>
              ),
            },
          ]}
        />
      </DetailSection>

      <DetailSection title={t('mon.messaging.drawers.message.lifecycleSection')}>
        <Timeline items={timelineItems} />
      </DetailSection>

      {detail.stacktrace.length > 0 && (
        <DetailSection title={t('mon.messaging.drawers.message.stacktraceSection')}>
          <CodeBlock code={detail.stacktrace.join('\n')} copy wrap />
        </DetailSection>
      )}

      {/* Audited Redacted Payload — ONLY loaded when DevOps clicks explicitly */}
      <DetailSection title={t('mon.messaging.drawers.message.payloadSection')}>
        {!detail.settings.payload ? (
          <div className="flex items-start gap-2 rounded-lg border border-border bg-panel-2 px-3 py-2.5 text-xs text-muted">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <span>{t('mon.messaging.drawers.message.payloadLockedNotice')}</span>
          </div>
        ) : loadedPayload ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <Badge tone={loadedPayload.redacted ? 'warn' : 'ok'} size="xs">
                {loadedPayload.redacted
                  ? t('mon.messaging.drawers.message.payloadRedactedBadge')
                  : t('mon.messaging.drawers.message.payloadRawBadge')}
              </Badge>
              <span className="font-mono text-2xs text-muted">
                {f.bytes(loadedPayload.size)}
              </span>
            </div>
            <JsonView value={loadedPayload.payload} />
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel-2/60 p-3.5">
            <p className="text-xs text-muted">
              {t('mon.messaging.drawers.message.payloadAuditNotice')}
            </p>
            <div>
              <Button
                size="sm"
                variant="secondary"
                disabled={payloadMut.isPending}
                onClick={() => payloadMut.mutate(detail)}
              >
                <Eye className="size-3.5" />
                <span>
                  {payloadMut.isPending
                    ? t('mon.messaging.drawers.message.loadingPayloadBtn')
                    : t('mon.messaging.drawers.message.loadPayloadBtn')}
                </span>
              </Button>
            </div>
          </div>
        )}
      </DetailSection>
    </div>
  );
};

export const MessageDetailDrawer: React.FC<MessageDetailDrawerProps> = ({
  target,
  open,
  onOpenChange,
  onRequestReplay,
  onRequestDiscard,
}) => {
  const { t } = useLocale();
  const detailQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.messageDetail(target?.id ?? '', target?.queue ?? null),
    () => messagingOpsApi.getMessageDetail(target!.id, target?.queue ?? null),
    { enabled: Boolean(open && target) },
  );
  const status = detailQuery.data?.status;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      title={target ? t('mon.messaging.drawers.message.title', { id: target.id }) : NO_VALUE}
      status={
        status
          ? {
              tone: messageStatusTone(status),
              label: t(`mon.messaging.messageStatus.${status}`),
            }
          : undefined
      }
      width="xl"
    >
      {open && target && (
        <MessageDetailBody
          key={`${target.id}-${target.queue ?? ''}`}
          target={target}
          onOpenChange={onOpenChange}
          onRequestReplay={onRequestReplay}
          onRequestDiscard={onRequestDiscard}
        />
      )}
    </DetailSheet>
  );
};
