import React, { useDeferredValue, useMemo, useState } from 'react';
import { CheckCircle2, Globe, Plus, RefreshCw, ShieldOff, Trash2, UserCheck } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatDate, formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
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
import {
  adminWorkflowsApi,
  type ApprovalDelegationRuleItem,
} from '../../services/admin-workflows.api';
import { CreateDelegationDialog } from './WorkflowDialogs';
import { ALL_FILTER } from './workflow-helpers';

export const ApprovalDelegationsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canDelegate = isSuperAdmin || hasPermission('approvals.delegate');
  const canReadOrgs = hasPermission('organizations.read');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [activeFilter, setActiveFilter] = useState<string>(ALL_FILTER);

  const [createOpen, setCreateOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<ApprovalDelegationRuleItem | null>(null);

  const {
    data: delegationsData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'workflows', 'delegations'], () =>
    adminWorkflowsApi.listDelegations(),
  );

  const { data: orgUnits } = useLiveQuery(
    ['admin', 'workflows', 'org-units'],
    () => adminWorkflowsApi.listOrganizationUnits(),
    { enabled: canReadOrgs },
  );

  const delegations = useMemo(() => delegationsData ?? [], [delegationsData]);

  const kpi = useMemo(() => {
    let active = 0;
    let global = 0;
    for (const rule of delegations) {
      if (rule.isActive) active += 1;
      if (rule.workflowCodes.length === 0 && rule.entityTypes.length === 0) global += 1;
    }
    return {
      total: delegations.length,
      active,
      inactive: delegations.length - active,
      global,
    };
  }, [delegations]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return delegations.filter((rule) => {
      if (activeFilter === 'active' && !rule.isActive) return false;
      if (activeFilter === 'inactive' && rule.isActive) return false;
      if (!q) return true;
      return (
        String(rule.fromUserId).includes(q) ||
        String(rule.toUserId).includes(q) ||
        (rule.reason ?? '').toLowerCase().includes(q) ||
        rule.workflowCodes.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [delegations, deferredSearch, activeFilter]);

  const { mutate: runRevoke, isPending: isRevoking } = useAppMutation({
    mutationFn: (id: number) => adminWorkflowsApi.revokeDelegation(id),
    success: false,
    onSuccess: (res) => {
      toast.success(t('admin.workflows.toast.delegationRevoked', { id: res.id }));
      setRevokeTarget(null);
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.workflows.kpi.totalDelegations'),
      value: kpi.total,
      icon: UserCheck,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.workflows.kpi.activeDelegations'),
      value: kpi.active,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.workflows.kpi.inactiveDelegations'),
      value: kpi.inactive,
      icon: ShieldOff,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.workflows.kpi.globalDelegations'),
      value: kpi.global,
      icon: Globe,
      toneClass: 'text-info',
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
            placeholder={t('admin.workflows.filters.searchDelegations')}
            className="h-8 w-56 text-xs"
          />

          <Select value={activeFilter} onValueChange={setActiveFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.workflows.filters.allDelegationStates')}
              </SelectItem>
              <SelectItem value="active">
                {t('admin.workflows.filters.activeDelegationsOnly')}
              </SelectItem>
              <SelectItem value="inactive">
                {t('admin.workflows.filters.inactiveDelegationsOnly')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          {canDelegate && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => setCreateOpen(true)}
            >
              <Plus />
              <span>{t('admin.workflows.actions.createDelegation')}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="overflow-x-auto">
          <Table className="w-full table-fixed border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="w-56 px-4 py-2.5">
                  {t('admin.workflows.delegations.colFromTo')}
                </TableHead>
                <TableHead className="w-56 px-3 py-2.5">
                  {t('admin.workflows.delegations.colWindow')}
                </TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.workflows.delegations.colScope')}</TableHead>
                <TableHead className="w-32 px-3 py-2.5">{t('admin.workflows.delegations.colStatus')}</TableHead>
                <TableHead className="w-24 px-3 py-2.5 text-right">
                  {t('admin.workflows.delegations.colActions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center text-xs text-muted">
                    {t('admin.workflows.delegations.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((rule) => (
                  <TableRow key={rule.id} className="hover:bg-panel-2">
                    <TableCell className="px-4 py-3">
                      <div className="font-mono text-xs font-medium text-fg">
                        {t('admin.workflows.delegations.fromToLabel', {
                          from: rule.fromUserId,
                          to: rule.toUserId,
                        })}
                      </div>
                      {rule.reason && (
                        <div className="mt-0.5 truncate text-2xs text-muted">{rule.reason}</div>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-3 font-mono text-2xs text-fg-2">
                      {`${formatDate(rule.effectiveFrom, locale)} → ${formatDate(rule.effectiveUntil, locale)}`}
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      {rule.workflowCodes.length === 0 && rule.entityTypes.length === 0 ? (
                        <span className="text-2xs text-muted">
                          {t('admin.workflows.delegations.allScope')}
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1">
                          {rule.workflowCodes.map((wf) => (
                            <Badge key={wf} size="xs" tone="info">
                              {wf}
                            </Badge>
                          ))}
                          {rule.entityTypes.map((et) => (
                            <Badge key={et} size="xs">
                              {et}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      <Badge size="xs" tone={rule.isActive ? 'ok' : undefined}>
                        {rule.isActive
                          ? t('admin.workflows.delegations.activeBadge')
                          : t('admin.workflows.delegations.inactiveBadge')}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right">
                      {canDelegate && rule.isActive && (
                        <Hint content={t('admin.workflows.actions.revoke')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t('admin.workflows.actions.revoke')}
                            onClick={() => setRevokeTarget(rule)}
                          >
                            <Trash2 />
                          </Button>
                        </Hint>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <CreateDelegationDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        orgUnits={orgUnits ?? []}
        onCreated={() => void refetch()}
      />

      <ConfirmDialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        tone="danger"
        loading={isRevoking}
        title={t('admin.workflows.delegations.revokeTitle')}
        description={
          revokeTarget
            ? t('admin.workflows.delegations.revokeDesc', {
                from: revokeTarget.fromUserId,
                to: revokeTarget.toUserId,
              })
            : undefined
        }
        confirmLabel={t('admin.workflows.delegations.confirmRevoke')}
        onConfirm={() => {
          if (revokeTarget) runRevoke(revokeTarget.id);
        }}
      />
    </div>
  );
};
