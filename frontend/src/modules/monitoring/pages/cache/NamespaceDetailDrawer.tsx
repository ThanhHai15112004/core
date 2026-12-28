import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  ConfirmDialog,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
} from '@core/ui/blocks';
import { CACHE_OPS_KEYS, cacheOpsApi } from '../../services/cache-ops.api';

interface NamespaceDetailDrawerProps {
  namespaceName: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectKey: (key: string) => void;
}

export const NamespaceDetailDrawer: React.FC<NamespaceDetailDrawerProps> = ({
  namespaceName,
  open,
  onOpenChange,
  onSelectKey,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [confirmClear, setConfirmClear] = useState(false);

  const detailQuery = useLiveQuery(
    CACHE_OPS_KEYS.namespaceDetail(namespaceName ?? ''),
    () => cacheOpsApi.getNamespaceDetail(namespaceName!),
    { enabled: open && Boolean(namespaceName), tier: 'live' },
  );

  const clearMut = useAppMutation({
    mutationFn: (name: string) => cacheOpsApi.clearNamespace(name),
    invalidate: [CACHE_OPS_KEYS.all],
    success: (res, name) =>
      t('mon.cache.namespaces.clearSuccess', { count: res.deleted, name }),
    error: t('mon.cache.namespaces.clearError'),
    onSuccess: () => {
      setConfirmClear(false);
      onOpenChange(false);
    },
  });

  const detail = detailQuery.data;
  const ns = detail?.namespace;

  return (
    <>
      <DetailSheet
        open={open}
        onOpenChange={onOpenChange}
        width="lg"
        title={t('mon.cache.drawers.namespaceDetail.title', { name: namespaceName ?? '' })}
        actions={
          detail?.actionsEnabled &&
          ns && (
            <Button
              size="xs"
              variant="destructive-outline"
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 className="size-3.5" />
              <span>{t('mon.cache.namespaces.clearBtn')}</span>
            </Button>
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
        ) : detail && ns ? (
          <div className="flex flex-col gap-5">
            {(ns.session || ns.sensitive) && (
              <div className="flex flex-wrap gap-2">
                {ns.session && (
                  <Badge tone="warn" size="xs">
                    {t('mon.cache.common.sessionBadge')}
                  </Badge>
                )}
                {ns.sensitive && (
                  <Badge tone="crit" size="xs">
                    {t('mon.cache.common.sensitiveBadge')}
                  </Badge>
                )}
              </div>
            )}

            <DetailSection title={t('mon.cache.drawers.namespaceDetail.statsTitle')}>
              <KeyValueGrid
                columns={3}
                items={[
                  { label: t('mon.cache.namespaces.colKeys'), value: f.compact(ns.keys), mono: true },
                  { label: t('mon.cache.namespaces.colBytes'), value: f.bytes(ns.bytes), mono: true },
                  {
                    label: t('mon.cache.namespaces.colPersistent'),
                    value: f.compact(ns.persistent),
                    mono: true,
                  },
                  {
                    label: t('mon.cache.namespaces.colAvgTtl'),
                    value: ns.avgTtlMs !== null ? f.duration(ns.avgTtlMs) : NO_VALUE,
                    mono: true,
                  },
                  {
                    label: t('mon.cache.namespaces.colExpiring'),
                    value: f.compact(ns.expiringSoon),
                    mono: true,
                  },
                ]}
              />
            </DetailSection>

            <DetailSection title={t('mon.cache.drawers.namespaceDetail.largestKeysTitle')}>
              {detail.largestKeys.length === 0 ? (
                <PanelState
                  status="empty"
                  compact
                  message={t('mon.cache.drawers.namespaceDetail.largestKeysEmpty')}
                />
              ) : (
                <div className="flex flex-col gap-1.5">
                  {detail.largestKeys.map((k) => (
                    <button
                      key={k.key}
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onSelectKey(k.key);
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-panel-2 px-3 py-2 text-left text-xs transition-colors hover:border-border-strong hover:bg-panel"
                    >
                      <span className="truncate font-mono text-fg" title={k.key}>
                        {k.key}
                      </span>
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-warn-fg">
                        {f.bytes(k.bytes)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </DetailSection>
          </div>
        ) : null}
      </DetailSheet>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        tone="danger"
        typeToConfirm={ns?.name}
        title={t('mon.cache.namespaces.clearTitle', { name: ns?.name ?? '' })}
        description={t('mon.cache.namespaces.clearDesc')}
        impact={ns?.session ? [t('mon.cache.namespaces.clearSessionImpact')] : undefined}
        confirmLabel={t('mon.cache.namespaces.clearBtn')}
        loading={clearMut.isPending}
        onConfirm={() => {
          if (ns) clearMut.mutate(ns.name);
        }}
      />
    </>
  );
};
