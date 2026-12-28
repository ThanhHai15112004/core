import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  FileSearch,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { CopyButton } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import {
  adminGovernanceApi,
  type AuditLogItem,
  type SecurityAlertItem,
} from '../../services/admin-governance.api';
import {
  ALL_FILTER,
  severityTone,
  translateEnumLabel,
} from './governance-helpers';
import { GovernanceEmptyCard, GovernanceKpiCard } from './governance-ui';

type AuditSubView = 'logs' | 'events' | 'alerts';

const SEVERITIES: ReadonlyArray<'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL'> = [
  'INFO',
  'WARNING',
  'HIGH',
  'CRITICAL',
];

const AuditLogDetailDrawer: React.FC<{
  logId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ logId, open, onOpenChange }) => {
  const { t, locale } = useLocale();
  const id = logId ?? 0;

  const { data: detail } = useLiveQuery(
    ['admin', 'governance', 'audit-log-detail', id],
    () => adminGovernanceApi.getAuditLogById(id),
    { enabled: open && id > 0 },
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <ScrollText className="size-4 text-primary" />
          <span>{t('admin.governance.audit.drawer.logTitle', { id })}</span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {detail
            ? `${detail.module} · ${detail.feature} · ${detail.action}`
            : t('admin.governance.common.none')}
        </SheetDescription>

        {detail && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.governance.audit.drawer.correlationId')}
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-fg">
                    {detail.correlationId ?? t('admin.governance.common.none')}
                  </span>
                  {detail.correlationId && <CopyButton value={detail.correlationId} />}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.governance.audit.drawer.requestId')}
                </div>
                <div className="mt-0.5 truncate font-mono text-fg">
                  {detail.requestId ?? t('admin.governance.common.none')}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.governance.audit.drawer.ipAddress')}
                </div>
                <div className="mt-0.5 font-mono text-fg">
                  {detail.ipAddress ?? t('admin.governance.common.none')}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.governance.audit.table.timeId')}
                </div>
                <div className="mt-0.5 text-fg">
                  {formatDateTime(detail.createdAt, locale)}
                </div>
              </div>
            </div>

            {detail.reason && (
              <div className="rounded-lg border border-border bg-surface-subtle p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.governance.audit.drawer.reason')}
                </div>
                <div className="mt-1 text-fg">{detail.reason}</div>
              </div>
            )}

            {detail.changedFields && detail.changedFields.length > 0 && (
              <div>
                <div className="mb-1.5 font-medium text-fg">
                  {t('admin.governance.audit.drawer.changedFields')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {detail.changedFields.map((field) => (
                    <Badge key={field} tone="info" variant="outline">
                      {field}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between font-medium text-fg">
                <span>{t('admin.governance.audit.drawer.beforeData')}</span>
                <CopyButton value={JSON.stringify(detail.beforeData ?? null, null, 2)} />
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(detail.beforeData ?? null, null, 2)}
              </pre>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between font-medium text-fg">
                <span>{t('admin.governance.audit.drawer.afterData')}</span>
                <CopyButton value={JSON.stringify(detail.afterData ?? null, null, 2)} />
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(detail.afterData ?? null, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export const AuditSecurityTab: React.FC = () => {
  const { t, locale } = useLocale();
  const [subView, setSubView] = useState<AuditSubView>('logs');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [moduleFilter, setModuleFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState(ALL_FILTER);
  const [page, setPage] = useState(1);
  const [detailLogId, setDetailLogId] = useState<number | null>(null);
  const [selectedAlert, setSelectedAlert] = useState<SecurityAlertItem | null>(null);

  const {
    data: auditData,
    isFetching: fetchingLogs,
    refetch: refetchLogs,
  } = useLiveQuery(
    ['admin', 'governance', 'audit-logs', page, deferredSearch, moduleFilter, actionFilter],
    () =>
      adminGovernanceApi.listAuditLogs({
        page,
        limit: 20,
        q: deferredSearch.trim() || undefined,
        module: moduleFilter.trim() || undefined,
        action: actionFilter.trim() || undefined,
      }),
  );

  const {
    data: eventsData,
    isFetching: fetchingEvents,
    refetch: refetchEvents,
  } = useLiveQuery(['admin', 'governance', 'security-events', eventTypeFilter, moduleFilter], () =>
    adminGovernanceApi.listSecurityEvents({
      eventType: eventTypeFilter.trim() || undefined,
      module: moduleFilter.trim() || undefined,
      limit: 100,
    }),
  );

  const {
    data: alertsData,
    isFetching: fetchingAlerts,
    refetch: refetchAlerts,
  } = useLiveQuery(['admin', 'governance', 'security-alerts', severityFilter], () =>
    adminGovernanceApi.listSecurityAlerts({
      severity:
        severityFilter === ALL_FILTER
          ? undefined
          : (severityFilter as 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL'),
      limit: 100,
    }),
  );

  const logs = useMemo<AuditLogItem[]>(() => auditData?.items ?? [], [auditData]);
  const events = useMemo(() => eventsData ?? [], [eventsData]);
  const alerts = useMemo(() => alertsData ?? [], [alertsData]);

  const highCriticalCount = useMemo(
    () => alerts.filter((a) => a.severity === 'HIGH' || a.severity === 'CRITICAL').length,
    [alerts],
  );

  const refreshAll = () => {
    void refetchLogs();
    void refetchEvents();
    void refetchAlerts();
  };

  const isBusy = fetchingLogs || fetchingEvents || fetchingAlerts;

  return (
    <div className="space-y-4">
      {/* Bento KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <GovernanceKpiCard
          label={t('admin.governance.audit.kpi.totalLogs')}
          value={formatNumber(auditData?.total ?? logs.length, locale)}
          icon={<ScrollText className="size-4" />}
        />
        <GovernanceKpiCard
          label={t('admin.governance.audit.kpi.securityEvents')}
          value={formatNumber(events.length, locale)}
          icon={<ShieldCheck className="size-4" />}
          toneClass="bg-pastel-sky-bg text-pastel-sky-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.audit.kpi.siemAlerts')}
          value={formatNumber(alerts.length, locale)}
          icon={<ShieldAlert className="size-4" />}
          toneClass="bg-pastel-amber-bg text-pastel-amber-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.audit.kpi.highCritical')}
          value={formatNumber(highCriticalCount, locale)}
          icon={<AlertTriangle className="size-4" />}
          toneClass="bg-pastel-rose-bg text-pastel-rose-fg"
        />
      </div>

      {/* Sub-view Switcher & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-bento border border-border bg-panel p-3.5 shadow-sm">
        <div className="inline-flex rounded-lg border border-border bg-surface-subtle p-0.5 text-xs">
          {(['logs', 'events', 'alerts'] as const).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => setSubView(view)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                subView === view ? 'bg-panel text-fg shadow-xs' : 'text-muted hover:text-fg'
              }`}
            >
              {t(`admin.governance.audit.views.${view}`)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subView === 'logs' && (
            <>
              <div className="relative w-60">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t('admin.governance.audit.filters.searchPlaceholder')}
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Input
                value={moduleFilter}
                onChange={(e) => {
                  setModuleFilter(e.target.value);
                  setPage(1);
                }}
                placeholder={t('admin.governance.audit.filters.modulePlaceholder')}
                className="h-8 w-44 text-xs"
              />
              <Input
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
                placeholder={t('admin.governance.audit.filters.actionPlaceholder')}
                className="h-8 w-36 text-xs"
              />
            </>
          )}

          {subView === 'events' && (
            <>
              <Input
                value={eventTypeFilter}
                onChange={(e) => setEventTypeFilter(e.target.value)}
                placeholder={t('admin.governance.audit.filters.eventTypePlaceholder')}
                className="h-8 w-52 text-xs"
              />
              <Input
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                placeholder={t('admin.governance.audit.filters.modulePlaceholder')}
                className="h-8 w-44 text-xs"
              />
            </>
          )}

          {subView === 'alerts' && (
            <Select value={severityFilter} onValueChange={setSeverityFilter}>
              <SelectTrigger className="h-8 w-44 text-xs">
                <SelectValue placeholder={t('admin.governance.audit.filters.severityFilter')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>{t('admin.governance.common.all')}</SelectItem>
                {SEVERITIES.map((sev) => (
                  <SelectItem key={sev} value={sev}>
                    {translateEnumLabel(t, 'severities', sev)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refreshAll}
            disabled={isBusy}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`size-3.5 ${isBusy ? 'animate-spin' : ''}`} />
            <span>{t('admin.governance.common.refresh')}</span>
          </Button>
        </div>
      </div>

      {/* Sub-view 1: Audit Logs Table */}
      {subView === 'logs' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {logs.length === 0 ? (
            <GovernanceEmptyCard
              icon={<FileSearch className="size-5" />}
              title={t('admin.governance.audit.emptyTitle')}
              description={t('admin.governance.audit.emptyDesc')}
            />
          ) : (
            <>
              <Table className="w-full table-fixed text-xs">
                <colgroup>
                  <col className="w-[16%]" />
                  <col className="w-[15%]" />
                  <col className="w-[16%]" />
                  <col className="w-[19%]" />
                  <col className="w-[15%]" />
                  <col className="w-[11%]" />
                  <col className="w-[8%]" />
                </colgroup>
                <TableHeader>
                  <TableRow className="border-b border-border bg-surface-subtle text-left text-muted">
                    <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.audit.table.timeId')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.audit.table.actor')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.audit.table.moduleFeature')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.audit.table.action')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.audit.table.resource')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.audit.table.sourceIp')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                      {t('admin.governance.common.actions')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {logs.map((row) => (
                    <TableRow key={row.id} className="hover:bg-surface-subtle/60">
                      <TableCell className="overflow-hidden px-3 py-2.5">
                        <span className="block truncate font-medium text-fg">
                          {formatDateTime(row.createdAt, locale)}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-muted">
                          {`#${row.id}`}
                        </span>
                      </TableCell>
                      <TableCell className="overflow-hidden px-3 py-2.5">
                        <span className="block truncate font-medium text-fg">
                          {row.actorDisplayName ??
                            (row.actorUserId ? `User #${row.actorUserId}` : t('admin.governance.common.none'))}
                        </span>
                        <span className="block truncate text-[11px] text-muted">
                          {row.actorTypeName ?? `Type ${row.actorType}`}
                        </span>
                      </TableCell>
                      <TableCell className="overflow-hidden px-3 py-2.5">
                        <span className="block truncate font-mono text-fg">{row.module}</span>
                        <span className="block truncate text-[11px] text-muted">{row.feature}</span>
                      </TableCell>
                      <TableCell className="overflow-hidden px-3 py-2.5">
                        <Badge tone="info" variant="soft" className="max-w-full" title={row.action}>
                          <span className="truncate">{row.action}</span>
                        </Badge>
                      </TableCell>
                      <TableCell className="overflow-hidden px-3 py-2.5">
                        <span className="block truncate font-mono text-fg">
                          {row.resourceType
                            ? `${row.resourceType}${row.resourceId ? `:${row.resourceId}` : ''}`
                            : t('admin.governance.common.none')}
                        </span>
                      </TableCell>
                      <TableCell className="overflow-hidden px-3 py-2.5">
                        <span className="block truncate font-mono text-muted">
                          {row.ipAddress ?? t('admin.governance.common.none')}
                        </span>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={t('admin.governance.common.detail')}
                          onClick={() => setDetailLogId(row.id)}
                          className="h-7 px-2 text-xs"
                        >
                          <Eye className="size-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs text-muted">
                <span>
                  {t('admin.governance.common.pageInfo', {
                    page: auditData?.page ?? page,
                    totalPages: auditData?.totalPages ?? 1,
                    total: formatNumber(auditData?.total ?? logs.length, locale),
                  })}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={(auditData?.page ?? page) <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 text-xs"
                  >
                    {t('admin.governance.common.prevPage')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={(auditData?.page ?? page) >= (auditData?.totalPages ?? 1)}
                    onClick={() => setPage((p) => p + 1)}
                    className="h-7 text-xs"
                  >
                    {t('admin.governance.common.nextPage')}
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Sub-view 2: Security Events Table */}
      {subView === 'events' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {events.length === 0 ? (
            <GovernanceEmptyCard
              icon={<ShieldCheck className="size-5" />}
              title={t('admin.governance.audit.emptyTitle')}
              description={t('admin.governance.audit.emptyDesc')}
            />
          ) : (
            <Table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[22%]" />
                <col className="w-[12%]" />
                <col className="w-[18%]" />
                <col className="w-[22%]" />
                <col className="w-[12%]" />
                <col className="w-[14%]" />
              </colgroup>
              <TableHeader>
                <TableRow className="border-b border-border bg-surface-subtle text-left text-muted">
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.eventType')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.severity')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.actorTarget')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.moduleFeature')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.sourceIp')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.timeId')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {events.map((ev) => (
                  <TableRow key={ev.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono font-medium text-fg">
                        {ev.eventType}
                      </span>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <Badge tone={severityTone(ev.severity)} variant="soft">
                        {translateEnumLabel(t, 'severities', ev.severity)}
                      </Badge>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate text-fg">
                        {ev.actorId ? `Actor #${ev.actorId}` : t('admin.governance.common.none')}
                        {ev.targetUserId ? ` → #${ev.targetUserId}` : ''}
                      </span>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono text-fg">{ev.module}</span>
                      <span className="block truncate text-[11px] text-muted">{ev.action}</span>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono text-muted">
                        {ev.ipAddress ?? t('admin.governance.common.none')}
                      </span>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5 text-muted">
                      <span className="block truncate">{formatDateTime(ev.occurredAt, locale)}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {/* Sub-view 3: SIEM Alerts Table */}
      {subView === 'alerts' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {alerts.length === 0 ? (
            <GovernanceEmptyCard
              icon={<ShieldAlert className="size-5" />}
              title={t('admin.governance.audit.emptyTitle')}
              description={t('admin.governance.audit.emptyDesc')}
            />
          ) : (
            <Table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[20%]" />
                <col className="w-[13%]" />
                <col className="w-[31%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[8%]" />
              </colgroup>
              <TableHeader>
                <TableRow className="border-b border-border bg-surface-subtle text-left text-muted">
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.anomalyType')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.severity')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.message')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.sourceIp')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.audit.table.detectedAt')}
                  </TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                    {t('admin.governance.common.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {alerts.map((al) => (
                  <TableRow key={al.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono font-medium text-fg">
                        {al.anomalyType}
                      </span>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <Badge tone={severityTone(al.severity)} variant="soft">
                        {translateEnumLabel(t, 'severities', al.severity)}
                      </Badge>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate text-fg">{al.message}</span>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono text-muted">
                        {al.ipAddress ?? t('admin.governance.common.none')}
                      </span>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5 text-muted">
                      <span className="block truncate">{formatDateTime(al.detectedAt, locale)}</span>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={t('admin.governance.common.detail')}
                        onClick={() => setSelectedAlert(al)}
                        className="h-7 px-2 text-xs"
                      >
                        <Eye className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      <AuditLogDetailDrawer
        logId={detailLogId}
        open={detailLogId !== null}
        onOpenChange={(open) => {
          if (!open) setDetailLogId(null);
        }}
      />

      <Sheet
        open={selectedAlert !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedAlert(null);
        }}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetTitle className="flex items-center gap-2 text-base font-semibold">
            <ShieldAlert className="size-4 text-primary" />
            <span>{t('admin.governance.audit.drawer.alertTitle')}</span>
          </SheetTitle>
          <SheetDescription className="mt-1 font-mono text-xs text-muted">
            {selectedAlert?.anomalyType}
          </SheetDescription>
          {selectedAlert && (
            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <Badge tone={severityTone(selectedAlert.severity)} variant="soft">
                  {translateEnumLabel(t, 'severities', selectedAlert.severity)}
                </Badge>
                <span className="text-muted">
                  {formatDateTime(selectedAlert.detectedAt, locale)}
                </span>
              </div>
              <p className="rounded-lg border border-border bg-surface-subtle p-2.5 text-fg">
                {selectedAlert.message}
              </p>
              <div>
                <div className="mb-1 flex items-center justify-between font-medium text-fg">
                  <span>{t('admin.governance.audit.drawer.alertDetails')}</span>
                  <CopyButton value={JSON.stringify(selectedAlert.details ?? {}, null, 2)} />
                </div>
                <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                  {JSON.stringify(selectedAlert.details ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};
