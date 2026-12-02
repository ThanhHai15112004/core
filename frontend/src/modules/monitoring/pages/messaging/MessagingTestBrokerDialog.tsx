import React, { useEffect, useRef } from 'react';
import { Activity, CheckCircle2, XCircle } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@core/ui/primitives';
import { PanelState } from '@core/ui/blocks';
import { messagingOpsApi } from '../../services/messaging-ops.api';

interface MessagingTestBrokerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MessagingTestBrokerBody: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useLocale();
  const f = useFormat();
  const ranRef = useRef(false);

  const testMut = useAppMutation({
    mutationFn: () => messagingOpsApi.testBroker(),
    success: false,
  });

  const { mutate } = testMut;
  useEffect(() => {
    if (!ranRef.current) {
      ranRef.current = true;
      mutate();
    }
  }, [mutate]);

  const result = testMut.data;

  return (
    <>
      <DialogBody className="flex flex-col gap-3">
        {testMut.isPending && !result ? (
          <PanelState status="loading" message={t('mon.messaging.testDialog.running')} skeleton="rows" />
        ) : testMut.error && !result ? (
          <PanelState
            status="error"
            error={testMut.error}
            onRetry={() => testMut.mutate()}
          />
        ) : result ? (
          <>
            <div
              className={cn(
                'flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold',
                result.ok
                  ? 'border-ok-border bg-ok-bg text-ok-fg'
                  : 'border-crit-border bg-crit-bg text-crit-fg',
              )}
            >
              <span className="flex items-center gap-2">
                {result.ok ? (
                  <CheckCircle2 className="size-4 shrink-0" />
                ) : (
                  <XCircle className="size-4 shrink-0" />
                )}
                <span>
                  {result.ok
                    ? t('mon.messaging.testDialog.passed', {
                        roundTrip:
                          result.roundTripMs !== null
                            ? f.duration(result.roundTripMs)
                            : NO_VALUE,
                        total: f.duration(result.totalMs),
                      })
                    : t('mon.messaging.testDialog.failed', {
                        step: result.failedStep ?? NO_VALUE,
                      })}
                </span>
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {result.steps.map((s) => (
                <div
                  key={s.step}
                  className="flex flex-col gap-1 rounded-lg border border-border/70 bg-panel-2/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium text-fg">
                      {s.ok ? (
                        <CheckCircle2 className="size-3.5 text-ok-fg" />
                      ) : (
                        <XCircle className="size-3.5 text-crit-fg" />
                      )}
                      <span>{t(`mon.messaging.testDialog.steps.${s.step}`)}</span>
                    </span>
                    <Badge tone={s.ok ? 'ok' : 'crit'} size="xs" className="font-mono">
                      {s.ms !== null ? f.duration(s.ms) : NO_VALUE}
                    </Badge>
                  </div>
                  {s.error && (
                    <div className="font-mono text-2xs text-crit-fg">{s.error}</div>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : null}
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          {t('ui.action.close')}
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={testMut.isPending}
          onClick={() => testMut.mutate()}
        >
          <Activity className="size-3.5" />
          <span>{t('mon.messaging.testDialog.retestBtn')}</span>
        </Button>
      </DialogFooter>
    </>
  );
};

export const MessagingTestBrokerDialog: React.FC<MessagingTestBrokerDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('mon.messaging.testDialog.title')}</DialogTitle>
          <DialogDescription>{t('mon.messaging.testDialog.subtitle')}</DialogDescription>
        </DialogHeader>
        {open && <MessagingTestBrokerBody onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
};
