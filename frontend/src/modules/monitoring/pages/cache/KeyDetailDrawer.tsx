import React, { useState } from 'react';
import { Lock, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  CodeBlock,
  ConfirmDialog,
  CopyButton,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
} from '@core/ui/blocks';
import { CACHE_OPS_KEYS, cacheOpsApi } from '../../services/cache-ops.api';
import type { ValueSample } from '../../types/cache-ops.types';

interface KeyDetailDrawerProps {
  cacheKey: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatSample(sample: ValueSample): string {
  if (sample.kind === 'text') return sample.value;
  try {
    return JSON.stringify(sample.value, null, 2);
  } catch {
    return String(sample.value);
  }
}

export const KeyDetailDrawer: React.FC<KeyDetailDrawerProps> = ({
  cacheKey,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const detailQuery = useLiveQuery(
    CACHE_OPS_KEYS.keyDetail(cacheKey ?? ''),
    () => cacheOpsApi.getKeyDetail(cacheKey!),
    { enabled: open && Boolean(cacheKey), tier: 'live' },
  );

  const deleteMut = useAppMutation({
    mutationFn: (key: string) => cacheOpsApi.deleteKey(key),
    invalidate: [CACHE_OPS_KEYS.all],
    success: t('mon.cache.drawers.keyDetail.deleteSuccess'),
    error: t('mon.cache.drawers.keyDetail.deleteError'),
    onSuccess: () => {
      setConfirmDelete(false);
      onOpenChange(false);
    },
  });

  const detail = detailQuery.data;

  return (
    <>
      <DetailSheet
        open={open}
        onOpenChange={onOpenChange}
        width="lg"
        title={t('mon.cache.drawers.keyDetail.title')}
        subtitle={cacheKey ?? undefined}
        actions={
          detail?.actionsEnabled && (
            <Button
              size="xs"
              variant="destructive-outline"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="size-3.5" />
              <span>{t('mon.cache.drawers.keyDetail.deleteBtn')}</span>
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
        ) : detail ? (
          <div className="flex flex-col gap-5">
            <DetailSection title={t('mon.cache.drawers.keyDetail.metaTitle')}>
              <div className="mb-3 flex items-center gap-2 rounded-xl border border-border bg-panel-2 px-3 py-2 text-xs">
                <span className="text-muted">{t('mon.cache.drawers.keyDetail.fullKey')}</span>
                <span className="min-w-0 flex-1 truncate font-mono text-fg" title={detail.fullKey}>
                  {detail.fullKey}
                </span>
                <CopyButton value={detail.fullKey} />
              </div>

              <KeyValueGrid
                columns={3}
                items={[
                  { label: t('mon.cache.keys.colNamespace'), value: detail.namespace, mono: true },
                  { label: t('mon.cache.namespaces.colType'), value: detail.type, mono: true },
                  { label: t('mon.cache.keys.colBytes'), value: f.bytes(detail.bytes), mono: true },
                  {
                    label: t('mon.cache.keys.colTtl'),
                    value:
                      detail.ttlMs === null
                        ? t('mon.cache.common.persistent')
                        : f.duration(detail.ttlMs),
                    mono: true,
                  },
                  {
                    label: t('mon.cache.drawers.keyDetail.encoding'),
                    value: detail.encoding ?? NO_VALUE,
                    mono: true,
                  },
                  {
                    label: t('mon.cache.drawers.keyDetail.length'),
                    value: detail.length !== null ? f.compact(detail.length) : NO_VALUE,
                    mono: true,
                  },
                ]}
              />
            </DetailSection>

            <DetailSection
              title={t('mon.cache.drawers.keyDetail.valueTitle')}
              actions={
                detail.value.state === 'shown' && (
                  <div className="flex items-center gap-1.5">
                    {detail.value.redacted && (
                      <Badge tone="warn" size="xs">
                        {t('mon.cache.drawers.keyDetail.redactedBadge')}
                      </Badge>
                    )}
                    {detail.value.sample.truncated && (
                      <Badge tone="unknown" size="xs">
                        {t('mon.cache.drawers.keyDetail.truncatedBadge')}
                      </Badge>
                    )}
                  </div>
                )
              }
            >
              {detail.value.state === 'shown' ? (
                <CodeBlock code={formatSample(detail.value.sample)} wrap maxHeight={340} />
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-border border-l-[3px] border-l-warn bg-panel-2 p-3 text-xs text-fg-2">
                  <Lock className="mt-0.5 size-4 shrink-0 text-warn-fg" />
                  <span>
                    {t(
                      detail.value.reason === 'sensitive'
                        ? 'mon.cache.drawers.keyDetail.hiddenSensitive'
                        : detail.value.reason === 'disabled'
                          ? 'mon.cache.drawers.keyDetail.hiddenDisabled'
                          : 'mon.cache.drawers.keyDetail.hiddenUnsupported',
                    )}
                  </span>
                </div>
              )}
            </DetailSection>
          </div>
        ) : null}
      </DetailSheet>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        tone="danger"
        typeToConfirm="DELETE"
        title={t('mon.cache.drawers.keyDetail.deleteTitle')}
        description={t('mon.cache.drawers.keyDetail.deleteDesc')}
        confirmLabel={t('mon.cache.drawers.keyDetail.deleteLabel')}
        loading={deleteMut.isPending}
        onConfirm={() => {
          if (cacheKey) deleteMut.mutate(cacheKey);
        }}
      />
    </>
  );
};
