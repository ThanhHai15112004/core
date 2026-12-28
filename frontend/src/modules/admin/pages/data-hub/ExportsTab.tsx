import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Link2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
import {
  Badge,
  Button,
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
  type ExportHistoryItem,
} from '../../services/admin-data-hub.api';
import { DataHubEmptyCard } from './DataHubEmptyCard';
import {
  ALL_FILTER,
  EXPORT_FORMAT_OPTIONS,
  FALLBACK_EXPORT_PROFILES,
  JOB_STATUS_OPTIONS,
  jobStatusTone,
} from './data-hub-helpers';

export const ExportsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canExecute = isSuperAdmin || hasPermission('exports.execute') || hasPermission('users.export');
  const canManage = isSuperAdmin || hasPermission('exports.manage') || hasPermission('users.export');

  const [profileCode, setProfileCode] = useState('users');
  const [exportFormat, setExportFormat] = useState<'xlsx' | 'csv' | 'pdf'>('xlsx');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);
  const [deleteTarget, setDeleteTarget] = useState<ExportHistoryItem | null>(null);

  const { data: importProfiles } = useLiveQuery(['admin', 'data-hub', 'import-profiles'], () =>
    adminDataHubApi.listImportProfiles(),
  );

  const {
    data: historiesData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'data-hub', 'export-histories'], () =>
    adminDataHubApi.listExportHistories({ limit: 100 }),
  );

  const profileOptions = useMemo(() => {
    const set = new Set<string>(FALLBACK_EXPORT_PROFILES);
    for (const p of importProfiles ?? []) set.add(p.profileCode);
    return Array.from(set);
  }, [importProfiles]);

  const histories = useMemo(() => historiesData ?? [], [historiesData]);

  const kpi = useMemo(() => {
    let completed = 0;
    let downloadable = 0;
    let expiredOrFailed = 0;
    for (const h of histories) {
      if (h.status === 'COMPLETED') completed += 1;
      if (h.downloadToken && !h.isExpired) downloadable += 1;
      if (h.isExpired || h.status === 'FAILED' || h.status === 'EXPIRED') expiredOrFailed += 1;
    }
    return { total: histories.length, completed, downloadable, expiredOrFailed };
  }, [histories]);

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

  const { mutate: runQuickExport, isPending: isExporting } = useAppMutation({
    mutationFn: () => adminDataHubApi.executeExport(profileCode, exportFormat),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.dataHub.exports.exportedToast', {
          count: formatNumber(res.totalExported, locale),
        }),
      );
      void refetch();
    },
  });

  const { mutate: runPurgeExpired, isPending: isPurging } = useAppMutation({
    mutationFn: () => adminDataHubApi.purgeExpiredExports(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.dataHub.exports.purgedToast', {
          count: formatNumber(res.purgedCount ?? 0, locale),
        }),
      );
      void refetch();
    },
  });

  const { mutate: runDelete, isPending: isDeleting } = useAppMutation({
    mutationFn: (id: number) => adminDataHubApi.deleteExportHistory(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.exports.deletedToast'));
      setDeleteTarget(null);
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.dataHub.exports.kpi.total'),
      value: kpi.total,
      icon: Download,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.dataHub.exports.kpi.completed'),
      value: kpi.completed,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.dataHub.exports.kpi.downloadable'),
      value: kpi.downloadable,
      icon: Link2,
      toneClass: 'text-info',
    },
    {
      label: t('admin.dataHub.exports.kpi.expiredOrFailed'),
      value: kpi.expiredOrFailed,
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

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.dataHub.common.searchPlaceholder')}
              className="pl-8"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.dataHub.common.allStatuses')}</SelectItem>
              {JOB_STATUS_OPTIONS.filter((s) => s !== 'PARTIAL').map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {t(`admin.dataHub.statuses.${opt}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExecute && (
            <>
              <Select value={profileCode} onValueChange={setProfileCode}>
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {profileOptions.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={exportFormat}
                onValueChange={(v) => setExportFormat(v as 'xlsx' | 'csv' | 'pdf')}
              >
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPORT_FORMAT_OPTIONS.map((fmt) => (
                    <SelectItem key={fmt} value={fmt}>
                      {fmt.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                type="button"
                size="sm"
                disabled={isExporting}
                onClick={() => runQuickExport()}
              >
                <Download className="mr-1.5 size-3.5" />
                {isExporting
                  ? t('admin.dataHub.exports.exporting')
                  : t('admin.dataHub.exports.runExport')}
              </Button>
            </>
          )}

          {canManage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPurging}
              onClick={() => runPurgeExpired()}
            >
              <Sparkles className="mr-1.5 size-3.5" />
              {isPurging
                ? t('admin.dataHub.exports.purging')
                : t('admin.dataHub.exports.purgeExpired')}
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <DataHubEmptyCard
          bordered
          icon={<Download className="size-6 text-muted" />}
          title={t('admin.dataHub.exports.emptyTitle')}
          description={t('admin.dataHub.exports.emptyDescription')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <Table className="w-full table-fixed text-left text-xs">
            <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <TableRow>
                <TableHead className="px-4 py-2.5">{t('admin.dataHub.exports.columns.profileFile')}</TableHead>
                <TableHead className="w-24 px-3 py-2.5">{t('admin.dataHub.exports.columns.format')}</TableHead>
                <TableHead className="w-24 px-3 py-2.5">{t('admin.dataHub.exports.columns.rows')}</TableHead>
                <TableHead className="w-40 px-3 py-2.5">{t('admin.dataHub.exports.columns.expiresAt')}</TableHead>
                <TableHead className="w-28 px-3 py-2.5">{t('admin.dataHub.exports.columns.status')}</TableHead>
                <TableHead className="w-24 px-4 py-2.5 text-right">
                  {t('admin.dataHub.exports.columns.actions')}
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
                  <TableCell className="px-3 py-3 font-mono text-fg whitespace-nowrap">
                    {formatNumber(item.totalExported, locale)}
                  </TableCell>
                  <TableCell className="px-3 py-3 font-mono text-[11px] text-muted">
                    {item.expiresAt ? formatDateTime(item.expiresAt, locale) : '—'}
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="soft" tone={jobStatusTone(item.status)}>
                      {t(`admin.dataHub.statuses.${item.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {item.downloadToken && !item.isExpired && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          title={t('admin.dataHub.common.download')}
                          aria-label={t('admin.dataHub.common.download')}
                          onClick={() =>
                            void adminDataHubApi.downloadExportByToken(item.downloadToken ?? '')
                          }
                        >
                          <Download className="size-3.5 text-primary" />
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

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={t('admin.dataHub.exports.confirmDeleteTitle')}
        description={t('admin.dataHub.exports.confirmDeleteDesc', {
          id: deleteTarget?.id ?? 0,
          file: deleteTarget?.fileName ?? '',
        })}
        confirmLabel={t('admin.dataHub.exports.confirmDeleteBtn')}
        tone="danger"
        loading={isDeleting}
        onConfirm={() => {
          if (deleteTarget) runDelete(deleteTarget.id);
        }}
      />
    </div>
  );
};
