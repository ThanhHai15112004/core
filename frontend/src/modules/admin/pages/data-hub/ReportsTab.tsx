import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  Download,
  History,
  Play,
  Plus,
  Power,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
import {
  Badge,
  Button,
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
  type ReportDefinitionItem,
  type ReportHistoryItem,
  type ReportScheduleItem,
} from '../../services/admin-data-hub.api';
import { DataHubEmptyCard } from './DataHubEmptyCard';
import { CreateReportScheduleDialog, RunReportDialog } from './ReportsDialogs';
import { dataSourceTone, jobStatusTone } from './data-hub-helpers';

type ReportsView = 'catalog' | 'schedules' | 'histories';

export const ReportsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canExecute = isSuperAdmin || hasPermission('reports.execute') || hasPermission('users.export');
  const canSchedule = isSuperAdmin || hasPermission('reports.schedule') || hasPermission('users.export');
  const canManage = isSuperAdmin || hasPermission('reports.manage') || hasPermission('users.export');

  const [view, setView] = useState<ReportsView>('catalog');
  const [runTarget, setRunTarget] = useState<ReportDefinitionItem | null>(null);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [deleteScheduleTarget, setDeleteScheduleTarget] = useState<ReportScheduleItem | null>(null);
  const [deleteHistoryTarget, setDeleteHistoryTarget] = useState<ReportHistoryItem | null>(null);

  const { data: reportsData, refetch: refetchReports } = useLiveQuery(
    ['admin', 'data-hub', 'reports'],
    () => adminDataHubApi.listReports(),
  );
  const { data: schedulesData, refetch: refetchSchedules } = useLiveQuery(
    ['admin', 'data-hub', 'report-schedules'],
    () => adminDataHubApi.listReportSchedules(),
  );
  const { data: historiesData, isFetching, refetch: refetchHistories } = useLiveQuery(
    ['admin', 'data-hub', 'report-histories'],
    () => adminDataHubApi.listReportHistories(),
  );

  const reports = useMemo(() => reportsData ?? [], [reportsData]);
  const schedules = useMemo(() => schedulesData ?? [], [schedulesData]);
  const histories = useMemo(() => historiesData ?? [], [historiesData]);

  const kpi = useMemo(() => {
    const activeSchedules = schedules.filter((s) => s.isActive).length;
    const cacheHits = histories.filter((h) => h.cacheHit).length;
    return {
      definitions: reports.length,
      activeSchedules,
      histories: histories.length,
      cacheHits,
    };
  }, [reports, schedules, histories]);

  const refreshAll = () => {
    void refetchReports();
    void refetchSchedules();
    void refetchHistories();
  };

  const { mutate: runToggleSchedule } = useAppMutation({
    mutationFn: (arg: { id: number; isActive: boolean }) =>
      adminDataHubApi.toggleReportSchedule(arg.id, arg.isActive),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.reports.toast.scheduleUpdated'));
      void refetchSchedules();
    },
  });

  const { mutate: runDeleteSchedule, isPending: isDeletingSchedule } = useAppMutation({
    mutationFn: (id: number) => adminDataHubApi.deleteReportSchedule(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.reports.toast.scheduleDeleted'));
      setDeleteScheduleTarget(null);
      void refetchSchedules();
    },
  });

  const { mutate: runTriggerDue, isPending: isTriggering } = useAppMutation({
    mutationFn: () => adminDataHubApi.triggerDueReportSchedules(),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.reports.toast.dueTriggered'));
      refreshAll();
    },
  });

  const { mutate: runDeleteHistory, isPending: isDeletingHistory } = useAppMutation({
    mutationFn: (id: number) => adminDataHubApi.deleteReportHistory(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.reports.toast.historyDeleted'));
      setDeleteHistoryTarget(null);
      void refetchHistories();
    },
  });

  const kpiCards = [
    {
      label: t('admin.dataHub.reports.kpi.definitions'),
      value: kpi.definitions,
      icon: BarChart3,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.dataHub.reports.kpi.activeSchedules'),
      value: kpi.activeSchedules,
      icon: CalendarClock,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.dataHub.reports.kpi.histories'),
      value: kpi.histories,
      icon: History,
      toneClass: 'text-info',
    },
    {
      label: t('admin.dataHub.reports.kpi.cacheHits'),
      value: kpi.cacheHits,
      icon: Zap,
      toneClass: 'text-warn',
    },
  ];

  const views: ReadonlyArray<{ id: ReportsView; label: string }> = [
    { id: 'catalog', label: t('admin.dataHub.reports.views.catalog') },
    {
      id: 'schedules',
      label: t('admin.dataHub.reports.views.schedules', {
        count: formatNumber(schedules.length, locale),
      }),
    },
    {
      id: 'histories',
      label: t('admin.dataHub.reports.views.histories', {
        count: formatNumber(histories.length, locale),
      }),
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
        <div className="flex items-center gap-1 rounded-lg bg-surface-subtle p-1 text-xs">
          {views.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setView(v.id)}
              className={cn(
                'rounded-md px-3 py-1 font-medium transition-colors',
                view === v.id ? 'bg-surface text-fg shadow-xs' : 'text-muted hover:text-fg',
              )}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={refreshAll}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            {t('admin.dataHub.common.refresh')}
          </Button>

          {canSchedule && view === 'schedules' && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isTriggering}
                onClick={() => runTriggerDue()}
              >
                <Zap className="mr-1.5 size-3.5" />
                {isTriggering
                  ? t('admin.dataHub.reports.triggering')
                  : t('admin.dataHub.reports.triggerDue')}
              </Button>
              <Button type="button" size="sm" onClick={() => setScheduleDialogOpen(true)}>
                <Plus className="mr-1.5 size-3.5" />
                {t('admin.dataHub.reports.createSchedule')}
              </Button>
            </>
          )}
        </div>
      </div>

      {view === 'catalog' && (
        reports.length === 0 ? (
          <DataHubEmptyCard
            bordered
            icon={<BarChart3 className="size-6 text-muted" />}
            title={t('admin.dataHub.reports.emptyCatalog')}
            description={t('admin.dataHub.reports.emptyCatalog')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {reports.map((rep) => (
              <div
                key={rep.code}
                className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-fg">{rep.name}</h3>
                      <div className="truncate font-mono text-[11px] text-muted">{rep.code}</div>
                    </div>
                    <Badge variant="soft" tone="info">
                      {t(`admin.dataHub.reports.categories.${rep.category}`)}
                    </Badge>
                  </div>

                  {rep.description && (
                    <p className="line-clamp-2 text-xs text-muted">{rep.description}</p>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="outline" tone="unknown">
                      {rep.module}
                    </Badge>
                    {rep.isHeavy && (
                      <Badge variant="soft" tone="warn">
                        {t('admin.dataHub.reports.heavyBadge')}
                      </Badge>
                    )}
                    {rep.supportsReadReplica && (
                      <Badge variant="soft" tone="ok">
                        {t('admin.dataHub.reports.replicaBadge')}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                  <span className="font-mono text-[11px] text-muted">
                    {rep.supportedFormats.map((f) => f.toUpperCase()).join(' · ')}
                  </span>
                  {canExecute && (
                    <Button type="button" size="sm" onClick={() => setRunTarget(rep)}>
                      <Play className="mr-1.5 size-3" />
                      {t('admin.dataHub.reports.runNow')}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {view === 'schedules' && (
        schedules.length === 0 ? (
          <DataHubEmptyCard
            bordered
            icon={<CalendarClock className="size-6 text-muted" />}
            title={t('admin.dataHub.reports.emptySchedules')}
            description={t('admin.dataHub.reports.emptySchedules')}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <Table className="w-full table-fixed text-left text-xs">
              <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <TableRow>
                  <TableHead className="px-4 py-2.5">{t('admin.dataHub.reports.scheduleColumns.name')}</TableHead>
                  <TableHead className="w-28 px-3 py-2.5">
                    {t('admin.dataHub.reports.scheduleColumns.frequency')}
                  </TableHead>
                  <TableHead className="w-24 px-3 py-2.5">
                    {t('admin.dataHub.reports.scheduleColumns.format')}
                  </TableHead>
                  <TableHead className="w-40 px-3 py-2.5">
                    {t('admin.dataHub.reports.scheduleColumns.nextRunAt')}
                  </TableHead>
                  <TableHead className="w-28 px-3 py-2.5">
                    {t('admin.dataHub.reports.scheduleColumns.status')}
                  </TableHead>
                  <TableHead className="w-24 px-4 py-2.5 text-right">
                    {t('admin.dataHub.reports.scheduleColumns.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {schedules.map((sch) => (
                  <TableRow key={sch.id} className="transition-colors hover:bg-surface-subtle/40">
                    <TableCell className="overflow-hidden px-4 py-3">
                      <div className="truncate font-semibold text-fg">{sch.name}</div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
                        {sch.reportCode}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap">
                      {t(`admin.dataHub.frequencies.${sch.frequency}`)}
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap">
                      <Badge variant="outline" tone="unknown">
                        {sch.format.toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-3 font-mono text-[11px] text-muted">
                      {formatDateTime(sch.nextRunAt, locale)}
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap">
                      <Badge variant="soft" tone={sch.isActive ? 'ok' : 'unknown'}>
                        {sch.isActive
                          ? t('admin.dataHub.common.active')
                          : t('admin.dataHub.common.inactive')}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      {canSchedule && (
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title={t('admin.dataHub.reports.toggleStatus')}
                            aria-label={t('admin.dataHub.reports.toggleStatus')}
                            onClick={() =>
                              runToggleSchedule({ id: sch.id, isActive: !sch.isActive })
                            }
                          >
                            <Power className="size-3.5 text-primary" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title={t('admin.dataHub.common.delete')}
                            aria-label={t('admin.dataHub.common.delete')}
                            onClick={() => setDeleteScheduleTarget(sch)}
                          >
                            <Trash2 className="size-3.5 text-crit" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )
      )}

      {view === 'histories' && (
        histories.length === 0 ? (
          <DataHubEmptyCard
            bordered
            icon={<History className="size-6 text-muted" />}
            title={t('admin.dataHub.reports.emptyHistories')}
            description={t('admin.dataHub.reports.emptyHistories')}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <Table className="w-full table-fixed text-left text-xs">
              <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <TableRow>
                  <TableHead className="px-4 py-2.5">{t('admin.dataHub.reports.historyColumns.report')}</TableHead>
                  <TableHead className="w-28 px-3 py-2.5">{t('admin.dataHub.reports.historyColumns.mode')}</TableHead>
                  <TableHead className="w-28 px-3 py-2.5">
                    {t('admin.dataHub.reports.historyColumns.source')}
                  </TableHead>
                  <TableHead className="w-24 px-3 py-2.5">
                    {t('admin.dataHub.reports.historyColumns.records')}
                  </TableHead>
                  <TableHead className="w-28 px-3 py-2.5">
                    {t('admin.dataHub.reports.historyColumns.status')}
                  </TableHead>
                  <TableHead className="w-24 px-4 py-2.5 text-right">
                    {t('admin.dataHub.reports.historyColumns.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {histories.map((item) => (
                  <TableRow key={item.id} className="transition-colors hover:bg-surface-subtle/40">
                    <TableCell className="overflow-hidden px-4 py-3">
                      <div className="truncate font-semibold text-fg">{item.reportName}</div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
                        {`${item.reportCode} · ${formatDateTime(item.startedAt, locale)}`}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap">
                      {t(`admin.dataHub.executionModes.${item.executionMode}`)}
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap">
                      <Badge variant="soft" tone={dataSourceTone(item.dataSourceUsed)}>
                        {t(`admin.dataHub.dataSources.${item.dataSourceUsed}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-3 font-mono text-fg whitespace-nowrap">
                      {formatNumber(item.totalRecords, locale)}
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
                              void adminDataHubApi.downloadReportByToken(item.downloadToken ?? '')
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
                            onClick={() => setDeleteHistoryTarget(item)}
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
        )
      )}

      {runTarget && (
        <RunReportDialog
          key={runTarget.code}
          open={true}
          report={runTarget}
          onOpenChange={(o) => !o && setRunTarget(null)}
          onExecuted={() => void refetchHistories()}
        />
      )}

      {scheduleDialogOpen && (
        <CreateReportScheduleDialog
          open={scheduleDialogOpen}
          reports={reports}
          onOpenChange={setScheduleDialogOpen}
          onCreated={() => void refetchSchedules()}
        />
      )}

      <ConfirmDialog
        open={deleteScheduleTarget !== null}
        onOpenChange={(o) => !o && setDeleteScheduleTarget(null)}
        title={t('admin.dataHub.reports.confirmDeleteScheduleTitle')}
        description={t('admin.dataHub.reports.confirmDeleteScheduleDesc', {
          name: deleteScheduleTarget?.name ?? '',
        })}
        confirmLabel={t('admin.dataHub.common.delete')}
        tone="danger"
        loading={isDeletingSchedule}
        onConfirm={() => {
          if (deleteScheduleTarget) runDeleteSchedule(deleteScheduleTarget.id);
        }}
      />

      <ConfirmDialog
        open={deleteHistoryTarget !== null}
        onOpenChange={(o) => !o && setDeleteHistoryTarget(null)}
        title={t('admin.dataHub.reports.confirmDeleteHistoryTitle')}
        description={t('admin.dataHub.reports.confirmDeleteHistoryDesc', {
          id: deleteHistoryTarget?.id ?? 0,
        })}
        confirmLabel={t('admin.dataHub.common.delete')}
        tone="danger"
        loading={isDeletingHistory}
        onConfirm={() => {
          if (deleteHistoryTarget) runDeleteHistory(deleteHistoryTarget.id);
        }}
      />
    </div>
  );
};
