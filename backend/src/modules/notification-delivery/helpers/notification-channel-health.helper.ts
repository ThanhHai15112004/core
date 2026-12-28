import { performance } from 'node:perf_hooks';
import type { ProviderTypeName } from '@packages/kernel/index.js';
import type { NotificationChannelAdapterRegistry } from '../adapters/notification-channel.adapters.js';
import type { NotificationChannelCode } from '../contracts/index.js';

/** Tạo phép kiểm tra sức khỏe cho một kênh; kênh chưa có bộ gửi thì báo DOWN */
export function createChannelHealthProbe(
  adapterRegistry: NotificationChannelAdapterRegistry,
  channel: NotificationChannelCode,
) {
  return async (input: {
    providerId: number;
    providerCode: string;
    providerType: ProviderTypeName;
    driverCode: string;
    domainRefCode: string | null;
    secretRef: string | null;
    config: Record<string, unknown>;
    timeoutMs: number;
  }) => {
    const started = performance.now();
    const adapter = adapterRegistry.getAdapter(channel);
    if (!adapter) {
      return {
        status: 'DOWN' as const,
        latencyMs: Math.round(performance.now() - started),
        errorCode: 'ADAPTER_NOT_FOUND',
        errorMessage: `No notification adapter registered for channel ${channel}`,
        details: { channel },
      };
    }
    if (adapter.checkHealth) {
      return adapter.checkHealth(input);
    }
    return {
      status: 'HEALTHY' as const,
      latencyMs: Math.round(performance.now() - started),
      errorCode: null,
      errorMessage: null,
      details: { channel },
    };
  };
}
