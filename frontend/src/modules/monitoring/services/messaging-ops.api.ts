import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  ChannelDetailDto,
  ConsumerDetailDto,
  ListMessagesParams,
  MessageDetailDto,
  MessagingBrokerDto,
  MessagingChannelsDto,
  MessagingConfigDto,
  MessagingConsumersDto,
  MessagingDeadLetterDto,
  MessagingDomainEventsDto,
  MessagingErrorsDto,
  MessagingEventDto,
  MessagingMessagesDto,
  MessagingMetric,
  MessagingMetricsDto,
  MessagingOperationDto,
  MessagingOverviewDto,
  MessagingRange,
  MessagingRetriesDto,
  MessagingTestDto,
  RedactedPayloadDto,
} from '../types/messaging-ops.types';

const TEST_BROKER_TIMEOUT_MS = 30_000;

export const MESSAGING_OPS_KEYS = {
  all: ['monitoring', 'messaging'] as const,
  overview: (range: MessagingRange) => ['monitoring', 'messaging', 'overview', range] as const,
  metrics: (range: MessagingRange, metric: MessagingMetric) =>
    ['monitoring', 'messaging', 'metrics', range, metric] as const,
  channels: (range: MessagingRange) => ['monitoring', 'messaging', 'channels', range] as const,
  channelDetail: (id: string, range: MessagingRange) =>
    ['monitoring', 'messaging', 'channel', id, range] as const,
  consumers: (range: MessagingRange) => ['monitoring', 'messaging', 'consumers', range] as const,
  consumerDetail: (id: string, range: MessagingRange) =>
    ['monitoring', 'messaging', 'consumer', id, range] as const,
  messages: (params: ListMessagesParams) => ['monitoring', 'messaging', 'messages', params] as const,
  messageDetail: (id: string, queue: string | null) =>
    ['monitoring', 'messaging', 'message', id, queue ?? ''] as const,
  retries: ['monitoring', 'messaging', 'retries'] as const,
  deadLetter: ['monitoring', 'messaging', 'deadLetter'] as const,
  domainEvents: ['monitoring', 'messaging', 'domainEvents'] as const,
  broker: ['monitoring', 'messaging', 'broker'] as const,
  errors: (range: MessagingRange) => ['monitoring', 'messaging', 'errors', range] as const,
  events: (range: MessagingRange) => ['monitoring', 'messaging', 'events', range] as const,
  operations: ['monitoring', 'messaging', 'operations'] as const,
  config: ['monitoring', 'messaging', 'config'] as const,
};

export const messagingOpsApi = {
  getOverview: (range: MessagingRange) =>
    monitoringFetchApi<MessagingOverviewDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.OVERVIEW(`range=${encodeURIComponent(range)}`),
    ),

  getMetrics: (range: MessagingRange, metric: MessagingMetric) =>
    monitoringFetchApi<MessagingMetricsDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.METRICS(
        `range=${encodeURIComponent(range)}&metric=${encodeURIComponent(metric)}`,
      ),
    ),

  getChannels: (range: MessagingRange) =>
    monitoringFetchApi<MessagingChannelsDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.CHANNELS(`range=${encodeURIComponent(range)}`),
    ),

  getChannelDetail: (id: string, range: MessagingRange) =>
    monitoringFetchApi<ChannelDetailDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.CHANNEL_DETAIL(id, `range=${encodeURIComponent(range)}`),
    ),

  getConsumers: (range: MessagingRange) =>
    monitoringFetchApi<MessagingConsumersDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.CONSUMERS(`range=${encodeURIComponent(range)}`),
    ),

  getConsumerDetail: (id: string, range: MessagingRange) =>
    monitoringFetchApi<ConsumerDetailDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.CONSUMER_DETAIL(id, `range=${encodeURIComponent(range)}`),
    ),

  getMessages: (params: ListMessagesParams = {}) => {
    const qs = new URLSearchParams();
    if (params.queue) qs.set('queue', params.queue);
    if (params.channel) qs.set('channel', params.channel);
    if (params.status) qs.set('status', params.status);
    if (params.producer) qs.set('producer', params.producer);
    if (params.search) qs.set('search', params.search);
    if (params.count) qs.set('count', String(params.count));
    return monitoringFetchApi<MessagingMessagesDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.MESSAGES(qs.toString()),
    );
  },

  getMessageDetail: (id: string, queue?: string | null) => {
    const qs = queue ? `queue=${encodeURIComponent(queue)}` : '';
    return monitoringFetchApi<MessageDetailDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.MESSAGE_DETAIL(id, qs),
    );
  },

  /** Chỉ gọi khi DevOps bấm nút chủ động xem payload — backend sẽ ghi audit log. */
  getMessagePayload: (id: string, queue?: string | null) => {
    const qs = queue ? `queue=${encodeURIComponent(queue)}` : '';
    return monitoringFetchApi<RedactedPayloadDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.MESSAGE_PAYLOAD(id, qs),
    );
  },

  retryMessage: (id: string, queue: string) =>
    monitoringFetchApi<MessagingOperationDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.MESSAGE_RETRY(id),
      {
        method: 'POST',
        body: JSON.stringify({ queue }),
      },
    ),

  getRetries: () =>
    monitoringFetchApi<MessagingRetriesDto>(MONITORING_API_PATHS.OPS.MESSAGING.RETRIES),

  getDeadLetter: () =>
    monitoringFetchApi<MessagingDeadLetterDto>(MONITORING_API_PATHS.OPS.MESSAGING.DEAD_LETTER),

  replayDeadLetter: (id: string, queue: string) =>
    monitoringFetchApi<MessagingOperationDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.DEAD_LETTER_REPLAY(id),
      {
        method: 'POST',
        body: JSON.stringify({ queue, confirm: 'REPLAY' }),
      },
    ),

  discardDeadLetter: (id: string, queue: string) =>
    monitoringFetchApi<MessagingOperationDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.DEAD_LETTER_DISCARD(id),
      {
        method: 'DELETE',
        body: JSON.stringify({ queue, confirm: id }),
      },
    ),

  getBroker: () =>
    monitoringFetchApi<MessagingBrokerDto>(MONITORING_API_PATHS.OPS.MESSAGING.BROKER),

  getErrors: (range: MessagingRange) =>
    monitoringFetchApi<MessagingErrorsDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.ERRORS(`range=${encodeURIComponent(range)}`),
    ),

  getEvents: (range: MessagingRange) =>
    monitoringFetchApi<MessagingEventDto[]>(
      MONITORING_API_PATHS.OPS.MESSAGING.EVENTS(`range=${encodeURIComponent(range)}`),
    ),

  getDomainEvents: () =>
    monitoringFetchApi<MessagingDomainEventsDto>(
      MONITORING_API_PATHS.OPS.MESSAGING.DOMAIN_EVENTS,
    ),

  getOperations: () =>
    monitoringFetchApi<MessagingOperationDto[]>(MONITORING_API_PATHS.OPS.MESSAGING.OPERATIONS),

  getConfig: () =>
    monitoringFetchApi<MessagingConfigDto>(MONITORING_API_PATHS.OPS.MESSAGING.CONFIG),

  testBroker: () =>
    monitoringFetchApi<MessagingTestDto>(MONITORING_API_PATHS.OPS.MESSAGING.TEST, {
      method: 'POST',
      body: JSON.stringify({}),
      timeoutMs: TEST_BROKER_TIMEOUT_MS,
    }),
};
