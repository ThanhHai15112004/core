import React, { useState } from 'react';
import { Download, Eye, Link2, Lock, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Hint,
  Input,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import {
  CodeBlock,
  ConfirmDialog,
  CopyButton,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
  RelativeTime,
} from '@core/ui/blocks';
import { STORAGE_OPS_KEYS, storageOpsApi } from '../../services/storage-ops.api';
import type { ObjectDetailDto } from '../../types/storage-ops.types';

interface ObjectDetailDrawerProps {
  objectKey: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ObjectDetailBody: React.FC<{
  objectKey: string;
  detail: ObjectDetailDto;
  onClosed: () => void;
}> = ({ objectKey, detail, onClosed }) => {
  const { t } = useLocale();
  const f = useFormat();

  const [ttlSec, setTtlSec] = useState(String(Math.min(3600, detail.settings.signedUrlMaxSec || 3600)));
  const [deleteVersionId, setDeleteVersionId] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const previewMut = useAppMutation({
    mutationFn: () => storageOpsApi.previewObject(objectKey),
    success: false,
    error: t('mon.storage.drawers.objectDetail.previewError'),
  });

  const downloadMut = useAppMutation({
    mutationFn: () => storageOpsApi.downloadObject(objectKey),
    success: t('mon.storage.drawers.objectDetail.downloadSuccess'),
    error: t('mon.storage.drawers.objectDetail.downloadError'),
  });

  const signedUrlMut = useAppMutation({
    mutationFn: (sec: number) => storageOpsApi.createSignedUrl(objectKey, sec),
    success: t('mon.storage.drawers.objectDetail.signedUrlSuccess'),
    error: t('mon.storage.drawers.objectDetail.signedUrlError'),
  });

  const deleteMut = useAppMutation({
    mutationFn: (versionId?: string | null) => storageOpsApi.deleteObject(objectKey, versionId),
    invalidate: [STORAGE_OPS_KEYS.all],
    success: t('mon.storage.drawers.objectDetail.deleteSuccess'),
    error: t('mon.storage.drawers.objectDetail.deleteError'),
    onSuccess: () => {
      setDeleteOpen(false);
      setDeleteVersionId(null);
      onClosed();
    },
  });

  const retentionLocked = Boolean(
    detail.retention?.active || detail.retention?.legalHold,
  );
  const canPreview =
    detail.settings.preview && detail.previewable && !detail.sensitive;
  const previewDisabledHint = !detail.settings.preview
    ? t('mon.storage.drawers.objectDetail.disabledEnvHint')
    : detail.sensitive
      ? t('mon.storage.drawers.objectDetail.sensitivePreviewHint')
      : !detail.previewable
        ? t('mon.storage.drawers.objectDetail.unsupportedPreviewHint')
        : undefined;

  const canDownload = detail.settings.download;
  const canSignedUrl = detail.settings.signedUrl;
  const canDelete = detail.settings.delete && !retentionLocked;
  const deleteDisabledHint = !detail.settings.delete
    ? t('mon.storage.drawers.objectDetail.disabledEnvHint')
    : retentionLocked
      ? t('mon.storage.drawers.objectDetail.retentionLockHint')
      : undefined;

  const preview = previewMut.data;
  const signed = signedUrlMut.data;

  const openDeleteDialog = (versionId: string | null) => {
    setDeleteVersionId(versionId);
    setDeleteOpen(true);
  };

  return (
    <>
      <div className="flex flex-col gap-5">
        {/* Key Copy Box & Flags */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-panel-2 px-3 py-2 text-xs">
          <span className="min-w-0 flex-1 truncate font-mono font-semibold text-fg" title={detail.key}>
            {detail.key}
          </span>
          <CopyButton value={detail.key} />
          {detail.large && (
            <Badge tone="warn" size="xs">
              {t('mon.storage.common.largeBadge')}
            </Badge>
          )}
          {detail.sensitive && (
            <Badge tone="crit" size="xs">
              {t('mon.storage.common.sensitiveBadge')}
            </Badge>
          )}
        </div>

        {/* Retention / Legal Hold Banner */}
        {retentionLocked && (
          <div className="flex items-start gap-2.5 rounded-xl border border-warn-border/70 border-l-[3px] border-l-warn bg-warn-bg/50 p-3 text-xs font-medium text-warn-fg">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <span>
              {t('mon.storage.drawers.objectDetail.retentionBanner', {
                mode: detail.retention?.mode ?? 'LEGAL_HOLD',
              })}
            </span>
          </div>
        )}

        {/* 4 Guarded Actions */}
        <DetailSection title={t('mon.storage.drawers.objectDetail.actionsTitle')}>
          <div className="flex flex-wrap items-center gap-2">
            {previewDisabledHint ? (
              <Hint content={previewDisabledHint}>
                <span>
                  <Button size="xs" variant="secondary" disabled>
                    <Eye className="size-3.5" />
                    <span>{t('mon.storage.drawers.objectDetail.previewBtn')}</span>
                  </Button>
                </span>
              </Hint>
            ) : (
              <Button
                size="xs"
                variant="secondary"
                disabled={previewMut.isPending}
                onClick={() => previewMut.mutate()}
              >
                <Eye className="size-3.5" />
                <span>{t('mon.storage.drawers.objectDetail.previewBtn')}</span>
              </Button>
            )}

            {!canDownload ? (
              <Hint content={t('mon.storage.drawers.objectDetail.disabledEnvHint')}>
                <span>
                  <Button size="xs" variant="secondary" disabled>
                    <Download className="size-3.5" />
                    <span>{t('mon.storage.drawers.objectDetail.downloadBtn')}</span>
                  </Button>
                </span>
              </Hint>
            ) : (
              <Button
                size="xs"
                variant="secondary"
                disabled={downloadMut.isPending}
                onClick={() => downloadMut.mutate()}
              >
                <Download className="size-3.5" />
                <span>{t('mon.storage.drawers.objectDetail.downloadBtn')}</span>
              </Button>
            )}

            {deleteDisabledHint ? (
              <Hint content={deleteDisabledHint}>
                <span>
                  <Button size="xs" variant="destructive-outline" disabled>
                    <Trash2 className="size-3.5" />
                    <span>{t('mon.storage.drawers.objectDetail.deleteBtn')}</span>
                  </Button>
                </span>
              </Hint>
            ) : (
              <Button
                size="xs"
                variant="destructive-outline"
                onClick={() => openDeleteDialog(null)}
              >
                <Trash2 className="size-3.5" />
                <span>{t('mon.storage.drawers.objectDetail.deleteBtn')}</span>
              </Button>
            )}
          </div>

          {/* Signed URL Generator */}
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-panel-2/60 p-2.5">
            <span className="text-2xs font-medium text-muted">
              {t('mon.storage.drawers.objectDetail.ttlLabel')}
            </span>
            <Input
              type="number"
              min={60}
              max={detail.settings.signedUrlMaxSec || 604800}
              value={ttlSec}
              disabled={!canSignedUrl}
              onChange={(e) => setTtlSec(e.target.value)}
              className="h-7 w-24 font-mono text-xs tabular-nums"
            />
            {!canSignedUrl ? (
              <Hint content={t('mon.storage.drawers.objectDetail.disabledEnvHint')}>
                <span>
                  <Button size="xs" variant="default" disabled>
                    <Link2 className="size-3.5" />
                    <span>{t('mon.storage.drawers.objectDetail.signedUrlBtn')}</span>
                  </Button>
                </span>
              </Hint>
            ) : (
              <Button
                size="xs"
                variant="default"
                disabled={signedUrlMut.isPending}
                onClick={() => signedUrlMut.mutate(Number(ttlSec) || 3600)}
              >
                <Link2 className="size-3.5" />
                <span>{t('mon.storage.drawers.objectDetail.signedUrlBtn')}</span>
              </Button>
            )}
          </div>

          {signed && (
            <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-ok-border/60 bg-ok-bg/40 px-3 py-2 text-xs">
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-fg" title={signed.url}>
                  {signed.url}
                </div>
                <div className="mt-0.5 text-2xs text-muted">
                  {t('mon.storage.drawers.objectDetail.expiresAt', {
                    time: f.dateTime(signed.expiresAt, true),
                  })}
                </div>
              </div>
              <CopyButton value={signed.url} />
            </div>
          )}
        </DetailSection>

        {/* Preview Content */}
        {preview && canPreview && (
          <DetailSection title={t('mon.storage.drawers.objectDetail.previewTitle')}>
            {preview.kind === 'image' ? (
              <div className="overflow-hidden rounded-xl border border-border bg-panel-2 p-2">
                <img
                  src={`data:${preview.contentType};base64,${preview.base64}`}
                  alt={detail.key}
                  className="mx-auto max-h-72 rounded-lg object-contain"
                />
              </div>
            ) : (
              <CodeBlock code={preview.text} wrap maxHeight={280} />
            )}
          </DetailSection>
        )}

        {/* Metadata */}
        <DetailSection title={t('mon.storage.drawers.objectDetail.metaTitle')}>
          <KeyValueGrid
            columns={2}
            items={[
              { label: t('mon.storage.overview.colContainer'), value: detail.container, mono: true },
              {
                label: t('mon.storage.overview.colKind'),
                value: t(`mon.storage.kinds.${detail.kind}`),
              },
              { label: t('mon.storage.overview.colSize'), value: f.bytes(detail.size), mono: true },
              {
                label: t('mon.storage.drawers.objectDetail.contentType'),
                value: detail.contentType ?? NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.storage.drawers.objectDetail.etag'),
                value: detail.etag ?? NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.storage.drawers.objectDetail.storageClass'),
                value: detail.storageClass ?? NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.storage.overview.colModified'),
                value: detail.lastModified ? f.dateTime(detail.lastModified, true) : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.storage.drawers.objectDetail.createdAt'),
                value: detail.createdAt ? f.dateTime(detail.createdAt, true) : NO_VALUE,
                mono: true,
              },
            ]}
          />
        </DetailSection>

        {/* S3 Versions */}
        <DetailSection title={t('mon.storage.drawers.objectDetail.versionsTitle')}>
          {!detail.versions?.length ? (
            <PanelState
              status="empty"
              compact
              message={t('mon.storage.drawers.objectDetail.versionsEmpty')}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
              <Table className="w-full text-left text-xs">
                <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                  <TableRow>
                    <TableHead className="px-3 py-2 font-semibold">
                      {t('mon.storage.drawers.objectDetail.colVersionId')}
                    </TableHead>
                    <TableHead className="px-3 py-2 font-semibold">
                      {t('mon.storage.drawers.objectDetail.colState')}
                    </TableHead>
                    <TableHead className="px-3 py-2 text-right font-semibold">
                      {t('mon.storage.overview.colSize')}
                    </TableHead>
                    <TableHead className="px-3 py-2 text-right font-semibold">
                      {t('mon.storage.uploads.colActions')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/60">
                  {detail.versions.map((v) => (
                    <TableRow key={v.versionId}>
                      <TableCell className="max-w-[160px] truncate px-3 py-2 font-mono text-fg">
                        <div>{v.versionId}</div>
                        {v.lastModified && (
                          <RelativeTime value={v.lastModified} className="text-2xs text-faint" />
                        )}
                      </TableCell>
                      <TableCell className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {v.isLatest && (
                            <Badge tone="ok" size="xs">
                              {t('mon.storage.drawers.objectDetail.isLatest')}
                            </Badge>
                          )}
                          {v.deleteMarker && (
                            <Badge tone="crit" size="xs">
                              {t('mon.storage.drawers.objectDetail.deleteMarker')}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right font-mono tabular-nums text-fg-2">
                        {f.bytes(v.size)}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right">
                        {canDelete && (
                          <Button
                            size="xs"
                            variant="destructive-outline"
                            onClick={() => openDeleteDialog(v.versionId)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DetailSection>
      </div>

      {/* Delete Confirm Dialog (DELETE for current, exact key for versionId) */}
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        tone="danger"
        typeToConfirm={deleteVersionId ? detail.key : 'DELETE'}
        title={t(
          deleteVersionId
            ? 'mon.storage.drawers.objectDetail.deleteVersionTitle'
            : 'mon.storage.drawers.objectDetail.deleteCurrentTitle',
        )}
        description={t(
          deleteVersionId
            ? 'mon.storage.drawers.objectDetail.deleteVersionDesc'
            : 'mon.storage.drawers.objectDetail.deleteCurrentDesc',
        )}
        confirmLabel={t('mon.storage.drawers.objectDetail.deleteConfirmBtn')}
        loading={deleteMut.isPending}
        onConfirm={() => deleteMut.mutate(deleteVersionId)}
      />
    </>
  );
};

export const ObjectDetailDrawer: React.FC<ObjectDetailDrawerProps> = ({
  objectKey,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();

  const detailQuery = useLiveQuery(
    STORAGE_OPS_KEYS.objectDetail(objectKey ?? ''),
    () => storageOpsApi.getObjectDetail(objectKey!),
    { enabled: open && Boolean(objectKey), tier: 'live' },
  );

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.storage.drawers.objectDetail.title')}
      subtitle={objectKey ?? undefined}
    >
      {detailQuery.isPending && !detailQuery.data ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.error && !detailQuery.data ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detailQuery.data && objectKey ? (
        <ObjectDetailBody
          key={objectKey}
          objectKey={objectKey}
          detail={detailQuery.data}
          onClosed={() => onOpenChange(false)}
        />
      ) : null}
    </DetailSheet>
  );
};
