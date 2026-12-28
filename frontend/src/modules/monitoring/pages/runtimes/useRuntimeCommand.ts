import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@core/ui/primitives';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { RUNTIMES_KEYS, runtimesApi } from '../../services/runtimes.api';
import type { RuntimeCommandDto, RuntimeCommandStatus } from '../../types/runtimes.types';

export interface ActiveRuntimeCommand {
  id: string;
  runtimeId: string;
  runtimeName: string;
  action: 'start' | 'stop';
  status: RuntimeCommandStatus;
  message?: string;
}

const POLL_INTERVAL_MS = 1200;
const MAX_POLL_ATTEMPTS = 25;

export function useRuntimeCommand() {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [activeCommand, setActiveCommand] = useState<ActiveRuntimeCommand | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const stopPolling = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopPolling();
    };
  }, [stopPolling]);

  const invalidateRuntimeQueries = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: MONITORING_KEYS.runtimes });
    void queryClient.invalidateQueries({ queryKey: MONITORING_KEYS.overview });
    void queryClient.invalidateQueries({ queryKey: RUNTIMES_KEYS.all });
  }, [queryClient]);

  const finishCommand = useCallback(
    (cmd: ActiveRuntimeCommand, status: 'completed' | 'failed', message?: string) => {
      stopPolling();
      const actionLabel = t(
        cmd.action === 'start' ? 'mon.runtimes.command.actionStart' : 'mon.runtimes.command.actionStop',
      );
      if (status === 'completed') {
        toast.success(t('mon.runtimes.command.completedSuccess', { action: actionLabel, name: cmd.runtimeName }), {
          description: message,
        });
      } else {
        toast.error(t('mon.runtimes.command.failedError', { action: actionLabel, name: cmd.runtimeName }), {
          description: message,
        });
      }
      invalidateRuntimeQueries();
      if (mountedRef.current) {
        setActiveCommand(null);
      }
    },
    [invalidateRuntimeQueries, stopPolling, t],
  );

  const pollCommand = useCallback(
    (cmd: ActiveRuntimeCommand, attempt = 0) => {
      stopPolling();
      timerRef.current = window.setTimeout(async () => {
        if (!mountedRef.current) return;
        try {
          const next = await runtimesApi.getCommand(cmd.id);
          if (!mountedRef.current) return;

          if (next.status === 'completed' || next.status === 'failed') {
            finishCommand(cmd, next.status, next.message);
            return;
          }

          setActiveCommand((prev) =>
            prev && prev.id === cmd.id ? { ...prev, status: next.status, message: next.message } : prev,
          );

          if (attempt + 1 >= MAX_POLL_ATTEMPTS) {
            stopPolling();
            toast.warning(t('mon.runtimes.command.timeoutNotice', { name: cmd.runtimeName }));
            invalidateRuntimeQueries();
            setActiveCommand(null);
            return;
          }

          pollCommand(cmd, attempt + 1);
        } catch {
          if (!mountedRef.current) return;
          if (attempt + 1 >= MAX_POLL_ATTEMPTS) {
            stopPolling();
            toast.warning(t('mon.runtimes.command.timeoutNotice', { name: cmd.runtimeName }));
            setActiveCommand(null);
            return;
          }
          pollCommand(cmd, attempt + 1);
        }
      }, POLL_INTERVAL_MS);
    },
    [finishCommand, invalidateRuntimeQueries, stopPolling, t],
  );

  const handleDispatched = useCallback(
    (runtimeId: string, runtimeName: string, action: 'start' | 'stop', res: RuntimeCommandDto) => {
      const next: ActiveRuntimeCommand = {
        id: res.id,
        runtimeId,
        runtimeName,
        action,
        status: res.status,
        message: res.message,
      };
      if (res.status === 'completed' || res.status === 'failed') {
        finishCommand(next, res.status, res.message);
        return;
      }
      setActiveCommand(next);
      pollCommand(next, 0);
    },
    [finishCommand, pollCommand],
  );

  const startMutation = useAppMutation<{ runtimeId: string; runtimeName: string }, RuntimeCommandDto>({
    mutationFn: ({ runtimeId }) => runtimesApi.startRuntime(runtimeId),
    success: false,
    error: t('mon.runtimes.command.dispatchError'),
    onSuccess: (data, vars) => {
      handleDispatched(vars.runtimeId, vars.runtimeName, 'start', data);
    },
  });

  const stopMutation = useAppMutation<{ runtimeId: string; runtimeName: string }, RuntimeCommandDto>({
    mutationFn: ({ runtimeId }) => runtimesApi.stopRuntime(runtimeId),
    success: false,
    error: t('mon.runtimes.command.dispatchError'),
    onSuccess: (data, vars) => {
      handleDispatched(vars.runtimeId, vars.runtimeName, 'stop', data);
    },
  });

  return {
    activeCommand,
    isDispatching: startMutation.isPending || stopMutation.isPending,
    startRuntime: (runtimeId: string, runtimeName: string) =>
      startMutation.mutate({ runtimeId, runtimeName }),
    stopRuntime: (runtimeId: string, runtimeName: string) =>
      stopMutation.mutateAsync({ runtimeId, runtimeName }),
  };
}
