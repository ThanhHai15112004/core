import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminDataHubApi,
  type ImportHistoryItem,
} from '../../services/admin-data-hub.api';
import { DataHubEmptyCard } from './DataHubEmptyCard';
import { ALL_FILTER, JOB_STATUS_OPTIONS, jobStatusTone } from './data-hub-helpers';

export const ImportsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('imports.manage') || hasPermission('users.import');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);
  const [errorsTarget, setErrorsTarget] = useState<ImportHistoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ImportHistoryItem | null>(null);

  const { data: profilesData } = useLiveQuery(['admin', 'data-hub', 'import-profiles'], () =>
    adminDataHubApi.listImportProfiles(),
  );

  const {
    data: historiesData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'data-hub', 'import-histories'], () =>
    adminDataHubApi.listImportHistories({ limit: 100 }),
  );

  const profiles = useMemo(() => profilesData ?? [], [profilesData]);
  const histories = useMemo(() => historiesData ?? [], [historiesData]);

  const kpi = useMemo(() => {
    let completed = 0;
    let failedOrPartial = 0;
    for (const h of histories) {
      if (h.status === 'COMPLETED') completed += 1;
      if (h.status === 'FAILED' || h.status === 'PARTIAL') failedOrPartial += 1;
    }
    return {
      profiles: profiles.length,
      histories: histories.length,
      completed,
      failedOrPartial,
    };
  }, [profiles, histories]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return histories.filter((h) => {
      if (statusFilter !== ALL_FILTER && h.status !== statusFilter) return false;
      if (!q) return true;
      return (
        h.profileCode.toLowerCase().includes(q) ||
        h.fileName.toLowerCase().includes(q) ||
        h.module.toLowerCase().includes(q)
      );
    });
  }, [histories, deferredSearch, statusFilter]);

  const { mutate: runDownloadTemplate, isPending: isDownloading } = useAppMutation({
    mutationFn: (arg: { profileCode: string; format: 'xlsx' | 'csv' }) =>
      adminDataHubApi.downloadImportTemplate(arg.profileCode, arg.format),
    success: false,
    onSuccess: (_res, arg) => {
      toast.success(
        t('admin.dataHub.imports.templateDownloaded', {
          profile: arg.profileCode,
          format: arg.format.toUpperCase(),
        }),
      );
    },
  });

  const { mutate: runDelete, isPending: isDeleting } = useAppMutation({
    mutationFn: (id: number) => adminDataHubApi.deleteImportHistory(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.imports.deletedToast'));
      setDeleteTarget(null);
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.dataHub.imports.kpi.profiles'),
      value: kpi.profiles,
      icon: Layers,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.dataHub.imports.kpi.histories'),
      value: kpi.histories,
      icon: Upload,
      toneClass: 'text-info',
    },
    {
      label: t('admin.dataHub.imports.kpi.completed'),
      value: kpi.completed,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.dataHub.imports.kpi.failedOrPartial'),
      value: kpi.failedOrPartial,
      icon: AlertTriangle,
      toneClass: 'text-warn',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-border bg-surface p-3.5 shadow-xs"
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{card.label}</span>
                <Icon className={`size-4 ${card.toneClass}`} />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">
                {formatNumber(card.value, locale)}
              </div>
            </div>
          );
        })}
      </div>

      <section className="rounded-xl border border-border bg-surface p-3.5">
        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-fg">
          <FileSpreadsheet className="size-3.5 text-primary" />
          <span>{t('admin.dataHub.imports.profilesTitle')}</span>
        </div>

        {profiles.length === 0 ? (
          <p className="text-xs text-muted">{t('admin.dataHub.imports.noProfiles')}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profiles.map((prof) => (
              <div
                key={prof.profileCode}
                className="flex items-center gap-2 rounded-lg border border-border bg-surface-subtle/50 px-2.5 py-1.5 text-xs"
              >
                <span className="font-mono font-semibold text-fg">{prof.profileCode}</span>
                <Badge variant="outline" tone="unknown">
                  {prof.module}
                </Badge>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isDownloading}
                  onClick={() =>
                    runDownloadTemplate({ profileCode: prof.profileCode, format: 'xlsx' })
                  }
                >
                  <Download className="mr-1 size-3" />
                  <span>{'XLSX'}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isDownloading}
                  onClick={() =>
                    runDownloadTemplate({ profileCode: prof.profileCode, format: 'csv' })
                  }
                >
                  <Download className="mr-1 size-3" />
                  <span>{'CSV'}</span>
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.dataHub.common.searchPlaceholder')}
              className="pl-8"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.dataHub.common.allStatuses')}</SelectItem>
              {JOB_STATUS_OPTIONS.filter((s) => s !== 'EXPIRED').map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {t(`admin.dataHub.statuses.${opt}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          <RefreshCw className={`mr-1.5 size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          {t('admin.dataHub.common.refresh')}
        </Button>
      </div>

      {filtered.length === 0 ? (
        <DataHubEmptyCard
          bordered
          icon={<Upload className="size-6 text-muted" />}
          title={t('admin.dataHub.imports.emptyTitle')}
          description={t('admin.dataHub.imports.emptyDescription')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <Table className="w-full table-fixed text-left text-xs">
            <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <TableRow>
                <TableHead className="px-4 py-2.5">{t('admin.dataHub.imports.columns.profileFile')}</TableHead>
                <TableHead className="w-20 px-3 py-2.5">{t('admin.dataHub.imports.columns.format')}</TableHead>
                <TableHead className="w-28 px-3 py-2.5">{t('admin.dataHub.imports.columns.strategy')}</TableHead>
                <TableHead className="w-32 px-3 py-2.5">{t('admin.dataHub.imports.columns.rows')}</TableHead>
                <TableHead className="w-28 px-3 py-2.5">{t('admin.dataHub.imports.columns.status')}</TableHead>
                <TableHead className="w-36 px-3 py-2.5">{t('admin.dataHub.imports.columns.time')}</TableHead>
                <TableHead className="w-24 px-4 py-2.5 text-right">
                  {t('admin.dataHub.imports.columns.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((item) => (
                <TableRow key={item.id} className="transition-colors hover:bg-surface-subtle/40">
                  <TableCell className="overflow-hidden px-4 py-3">
                    <div className="truncate font-semibold text-fg">{item.fileName}</div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
                      {`${item.profileCode} · ${item.module}`}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="outline" tone="unknown">
                      {item.format.toUpperCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 text-[11px] text-muted whitespace-nowrap">
                    {t(`admin.dataHub.strategies.${item.duplicateStrategy}`)}
                  </TableCell>
                  <TableCell className="px-3 py-3 font-mono text-[11px] text-fg whitespace-nowrap">
                    {`${formatNumber(item.totalRows, locale)} / ${formatNumber(
                      item.createdCount + item.updatedCount,
                      locale,
                    )} / ${formatNumber(item.failedCount, locale)}`}
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="soft" tone={jobStatusTone(item.status)}>
                      {t(`admin.dataHub.statuses.${item.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 font-mono text-[11px] text-muted">
                    {formatDateTime(item.startedAt, locale)}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {item.errors.length > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          title={t('admin.dataHub.imports.viewErrors')}
                          aria-label={t('admin.dataHub.imports.viewErrors')}
                          onClick={() => setErrorsTarget(item)}
                        >
                          <AlertTriangle className="size-3.5 text-warn" />
                        </Button>
                      )}
                      {canManage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          title={t('admin.dataHub.common.delete')}
                          aria-label={t('admin.dataHub.common.delete')}
                          onClick={() => setDeleteTarget(item)}
                        >
                          <Trash2 className="size-3.5 text-crit" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={errorsTarget !== null} onOpenChange={(o) => !o && setErrorsTarget(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('admin.dataHub.imports.errorsDialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('admin.dataHub.imports.errorsDialogDesc', {
                file: errorsTarget?.fileName ?? '',
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="max-h-80 space-y-2 overflow-y-auto">
            {(errorsTarget?.errors ?? []).map((err, idx) => (
              <div
                key={`${err.row}-${idx}`}
                className="rounded-lg border border-border bg-surface-subtle/40 p-2.5 text-xs"
              >
                <div className="font-mono font-semibold text-warn">
                  {t('admin.dataHub.imports.rowLabel', {
                    row: formatNumber(err.sheetRowNumber ?? err.row, locale),
                  })}
                  {err.column ? ` · ${err.column}` : ''}
                </div>
                <div className="mt-0.5 text-fg">{err.message}</div>
              </div>
            ))}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setErrorsTarget(null)}>
              {t('admin.dataHub.common.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={t('admin.dataHub.imports.confirmDeleteTitle')}
        description={t('admin.dataHub.imports.confirmDeleteDesc', {
          id: deleteTarget?.id ?? 0,
          file: deleteTarget?.fileName ?? '',
        })}
        confirmLabel={t('admin.dataHub.imports.confirmDeleteBtn')}
        tone="danger"
        loading={isDeleting}
        onConfirm={() => {
          if (deleteTarget) runDelete(deleteTarget.id);
        }}
      />
    </div>
  );
};
