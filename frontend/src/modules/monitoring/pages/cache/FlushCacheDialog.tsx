import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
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
  Input,
} from '@core/ui/primitives';
import { KeyValueGrid, PanelState } from '@core/ui/blocks';
import { CACHE_OPS_KEYS, cacheOpsApi } from '../../services/cache-ops.api';

interface FlushCacheDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const FlushCacheDialog: React.FC<FlushCacheDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [confirmText, setConfirmText] = useState('');

  const impactQuery = useLiveQuery(
    CACHE_OPS_KEYS.flushImpact,
    cacheOpsApi.getFlushImpact,
    { tier: 'static', enabled: open },
  );

  const flushMut = useAppMutation({
    mutationFn: cacheOpsApi.flush,
    invalidate: [CACHE_OPS_KEYS.all],
    success: (res) => t('mon.cache.flushDialog.success', { count: res.deleted }),
    error: t('mon.cache.flushDialog.error'),
    onSuccess: () => {
      setConfirmText('');
      onOpenChange(false);
    },
  });

  const impact = impactQuery.data;

  const handleClose = (next: boolean) => {
    if (!next) setConfirmText('');
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('mon.cache.flushDialog.title')}</DialogTitle>
          <DialogDescription>{t('mon.cache.flushDialog.desc')}</DialogDescription>
        </DialogHeader>

        <DialogBody className="flex flex-col gap-3">
          {impactQuery.isPending && !impact ? (
            <PanelState status="loading" skeleton="rows" />
          ) : impactQuery.error && !impact ? (
            <PanelState
              status="error"
              error={impactQuery.error}
              onRetry={() => void impactQuery.refetch()}
            />
          ) : impact ? (
            <>
              <KeyValueGrid
                columns={2}
                items={[
                  {
                    label: t('mon.cache.flushDialog.impactKeys'),
                    value: f.compact(impact.keys),
                    mono: true,
                  },
                  {
                    label: t('mon.cache.flushDialog.impactBytes'),
                    value: f.bytes(impact.bytes),
                    mono: true,
                  },
                ]}
              />

              {impact.truncated && (
                <Badge tone="warn" size="xs">
                  {t('mon.cache.flushDialog.impactTruncated')}
                </Badge>
              )}

              {impact.sessionKeys > 0 && (
                <div className="rounded-xl border border-crit-border border-l-[3px] border-l-crit bg-crit-bg/60 p-3 text-xs text-crit-fg">
                  <div className="flex items-start gap-2 font-semibold">
                    <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                    <span>
                      {t('mon.cache.flushDialog.sessionWarningTitle', {
                        count: f.compact(impact.sessionKeys),
                      })}
                    </span>
                  </div>
                  {impact.sessionNamespaces.length > 0 && (
                    <div className="mt-1.5 font-mono text-2xs">
                      {t('mon.cache.flushDialog.sessionWarningNamespaces', {
                        namespaces: impact.sessionNamespaces.join(', '),
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-1 pt-1">
                <label className="text-xs font-semibold text-crit-fg" htmlFor="cache-flush-confirm">
                  {t('mon.cache.flushDialog.confirmLabel')}
                </label>
                <Input
                  id="cache-flush-confirm"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
            </>
          ) : null}
        </DialogBody>

        <DialogFooter>
          <Button type="button" size="sm" variant="secondary" onClick={() => handleClose(false)}>
            {t('mon.cache.common.cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={!impact || confirmText !== 'FLUSH CACHE' || flushMut.isPending}
            onClick={() => flushMut.mutate()}
          >
            {t('mon.cache.flushDialog.submitBtn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
