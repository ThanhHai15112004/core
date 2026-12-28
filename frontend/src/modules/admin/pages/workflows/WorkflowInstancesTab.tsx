import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  GitBranch,
  Kanban,
  List,
  Play,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { RelativeTime } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Hint,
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
import { adminWorkflowsApi } from '../../services/admin-workflows.api';
import { StartWorkflowInstanceDialog } from './WorkflowDialogs';
import { WorkflowInstanceDrawer } from './WorkflowInstanceDrawer';
import {
  ALL_FILTER,
  INSTANCE_STATUS_OPTIONS,
  groupInstancesByState,
  statusTone,
} from './workflow-helpers';

export const WorkflowInstancesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canExecute = isSuperAdmin || hasPermission('workflows.execute');
  const canManage = isSuperAdmin || hasPermission('workflows.manage');

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [workflowFilter, setWorkflowFilter] = useState<string>(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState<string>(ALL_FILTER);
  const [slaFilter, setSlaFilter] = useState<string>(ALL_FILTER);

  const [startOpen, setStartOpen] = useState(false);
  const [selectedInstanceId, setSelectedInstanceId] = useState<number | null>(null);

  const {
    data: instancesData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'workflows', 'instances'], () =>
    adminWorkflowsApi.listInstances({ limit: 200 }),
  );

  const { data: definitionsData } = useLiveQuery(['admin', 'workflows', 'definitions'], () =>
    adminWorkflowsApi.listDefinitions({ limit: 200 }),
  );

  const instances = useMemo(() => instancesData ?? [], [instancesData]);
  const definitions = useMemo(() => definitionsData ?? [], [definitionsData]);

  const kpi = useMemo(() => {
    let running = 0;
    let overdue = 0;
    let completed = 0;
    for (const item of instances) {
      if (item.statusName === 'RUNNING') running += 1;
      if (item.isOverdue) overdue += 1;
      if (item.statusName === 'COMPLETED') completed += 1;
    }
    return {
      total: instances.length,
      running,
      overdue,
      completed,
    };
  }, [instances]);

  const filteredInstances = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return instances.filter((item) => {
      if (workflowFilter !== ALL_FILTER && item.workflowCode !== workflowFilter) return false;
      if (statusFilter !== ALL_FILTER && item.statusName !== statusFilter) return false;
      if (slaFilter === 'overdue' && !item.isOverdue) return false;
      if (slaFilter === 'ontime' && item.isOverdue) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.workflowCode.toLowerCase().includes(q) ||
        item.entityType.toLowerCase().includes(q) ||
        item.entityId.toLowerCase().includes(q)
      );
    });
  }, [instances, deferredSearch, workflowFilter, statusFilter, slaFilter]);

  const kanbanColumns = useMemo(
    () => groupInstancesByState(filteredInstances),
    [filteredInstances],
  );

  const { mutate: runSlaScan, isPending: isScanning } = useAppMutation({
    mutationFn: () => adminWorkflowsApi.scanSlaOverdue(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.workflows.toast.slaScanned', {
          checked: formatNumber(res.totalRunningChecked, locale),
          warnings: formatNumber(res.warningsTriggeredCount, locale),
          overdue: formatNumber(res.overdueMarkedCount, locale),
        }),
      );
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.workflows.kpi.totalInstances'),
      value: kpi.total,
      icon: GitBranch,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.workflows.kpi.runningInstances'),
      value: kpi.running,
      icon: Play,
      toneClass: 'text-info',
    },
    {
      label: t('admin.workflows.kpi.overdueInstances'),
      value: kpi.overdue,
      icon: AlertTriangle,
      toneClass: 'text-crit',
    },
    {
      label: t('admin.workflows.kpi.completedInstances'),
      value: kpi.completed,
      icon: CheckCircle2,
      toneClass: 'text-ok',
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
              className="flex items-start justify-between rounded-2xl border border-border bg-panel p-4"
            >
              <div className="space-y-1">
                <span className="text-xs text-muted">{card.label}</span>
                <div className="text-xl font-bold tracking-tight text-fg tabular-nums">
                  {formatNumber(card.value, locale)}
                </div>
              </div>
              <Icon className={cn('size-4', card.toneClass)} />
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.workflows.filters.searchInstances')}
            className="h-8 w-52 text-xs"
          />

          <Select value={workflowFilter} onValueChange={setWorkflowFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.workflows.filters.allWorkflows')}</SelectItem>
              {definitions.map((def) => (
                <SelectItem key={`${def.id}-${def.code}`} value={def.code}>
                  {def.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.workflows.filters.allStatuses')}</SelectItem>
              {INSTANCE_STATUS_OPTIONS.map((st) => (
                <SelectItem key={st} value={st}>
                  {t(`admin.workflows.statuses.${st}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={slaFilter} onValueChange={setSlaFilter}>
            <SelectTrigger className="h-8 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.workflows.filters.allSla')}</SelectItem>
              <SelectItem value="overdue">{t('admin.workflows.filters.overdueOnly')}</SelectItem>
              <SelectItem value="ontime">{t('admin.workflows.filters.onTimeOnly')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-bg p-0.5">
            <Button
              type="button"
              variant={viewMode === 'table' ? 'default' : 'ghost'}
              size="xs"
              onClick={() => setViewMode('table')}
            >
              <List />
              <span>{t('admin.workflows.actions.viewTable')}</span>
            </Button>
            <Button
              type="button"
              variant={viewMode === 'kanban' ? 'default' : 'ghost'}
              size="xs"
              onClick={() => setViewMode('kanban')}
            >
              <Kanban />
              <span>{t('admin.workflows.actions.viewKanban')}</span>
            </Button>
          </div>

          <Hint content={t('admin.workflows.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => void refetch()}
              aria-label={t('admin.workflows.actions.refresh')}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} />
            </Button>
          </Hint>

          {canManage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isScanning}
              onClick={() => runSlaScan(undefined)}
            >
              <Clock />
              <span>{t('admin.workflows.actions.scanSla')}</span>
            </Button>
          )}

          {canExecute && definitions.length > 0 && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => setStartOpen(true)}
            >
              <Plus />
              <span>{t('admin.workflows.actions.startInstance')}</span>
            </Button>
          )}
        </div>
      </div>

      {viewMode === 'table' ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-panel">
          <div className="overflow-x-auto">
            <Table className="w-full table-fixed border-collapse text-left text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-bg text-muted">
                  <TableHead className="px-4 py-2.5">{t('admin.workflows.instances.colInstance')}</TableHead>
                  <TableHead className="w-40 px-3 py-2.5">{t('admin.workflows.instances.colState')}</TableHead>
                  <TableHead className="w-40 px-3 py-2.5">{t('admin.workflows.instances.colStatus')}</TableHead>
                  <TableHead className="w-36 px-3 py-2.5">
                    {t('admin.workflows.instances.colInitiator')}
                  </TableHead>
                  <TableHead className="w-28 px-3 py-2.5">{t('admin.workflows.instances.colUpdated')}</TableHead>
                  <TableHead className="w-24 px-3 py-2.5 text-right">
                    {t('admin.workflows.instances.colActions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {filteredInstances.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-xs text-muted">
                      {t('admin.workflows.instances.empty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredInstances.map((item) => (
                    <TableRow key={item.id} className="hover:bg-panel-2">
                      <TableCell className="px-4 py-3">
                        <div className="space-y-0.5">
                          <div className="truncate font-medium text-fg">{item.title}</div>
                          <div className="truncate font-mono text-2xs text-muted">
                            {`${item.workflowCode} v${item.workflowVersion} · ${item.entityType} #${item.entityId}`}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-3">
                        <Badge size="xs" tone="info">
                          {item.currentStateName || item.currentStateCode}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge size="xs" tone={statusTone(item.statusName)}>
                            {t(`admin.workflows.statuses.${item.statusName}`)}
                          </Badge>
                          {item.isOverdue && (
                            <Badge size="xs" tone="crit">
                              {t('admin.workflows.instances.overdueBadge')}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="truncate px-3 py-3 text-fg-2">
                        {item.initiatorFullName ||
                          (item.initiatorUserId ? `#${item.initiatorUserId}` : '—')}
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-muted">
                        <RelativeTime value={item.updatedAt} />
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right">
                        <Hint content={t('admin.workflows.actions.viewDetail')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t('admin.workflows.actions.viewDetail')}
                            onClick={() => setSelectedInstanceId(item.id)}
                          >
                            <Eye />
                          </Button>
                        </Hint>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : kanbanColumns.length === 0 ? (
        <div className="rounded-2xl border border-border bg-panel py-12 text-center text-xs text-muted">
          {t('admin.workflows.instances.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {kanbanColumns.map((col) => (
            <div
              key={col.stateCode}
              className="flex flex-col rounded-2xl border border-border bg-panel"
            >
              <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                <span className="text-xs font-semibold text-fg">{col.stateName}</span>
                <Badge size="xs">{formatNumber(col.items.length, locale)}</Badge>
              </div>
              <div className="space-y-2 p-2.5">
                {col.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedInstanceId(item.id)}
                    className="w-full space-y-1.5 rounded-xl border border-border bg-bg p-3 text-left text-xs transition-colors hover:border-primary/50 hover:bg-panel-2"
                  >
                    <div className="line-clamp-2 font-medium text-fg">{item.title}</div>
                    <div className="font-mono text-2xs text-muted">
                      {`${item.workflowCode} · #${item.entityId}`}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <Badge size="xs" tone={statusTone(item.statusName)}>
                        {t(`admin.workflows.statuses.${item.statusName}`)}
                      </Badge>
                      <RelativeTime value={item.updatedAt} className="text-2xs text-muted" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <StartWorkflowInstanceDialog
        open={startOpen}
        onOpenChange={setStartOpen}
        definitions={definitions}
        onStarted={() => void refetch()}
      />

      <WorkflowInstanceDrawer
        instanceId={selectedInstanceId}
        open={selectedInstanceId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedInstanceId(null);
        }}
        onMutated={() => void refetch()}
      />
    </div>
  );
};
