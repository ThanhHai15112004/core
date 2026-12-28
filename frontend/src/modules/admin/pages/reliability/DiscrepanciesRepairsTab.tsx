import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatDateTime, formatNumber } from '@core/lib/format';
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
  adminReliabilityApi,
  type ReconciliationDiscrepancyItem,
} from '../../services/admin-reliability.api';
import { ReliabilityEmptyCard } from './ReliabilityEmptyCard';
import {
  DataRepairDetailDrawer,
  DiscrepancyDetailDrawer,
  ProposeRepairDialog,
} from './ReliabilityRepairDialogs';
import {
  ALL_FILTER,
  DISCREPANCY_STATUS_OPTIONS,
  discrepancyStatusTone,
  getDiscrepancyStatusLabel,
  getDiscrepancyTypeLabel,
  getRepairModeLabel,
  getRepairStatusLabel,
  getSeverityLabel,
  REPAIR_STATUS_OPTIONS,
  repairStatusTone,
  SEVERITY_OPTIONS,
  severityTone,
} from './reliability-helpers';

type SubView = 'discrepancies' | 'repairs';

export const DiscrepanciesRepairsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManageDiscrepancy =
    isSuperAdmin || hasPermission('reconciliation.discrepancy.manage');
  const canProposeRepair = isSuperAdmin || hasPermission('reconciliation.repair.propose');
  const canApproveRepair = isSuperAdmin || hasPermission('reconciliation.repair.approve');
  const canExecuteRepair = isSuperAdmin || hasPermission('reconciliation.repair.execute');

  const [subView, setSubView] = useState<SubView>('discrepancies');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [severityFilter, setSeverityFilter] = useState(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);

  const [detailDiscrepancy, setDetailDiscrepancy] =
    useState<ReconciliationDiscrepancyItem | null>(null);
  const [proposeOpen, setProposeOpen] = useState(false);
  const [detailRepairId, setDetailRepairId] = useState<number | null>(null);

  const { data: catalog } = useLiveQuery(['admin', 'reliability', 'reconcile-catalog'], () =>
    adminReliabilityApi.getReconciliationCatalog(),
  );

  const { data: report, refetch: refetchReport } = useLiveQuery(
    ['admin', 'reliability', 'discrepancy-report'],
    () => adminReliabilityApi.getDiscrepancyReport(),
  );

  const {
    data: discrepanciesData,
    isFetching: fetchingDisc,
    refetch: refetchDisc,
  } = useLiveQuery(['admin', 'reliability', 'discrepancies'], () =>
    adminReliabilityApi.listDiscrepancies({ limit: 100 }),
  );

  const {
    data: repairsData,
    isFetching: fetchingRepairs,
    refetch: refetchRepairs,
  } = useLiveQuery(['admin', 'reliability', 'repairs'], () =>
    adminReliabilityApi.listRepairs({ limit: 100 }),
  );

  const handlers = useMemo(() => catalog?.repairHandlers ?? [], [catalog]);
  const discrepancies = useMemo(() => discrepanciesData ?? [], [discrepanciesData]);
  const repairs = useMemo(() => repairsData ?? [], [repairsData]);

  const reloadAll = () => {
    void refetchReport();
    void refetchDisc();
    void refetchRepairs();
  };

  const filteredDiscrepancies = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return discrepancies.filter((d) => {
      if (severityFilter !== ALL_FILTER && d.severityName !== severityFilter) return false;
      if (statusFilter !== ALL_FILTER && d.statusName !== statusFilter) return false;
      if (!q) return true;
      return (
        d.discrepancyCode.toLowerCase().includes(q) ||
        d.recordKey.toLowerCase().includes(q) ||
        d.targetModule.toLowerCase().includes(q)
      );
    });
  }, [discrepancies, deferredSearch, severityFilter, statusFilter]);

  const filteredRepairs = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return repairs.filter((rp) => {
      if (statusFilter !== ALL_FILTER && rp.statusName !== statusFilter) return false;
      if (!q) return true;
      return (
        rp.repairCode.toLowerCase().includes(q) ||
        rp.handlerCode.toLowerCase().includes(q) ||
        rp.targetEntityId.toLowerCase().includes(q)
      );
    });
  }, [repairs, deferredSearch, statusFilter]);

  const handleExport = async () => {
    try {
      await adminReliabilityApi.exportDiscrepanciesCsv({
        ...(severityFilter !== ALL_FILTER ? { severity: severityFilter } : {}),
        ...(statusFilter !== ALL_FILTER ? { status: statusFilter } : {}),
        ...(deferredSearch.trim() ? { search: deferredSearch.trim() } : {}),
      });
      toast.success(t('admin.reliability.repairs.toasts.exported'));
    } catch {
      // handled gracefully
    }
  };

  const kpiCards = [
    {
      label: t('admin.reliability.repairs.kpi.totalDiscrepancies'),
      value: report?.totalDiscrepancies ?? discrepancies.length,
      icon: AlertTriangle,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.reliability.repairs.kpi.openQueue'),
      value:
        (report?.openCount ?? 0) + (report?.assignedCount ?? 0) + (report?.inRepairCount ?? 0),
      icon: AlertTriangle,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.reliability.repairs.kpi.repairRequests'),
      value: repairs.length,
      icon: Wrench,
      toneClass: 'text-info',
    },
    {
      label: t('admin.reliability.repairs.kpi.resolvedTotal'),
      value: (report?.resolvedCount ?? 0) + (report?.compensatedCount ?? 0),
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
  ];

  const isFetching = fetchingDisc || fetchingRepairs;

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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-border bg-surface-subtle p-1">
          {(
            [
              {
                id: 'discrepancies',
                label: t('admin.reliability.repairs.subTabs.discrepancies'),
              },
              { id: 'repairs', label: t('admin.reliability.repairs.subTabs.repairs') },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSubView(item.id);
                setStatusFilter(ALL_FILTER);
              }}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                subView === item.id
                  ? 'bg-surface text-fg shadow-xs'
                  : 'text-muted hover:text-fg',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subView === 'discrepancies' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleExport()}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="size-3.5" />
              <span>{t('admin.reliability.repairs.exportCsv')}</span>
            </Button>
          )}
          {subView === 'repairs' && canProposeRepair && (
            <Button size="sm" onClick={() => setProposeOpen(true)} className="h-8 gap-1.5 text-xs">
              <Plus className="size-3.5" />
              <span>{t('admin.reliability.repairs.proposeButton')}</span>
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={reloadAll}
            disabled={isFetching}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>{t('admin.reliability.common.refresh')}</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              subView === 'discrepancies'
                ? t('admin.reliability.repairs.discrepancies.searchPlaceholder')
                : t('admin.reliability.repairs.repairsPanel.searchPlaceholder')
            }
            className="h-9 pl-8 text-xs"
          />
        </div>

        {subView === 'discrepancies' && (
          <Select value={severityFilter} onValueChange={setSeverityFilter}>
            <SelectTrigger className="h-9 w-36 text-xs">
              <SelectValue
                placeholder={t('admin.reliability.repairs.discrepancies.severityFilter')}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.reliability.common.all')}</SelectItem>
              {SEVERITY_OPTIONS.map((sv) => (
                <SelectItem key={sv} value={sv}>
                  {getSeverityLabel(t, sv)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-40 text-xs">
            <SelectValue
              placeholder={
                subView === 'discrepancies'
                  ? t('admin.reliability.repairs.discrepancies.statusFilter')
                  : t('admin.reliability.repairs.repairsPanel.statusFilter')
              }
            />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.reliability.common.all')}</SelectItem>
            {(subView === 'discrepancies'
              ? DISCREPANCY_STATUS_OPTIONS
              : REPAIR_STATUS_OPTIONS
            ).map((st) => (
              <SelectItem key={st} value={st}>
                {subView === 'discrepancies'
                  ? getDiscrepancyStatusLabel(t, st)
                  : getRepairStatusLabel(t, st)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Discrepancies Table */}
      {subView === 'discrepancies' &&
        (filteredDiscrepancies.length === 0 ? (
          <ReliabilityEmptyCard
            bordered
            icon={<AlertTriangle className="size-5 text-muted" />}
            title={t('admin.reliability.repairs.discrepancies.emptyTitle')}
            description={t('admin.reliability.repairs.discrepancies.emptyDesc')}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
            <Table className="w-full table-fixed border-collapse text-left text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                  <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.discrepancies.table.code')}
                  </TableHead>
                  <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.discrepancies.table.typeSeverity')}
                  </TableHead>
                  <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.discrepancies.table.moduleStatus')}
                  </TableHead>
                  <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.discrepancies.table.diff')}
                  </TableHead>
                  <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.discrepancies.table.createdAt')}
                  </TableHead>
                  <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                    {t('admin.reliability.common.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {filteredDiscrepancies.map((d) => (
                  <TableRow key={d.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-4 py-2.5 font-mono">
                      <button
                        type="button"
                        onClick={() => setDetailDiscrepancy(d)}
                        className="block w-full min-w-0 max-w-full overflow-hidden text-left"
                      >
                        <div className="truncate font-medium text-fg hover:text-primary">
                          {d.discrepancyCode}
                        </div>
                        <div className="truncate text-[11px] text-muted">{d.recordKey}</div>
                      </button>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <div className="text-fg">
                        {getDiscrepancyTypeLabel(t, d.discrepancyTypeName)}
                      </div>
                      <Badge tone={severityTone(d.severityName)} variant="soft" className="mt-1">
                        {getSeverityLabel(t, d.severityName)}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <div className="font-mono text-[11px] text-muted">{d.targetModule}</div>
                      <Badge
                        tone={discrepancyStatusTone(d.statusName)}
                        variant="outline"
                        className="mt-1"
                      >
                        {getDiscrepancyStatusLabel(t, d.statusName)}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-fg">
                      {d.amountDiff !== null
                        ? formatNumber(d.amountDiff, locale)
                        : t('admin.reliability.common.none')}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                      {formatDateTime(d.createdAt, locale)}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDetailDiscrepancy(d)}
                        title={t('admin.reliability.common.detail')}
                        aria-label={t('admin.reliability.common.detail')}
                        className="h-7 w-7 p-0"
                      >
                        <Eye className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ))}

      {/* Repairs Table */}
      {subView === 'repairs' &&
        (filteredRepairs.length === 0 ? (
          <ReliabilityEmptyCard
            bordered
            icon={<Wrench className="size-5 text-muted" />}
            title={t('admin.reliability.repairs.repairsPanel.emptyTitle')}
            description={t('admin.reliability.repairs.repairsPanel.emptyDesc')}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
            <Table className="w-full table-fixed border-collapse text-left text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                  <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.repairsPanel.table.code')}
                  </TableHead>
                  <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.repairsPanel.table.target')}
                  </TableHead>
                  <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.repairsPanel.table.modeSensitivity')}
                  </TableHead>
                  <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.repairsPanel.table.status')}
                  </TableHead>
                  <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.reliability.repairs.repairsPanel.table.createdAt')}
                  </TableHead>
                  <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                    {t('admin.reliability.common.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {filteredRepairs.map((rp) => (
                  <TableRow key={rp.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-4 py-2.5 font-mono">
                      <button
                        type="button"
                        onClick={() => setDetailRepairId(rp.id)}
                        className="block w-full min-w-0 max-w-full overflow-hidden text-left"
                      >
                        <div className="truncate font-medium text-fg hover:text-primary">
                          {rp.repairCode}
                        </div>
                        <div className="truncate text-[11px] text-muted">{rp.handlerCode}</div>
                      </button>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5 font-mono">
                      <div className="truncate text-fg">{rp.targetEntityType}</div>
                      <div className="truncate text-[11px] text-muted">{rp.targetEntityId}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <div className="text-fg">{getRepairModeLabel(t, rp.actionMode)}</div>
                      <Badge
                        tone={rp.isSensitive ? 'warn' : 'unknown'}
                        variant="outline"
                        className="mt-1"
                      >
                        {rp.isSensitive
                          ? t('admin.reliability.repairs.repairsPanel.sensitiveBadge')
                          : t('admin.reliability.repairs.repairsPanel.normalBadge')}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone={repairStatusTone(rp.statusName)} variant="soft">
                        {getRepairStatusLabel(t, rp.statusName)}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                      {formatDateTime(rp.createdAt, locale)}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDetailRepairId(rp.id)}
                        title={t('admin.reliability.common.detail')}
                        aria-label={t('admin.reliability.common.detail')}
                        className="h-7 w-7 p-0"
                      >
                        <Eye className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ))}

      <DiscrepancyDetailDrawer
        item={detailDiscrepancy}
        open={Boolean(detailDiscrepancy)}
        onOpenChange={(open) => {
          if (!open) setDetailDiscrepancy(null);
        }}
        canManage={canManageDiscrepancy}
        onUpdated={reloadAll}
      />

      <ProposeRepairDialog
        open={proposeOpen}
        onOpenChange={setProposeOpen}
        handlers={handlers}
        onProposed={reloadAll}
      />

      <DataRepairDetailDrawer
        repairId={detailRepairId}
        open={Boolean(detailRepairId)}
        onOpenChange={(open) => {
          if (!open) setDetailRepairId(null);
        }}
        canApprove={canApproveRepair}
        canExecute={canExecuteRepair}
        onChanged={reloadAll}
      />
    </div>
  );
};
