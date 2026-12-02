import React, { useMemo, useState } from 'react';
import { Activity, AlertOctagon, Radio, Search, Zap } from 'lucide-react';
import { useAppMutation, useLiveQuery, useTimeRange } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  ConfirmDialog,
  PageHeader,
  PageTabs,
  PanelState,
  type PageTab,
} from '@core/ui/blocks';
import { OVERVIEW_RANGES } from '../../constants/navigation';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../../services/messaging-ops.api';
import type { MessagingRange } from '../../types/messaging-ops.types';
import { ChannelDetailDrawer } from './ChannelDetailDrawer';
import { ConsumerDetailDrawer } from './ConsumerDetailDrawer';
import { MessageDetailDrawer, type MessageTarget } from './MessageDetailDrawer';
import { MessagingConfigDrawer } from './MessagingConfigDrawer';
import { MessagingDlqRetriesTab } from './MessagingDlqRetriesTab';
import { MessagingDomainEventsTab } from './MessagingDomainEventsTab';
import { MessagingExplorerTab } from './MessagingExplorerTab';
import { MessagingHeaderStrip } from './MessagingHeaderStrip';
import { MessagingOverviewTab } from './MessagingOverviewTab';
import { MessagingReplayDialog, type ReplayTarget } from './MessagingReplayDialog';
import { MessagingTestBrokerDialog } from './MessagingTestBrokerDialog';

type MessagingTabId = 'overview' | 'dlq' | 'messages' | 'domain-events';

