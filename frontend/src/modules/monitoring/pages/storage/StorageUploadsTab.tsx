import React, { useMemo, useState } from 'react';
import { Clock, Recycle, UploadCloud, XCircle } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import {
  AvailableView,
  ConfirmDialog,
  DataTable,
  Panel,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import { STORAGE_OPS_KEYS, storageOpsApi } from '../../services/storage-ops.api';
import type { ActiveUploadDto, MultipartUploadDto } from '../../types/storage-ops.types';

interface StorageUploadsTabProps {
  range: string;
  active: boolean;
  driver?: string;
}

export const StorageUploadsTab: React.FC<StorageUploadsTabProps> = ({
  range,
  active,
  driver,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [abortTarget, setAbortTarget] = useState<MultipartUploadDto | null>(null);

  const uploadsQuery = useLiveQuery(
    STORAGE_OPS_KEYS.uploads(range),
    () => storageOpsApi.getUploads(range),
    { tier: 'live', enabled: active },
  );

  const lifecycleQuery = useLiveQuery(
    STORAGE_OPS_KEYS.lifecycle,
    storageOpsApi.getLifecycle,
    { tier: 'slow', enabled: active },
  );

  const abortMut = useAppMutation({
    mutationFn: (target: { key: string; uploadId: string }) =>
      storageOpsApi.abortUpload(target.key, target.uploadId),
    invalidate: [STORAGE_OPS_KEYS.uploads(range), STORAGE_OPS_KEYS.overview(range)],
    success: t('mon.storage.uploads.abortSuccess'),
    error: t('mon.storage.uploads.abortError'),
    onSuccess: () => setAbortTarget(null),
  });

  const abortEnabled = uploadsQuery.data?.abortEnabled ?? false;

  const multipartColumns = useMemo<ColumnDef<MultipartUploadDto>[]>(
    () => [
      {
        id: 'key',
        header: t('mon.storage.overview.colKey'),
        accessorKey: 'key',
        meta: { truncate: true },
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-mono text-xs font-medium text-fg" title={row.original.key}>
                {row.original.key}
              </span>
              {row.original.stale && (
                <Badge tone="crit" size="xs">
                  {t('mon.storage.common.staleBadge')}
                </Badge>
              )}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.uploadId}</div>
          </div>
        ),
      },
      {
        id: 'container',
        header: t('mon.storage.overview.colContainer'),
        accessorKey: 'container',
        meta: { width: '115px', mono: true },
      },
      {
        id: 'parts',
        header: t('mon.storage.uploads.colParts'),
        accessorFn: (r) => r.parts ?? -1,
        meta: { align: 'right', mono: true, width: '78px' },
        cell: ({ row }) => f.compact(row.original.parts),
      },
      {
        id: 'bytes',
        header: t('mon.storage.overview.colSize'),
        accessorFn: (r) => r.uploadedBytes ?? -1,
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => f.bytes(row.original.uploadedBytes),
      },
      {
        id: 'age',
        header: t('mon.storage.uploads.colAge'),
        accessorFn: (r) => r.ageMin ?? -1,
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) =>
          row.original.ageMin !== null ? f.uptime(row.original.ageMin * 60) : NO_VALUE,
      },
      {
        id: 'actions',
        header: t('mon.storage.uploads.colActions'),
        meta: { align: 'right', width: '96px' },
        cell: ({ row }) =>
          abortEnabled ? (
            <Button
              size="xs"
              variant="destructive-outline"
              onClick={() => setAbortTarget(row.original)}
            >
              <XCircle className="size-3.5" />
              <span>{t('mon.storage.uploads.abortBtn')}</span>
            </Button>
          ) : null,
      },
    ],
    [t, f, abortEnabled],
  );

  const activeColumns = useMemo<ColumnDef<ActiveUploadDto>[]>(
    () => [
      {
        id: 'key',
        header: t('mon.storage.overview.colKey'),
        accessorKey: 'key',
        meta: { truncate: true },
        cell: ({ row }) => (
          <span className="block truncate font-mono text-xs text-fg" title={row.original.key}>
            {row.original.key}
          </span>
        ),
      },
      {
        id: 'progress',
        header: t('mon.storage.uploads.colProgress'),
        accessorFn: (r) => r.percent ?? -1,
        meta: { width: '180px' },
        cell: ({ row }) => (
          <UsageBar percent={row.original.percent} tone="info" />
        ),
      },
      {
        id: 'age',
        header: t('mon.storage.uploads.colAge'),
        accessorKey: 'ageSec',
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) => f.uptime(row.original.ageSec),
      },
    ],
    [t, f],
  );

  const staleMin = uploadsQuery.data?.staleUploadMin ?? 60;
  const lc = lifecycleQuery.data;

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Stale Multipart Uploads */}
      <Panel
        title={t('mon.storage.uploads.multipartTitle')}
        icon={<Clock className="size-4 text-warn-fg" />}
        hint={t('mon.storage.uploads.multipartHint', { min: staleMin })}
      >
        <AvailableView
          source={uploadsQuery.data?.multipart}
          product={driver}
          onRetry={() => void uploadsQuery.refetch()}
        >
          {(list) => (
            <DataTable
              data={list}
              columns={multipartColumns}
              getRowId={(r) => r.uploadId}
              rowTone={(r) => (r.stale ? 'crit' : undefined)}
              emptyMessage={t('mon.storage.uploads.multipartEmpty')}
            />
          )}
        </AvailableView>
      </Panel>

      {/* 2. Active Uploads */}
      <Panel
        title={t('mon.storage.uploads.activeTitle')}
        icon={<UploadCloud className="size-4" />}
      >
        <DataTable
          data={uploadsQuery.data?.active ?? []}
          columns={activeColumns}
          getRowId={(r) => r.id}
          emptyMessage={t('mon.storage.uploads.activeEmpty')}
        />
      </Panel>

      {/* 3. Lifecycle Rules & Expiry Estimate */}
      <Panel
        title={t('mon.storage.uploads.lifecycleTitle')}
        icon={<Recycle className="size-4" />}
        actions={
          lc?.lifecycle.available && (
            <div className="flex flex-wrap items-center gap-1.5">
              {lc.lifecycle.data.versioning && (
                <Badge tone="info" size="xs" className="font-mono">
                  {t('mon.storage.uploads.versioningLabel', {
                    state: lc.lifecycle.data.versioning,
                  })}
                </Badge>
              )}
              {lc.lifecycle.data.objectLock !== null && (
                <Badge tone={lc.lifecycle.data.objectLock ? 'warn' : 'unknown'} size="xs">
                  {t('mon.storage.uploads.objectLockLabel', {
                    state: String(lc.lifecycle.data.objectLock),
                  })}
                </Badge>
              )}
            </div>
          )
        }
      >
        <AvailableView
          source={lc?.lifecycle}
          product={driver}
          onRetry={() => void lifecycleQuery.refetch()}
        >
          {(info) => (
            <div className="flex flex-col gap-4">
              {info.rules.length === 0 ? (
                <p className="text-xs text-muted">{t('mon.storage.uploads.lifecycleEmpty')}</p>
              ) : (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {info.rules.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-border bg-panel-2/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-fg">{r.id}</span>
                        <Badge tone={r.status === 'enabled' ? 'ok' : 'unknown'} size="xs">
                          {r.status}
                        </Badge>
                      </div>
                      <div className="mt-1 font-mono text-2xs text-muted">{r.prefix || '*'}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {r.actions.map((act, idx) => (
                          <Badge key={idx} tone="info" size="xs" className="font-mono">
                            {`${act.type}${act.days !== null ? ` (${act.days}d)` : ''}`}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {lc?.estimate && (
                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('mon.storage.uploads.estimateTitle')}
                  </h4>
                  {lc.estimate.length === 0 ? (
                    <p className="text-xs text-muted">{t('mon.storage.uploads.estimateEmpty')}</p>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
                      <Table className="w-full text-left text-xs">
                        <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                          <TableRow>
                            <TableHead className="px-3 py-2 font-semibold">
                              {t('mon.storage.uploads.colRule')}
                            </TableHead>
                            <TableHead className="px-3 py-2 font-semibold">
                              {t('mon.storage.uploads.colPrefix')}
                            </TableHead>
                            <TableHead className="px-3 py-2 text-right font-semibold">
                              {t('mon.storage.uploads.colDays')}
                            </TableHead>
                            <TableHead className="px-3 py-2 text-right font-semibold">
                              {t('mon.storage.uploads.colEstObjects')}
                            </TableHead>
                            <TableHead className="px-3 py-2 text-right font-semibold">
                              {t('mon.storage.uploads.colEstBytes')}
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-border/60">
                          {lc.estimate.map((e) => (
                            <TableRow key={e.rule}>
                              <TableCell className="px-3 py-2 font-mono font-semibold text-fg">
                                {e.rule}
                              </TableCell>
                              <TableCell className="px-3 py-2 font-mono text-2xs text-fg-2">
                                {e.prefix || '*'}
                              </TableCell>
                              <TableCell className="px-3 py-2 text-right font-mono tabular-nums text-fg-2">
                                {e.days}
                              </TableCell>
                              <TableCell className="px-3 py-2 text-right font-mono tabular-nums text-fg">
                                {f.compact(e.objects)}
                              </TableCell>
                              <TableCell className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-warn-fg">
                                {f.bytes(e.bytes)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </AvailableView>
      </Panel>

      <ConfirmDialog
        open={Boolean(abortTarget)}
        onOpenChange={(o) => {
          if (!o) setAbortTarget(null);
        }}
        tone="danger"
        typeToConfirm="ABORT"
        title={t('mon.storage.uploads.abortTitle')}
        description={t('mon.storage.uploads.abortDesc')}
        confirmLabel={t('mon.storage.uploads.abortLabel')}
        loading={abortMut.isPending}
        onConfirm={() => {
          if (abortTarget) {
            abortMut.mutate({ key: abortTarget.key, uploadId: abortTarget.uploadId });
          }
        }}
      />
    </div>
  );
};
