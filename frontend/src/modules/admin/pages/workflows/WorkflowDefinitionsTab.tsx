import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  CopyPlus,
  GitBranch,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { CopyButton } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Hint,
  Input,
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
  type WorkflowDefinitionItem,
} from '../../services/admin-workflows.api';
import { WorkflowDefinitionSheet } from './WorkflowDialogs';
import { statusTone } from './workflow-helpers';

export const WorkflowDefinitionsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('workflows.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [sheetMode, setSheetMode] = useState<'create' | 'edit' | null>(null);
  const [editingDef, setEditingDef] = useState<WorkflowDefinitionItem | null>(null);

  const {
    data: definitionsData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'workflows', 'definitions'], () =>
    adminWorkflowsApi.listDefinitions({ limit: 200 }),
  );

  const definitions = useMemo(() => definitionsData ?? [], [definitionsData]);

  const kpi = useMemo(() => {
    let active = 0;
    let totalStates = 0;
    let totalTransitions = 0;
    for (const def of definitions) {
      if (def.statusName === 'ACTIVE') active += 1;
      totalStates += def.states.length;
      totalTransitions += def.transitions.length;
    }
    return {
      total: definitions.length,
      active,
      totalStates,
      totalTransitions,
    };
  }, [definitions]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return definitions;
    return definitions.filter(
      (def) =>
        def.code.toLowerCase().includes(q) ||
        def.name.toLowerCase().includes(q) ||
        def.targetEntityType.toLowerCase().includes(q),
    );
  }, [definitions, deferredSearch]);

  const activeDef = useMemo(
    () => filtered.find((d) => d.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const { mutate: cloneVersion, isPending: isCloning } = useAppMutation({
    mutationFn: (id: number) => adminWorkflowsApi.createNewVersion(id),
    success: false,
    onSuccess: (created) => {
      toast.success(
        t('admin.workflows.toast.versionCreated', {
          version: created.version,
          code: created.code,
        }),
      );
      setSelectedId(created.id);
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.workflows.kpi.totalDefinitions'),
      value: kpi.total,
      icon: GitBranch,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.workflows.kpi.activeDefinitions'),
      value: kpi.active,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.workflows.kpi.totalStates'),
      value: kpi.totalStates,
      icon: Layers,
      toneClass: 'text-info',
    },
    {
      label: t('admin.workflows.kpi.totalTransitions'),
      value: kpi.totalTransitions,
      icon: ArrowRight,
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-2xl border border-border bg-panel">
          <div className="flex items-center justify-between gap-2 border-b border-border p-3">
            <span className="truncate text-xs font-semibold whitespace-nowrap text-fg">
              {t('admin.workflows.definitions.listTitle')}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <Hint content={t('admin.workflows.actions.refresh')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('admin.workflows.actions.refresh')}
                  onClick={() => void refetch()}
                >
                  <RefreshCw className={cn(isFetching && 'animate-spin')} />
                </Button>
              </Hint>
              {canManage && (
                <Hint content={t('admin.workflows.actions.createDefinition')}>
                  <Button
                    type="button"
                    variant="default"
                    size="icon-xs"
                    aria-label={t('admin.workflows.actions.createDefinition')}
                    onClick={() => {
                      setEditingDef(null);
                      setSheetMode('create');
                    }}
                  >
                    <Plus />
                  </Button>
                </Hint>
              )}
            </div>
          </div>

          <div className="border-b border-border p-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.workflows.filters.searchDefinitions')}
              className="h-8 text-xs"
            />
          </div>

          <div className="max-h-[520px] space-y-1 overflow-y-auto p-2 text-xs">
            {filtered.map((def) => {
              const selected = activeDef?.id === def.id;
              return (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => setSelectedId(def.id)}
                  className={cn(
                    'w-full rounded-xl p-2.5 text-left transition-colors',
                    selected ? 'bg-primary text-primary-fg' : 'hover:bg-panel-2',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('truncate font-medium', selected ? 'text-primary-fg' : 'text-fg')}>
                      {def.name}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 font-mono text-2xs',
                        selected ? 'text-primary-fg/90' : 'text-muted',
                      )}
                    >
                      {`v${def.version}`}
                    </span>
                  </div>
                  <div
                    className={cn(
                      'mt-0.5 truncate font-mono text-2xs',
                      selected ? 'text-primary-fg/80' : 'text-muted',
                    )}
                  >
                    {`${def.code} · ${def.targetEntityType}`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          {!activeDef ? (
            <div className="rounded-2xl border border-border bg-panel py-16 text-center text-xs text-muted">
              {t('admin.workflows.definitions.empty')}
            </div>
          ) : (
            <>
              <div className="space-y-3 rounded-2xl border border-border bg-panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-fg">{activeDef.name}</h2>
                      <Badge size="xs" tone={statusTone(activeDef.statusName)}>
                        {t(`admin.workflows.statuses.${activeDef.statusName}`)}
                      </Badge>
                      <Badge size="xs">{`v${activeDef.version}`}</Badge>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-2xs text-muted">
                      <span>{activeDef.code}</span>
                      <CopyButton value={activeDef.code} />
                      <span>{`· ${activeDef.targetEntityType}`}</span>
                    </div>
                    {activeDef.description && (
                      <p className="text-xs text-muted">{activeDef.description}</p>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isCloning}
                        onClick={() => cloneVersion(activeDef.id)}
                      >
                        <CopyPlus />
                        <span>{t('admin.workflows.actions.newVersion')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingDef(activeDef);
                          setSheetMode('edit');
                        }}
                      >
                        <Pencil />
                        <span>{t('admin.workflows.actions.editDefinition')}</span>
                      </Button>
                    </div>
                  )}
                </div>

                <div className="font-mono text-2xs text-muted">
                  {t('admin.workflows.definitions.slaBadge', {
                    hours: formatNumber(activeDef.defaultSlaHours, locale),
                    mins: formatNumber(activeDef.warningBeforeMinutes, locale),
                  })}
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-border bg-panel p-4">
                <div className="text-xs font-semibold text-fg">
                  {t('admin.workflows.definitions.statesTitle', {
                    count: activeDef.states.length,
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeDef.states.map((st, idx) => (
                    <React.Fragment key={st.code}>
                      <div className="rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-fg">{st.name}</span>
                          <Badge size="xs" tone={statusTone(st.stateType)}>
                            {st.stateType}
                          </Badge>
                        </div>
                        <div className="mt-0.5 font-mono text-2xs text-muted">
                          {st.code}
                          {st.approvalConfig?.enabled ? ` · ${st.approvalConfig.mode ?? 'SINGLE'}` : ''}
                        </div>
                      </div>
                      {idx < activeDef.states.length - 1 && (
                        <ArrowRight className="size-3.5 shrink-0 text-muted" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-border bg-panel">
                <div className="border-b border-border px-4 py-3 text-xs font-semibold text-fg">
                  {t('admin.workflows.definitions.transitionsTitle', {
                    count: activeDef.transitions.length,
                  })}
                </div>
                <div className="overflow-x-auto">
                  <Table className="w-full table-fixed border-collapse text-left text-xs">
                    <TableHeader>
                      <TableRow className="border-b border-border bg-bg text-muted">
                        <TableHead className="w-56 px-4 py-2.5">
                          {t('admin.workflows.definitions.colTransition')}
                        </TableHead>
                        <TableHead className="w-60 px-3 py-2.5">
                          {t('admin.workflows.definitions.colFlow')}
                        </TableHead>
                        <TableHead className="px-3 py-2.5">
                          {t('admin.workflows.definitions.colConditions')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-border">
                      {activeDef.transitions.map((tr) => (
                        <TableRow key={tr.code} className="hover:bg-panel-2">
                          <TableCell className="px-4 py-2.5">
                            <div className="truncate font-medium text-fg">{tr.name}</div>
                            <div className="truncate font-mono text-2xs text-muted">{tr.code}</div>
                          </TableCell>
                          <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg-2">
                            {`${tr.fromStateCode} → ${tr.toStateCode}`}
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1">
                              {tr.conditions.allowedRoleCodes?.map((role) => (
                                <Badge key={role} size="xs" tone="info">
                                  {role}
                                </Badge>
                              ))}
                              {tr.actions.length > 0 && (
                                <Badge size="xs">
                                  {t('admin.workflows.definitions.actionsCount', {
                                    count: tr.actions.length,
                                  })}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <WorkflowDefinitionSheet
        definition={editingDef}
        mode={sheetMode}
        onClose={() => {
          setSheetMode(null);
          setEditingDef(null);
        }}
        onSaved={() => void refetch()}
      />
    </div>
  );
};