export const MessagingPage: React.FC = () => {
  const { t } = useLocale();
  const range = useTimeRange(OVERVIEW_RANGES) as MessagingRange;

  const [activeTab, setActiveTab] = useState<MessagingTabId>('overview');
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [selectedConsumerId, setSelectedConsumerId] = useState<string | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<MessageTarget | null>(null);

  const [configOpen, setConfigOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);

  const [replayState, setReplayState] = useState<{
    target: ReplayTarget | null;
    idempotent: boolean | null;
    replayEnabled: boolean;
  }>({ target: null, idempotent: null, replayEnabled: false });

  const [discardTarget, setDiscardTarget] = useState<ReplayTarget | null>(null);

  const overviewQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.overview(range),
    () => messagingOpsApi.getOverview(range),
  );

  const consumersQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.consumers(range),
    () => messagingOpsApi.getConsumers(range),
    { tier: 'slow' },
  );

  const domainEventsQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.domainEvents,
    messagingOpsApi.getDomainEvents,
    { tier: 'slow' },
  );

  const discardMut = useAppMutation({
    mutationFn: (target: ReplayTarget) =>
      messagingOpsApi.discardDeadLetter(target.id, target.queue),
    invalidate: [MESSAGING_OPS_KEYS.all],
    success: (_res, vars) => t('mon.messaging.dlqTab.discardSuccess', { id: vars.id }),
    error: t('mon.messaging.dlqTab.discardError'),
    onSuccess: () => {
      setDiscardTarget(null);
      setSelectedMessage(null);
    },
  });

  const overview = overviewQuery.data;
  const consumers = consumersQuery.data?.consumers ?? [];
  const dlqCount = overview?.kpis.deadLetter ?? 0;
  const requiredFailures = domainEventsQuery.data?.stats.totalRequiredFailures ?? 0;

  const tabs = useMemo<PageTab<MessagingTabId>[]>(
    () => [
      {
        id: 'overview',
        label: t('mon.messaging.tabs.overview'),
        icon: Activity,
      },
      {
        id: 'dlq',
        label: t('mon.messaging.tabs.dlq'),
        icon: AlertOctagon,
        count: dlqCount > 0 ? dlqCount : undefined,
        countTone: 'crit',
      },
      {
        id: 'messages',
        label: t('mon.messaging.tabs.messages'),
        icon: Search,
      },
      {
        id: 'domain-events',
        label: t('mon.messaging.tabs.domainEvents'),
        icon: Zap,
        count: requiredFailures > 0 ? requiredFailures : undefined,
        countTone: 'crit',
      },
    ],
    [t, dlqCount, requiredFailures],
  );

  if (overviewQuery.isError && !overview) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t('mon.messaging.title')} icon={Radio} />
        <PanelState
          status="error"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <MessagingHeaderStrip
        overview={overview}
        loading={overviewQuery.isPending}
        onTestBroker={() => setTestOpen(true)}
        onOpenConfig={() => setConfigOpen(true)}
      />

      <PageTabs tabs={tabs} value={activeTab} onChange={setActiveTab} className="mb-0" />

      {activeTab === 'overview' && (
        <MessagingOverviewTab
          range={range}
          overview={overview}
          loading={overviewQuery.isPending}
          onJumpToTab={setActiveTab}
          onSelectChannel={setSelectedChannelId}
          onSelectConsumer={setSelectedConsumerId}
        />
      )}

      {activeTab === 'dlq' && (
        <MessagingDlqRetriesTab
          product={overview?.provider.product}
          consumers={consumers}
          onSelectMessage={setSelectedMessage}
          onRequestReplay={(target, idempotent, replayEnabled) =>
            setReplayState({ target, idempotent, replayEnabled })
          }
          onRequestDiscard={setDiscardTarget}
        />
      )}

      {activeTab === 'messages' && (
        <MessagingExplorerTab
          range={range}
          product={overview?.provider.product}
          onSelectMessage={setSelectedMessage}
        />
      )}

      {activeTab === 'domain-events' && <MessagingDomainEventsTab />}

      {/* Slide-over Drawers */}
      <ChannelDetailDrawer
        channelId={selectedChannelId}
        range={range}
        open={Boolean(selectedChannelId)}
        onOpenChange={(o) => {
          if (!o) setSelectedChannelId(null);
        }}
        onSelectConsumer={(consumerName) => setSelectedConsumerId(consumerName)}
        onSelectMessage={(msg) => setSelectedMessage(msg)}
      />

      <ConsumerDetailDrawer
        consumerId={selectedConsumerId}
        range={range}
        open={Boolean(selectedConsumerId)}
        onOpenChange={(o) => {
          if (!o) setSelectedConsumerId(null);
        }}
        onSelectMessage={(msg) => setSelectedMessage(msg)}
      />

      <MessageDetailDrawer
        target={selectedMessage}
        open={Boolean(selectedMessage)}
        onOpenChange={(o) => {
          if (!o) setSelectedMessage(null);
        }}
        onRequestReplay={(target, idempotent, replayEnabled) =>
          setReplayState({ target, idempotent, replayEnabled })
        }
        onRequestDiscard={setDiscardTarget}
      />

      <MessagingConfigDrawer open={configOpen} onOpenChange={setConfigOpen} />

      <MessagingTestBrokerDialog open={testOpen} onOpenChange={setTestOpen} />

      <MessagingReplayDialog
        open={Boolean(replayState.target)}
        onOpenChange={(o) => {
          if (!o) setReplayState({ target: null, idempotent: null, replayEnabled: false });
        }}
        target={replayState.target}
        idempotent={replayState.idempotent}
        replayEnabled={replayState.replayEnabled}
      />

      <ConfirmDialog
        open={Boolean(discardTarget)}
        onOpenChange={(o) => {
          if (!o) setDiscardTarget(null);
        }}
        title={t('mon.messaging.dlqTab.discardTitle', {
          id: discardTarget?.id ?? NO_VALUE,
        })}
        description={t('mon.messaging.dlqTab.discardDesc', {
          queue: discardTarget?.queue ?? NO_VALUE,
        })}
        confirmLabel={t('mon.messaging.dlqTab.discardConfirmBtn')}
        tone="danger"
        typeToConfirm={discardTarget?.id}
        loading={discardMut.isPending}
        onConfirm={() => {
          if (discardTarget) {
            discardMut.mutate(discardTarget);
          }
        }}
      />
    </div>
  );
};
