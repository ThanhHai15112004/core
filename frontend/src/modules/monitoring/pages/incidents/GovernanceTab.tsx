import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  ConfirmDialog,
  DataTable,
  Panel,
  PanelState,
  Truncate,
  type ColumnDef,
} from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { INCIDENTS_OPS_KEYS, incidentsOpsApi } from '../../services/incidents-ops.api';
import type {
  AlertOwnerMappingView,
  CreateOwnerMappingInput,
  CreateRunbookInput,
  IncidentRunbookView,
  IncidentSeverity,
  IncidentSeverityPolicyView,
  UpdateOwnerMappingInput,
  UpdateRunbookInput,
  UpdateSeverityPolicyInput,
} from '../../types/incidents-ops.types';
import {
  OwnerMappingFormDialog,
  PolicyEditDialog,
  RunbookFormDialog,
} from './GovernanceDialogs';
import { severityTone } from './incidents-format';

export const GovernanceTab: React.FC = () => {
  const { t } = useLocale();

  const [editingPolicy, setEditingPolicy] = useState<IncidentSeverityPolicyView | null>(null);
  const [runbookModalOpen, setRunbookModalOpen] = useState(false);
  const [editingRunbook, setEditingRunbook] = useState<IncidentRunbookView | null>(null);
  const [deletingRunbook, setDeletingRunbook] = useState<IncidentRunbookView | null>(null);

  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [editingOwner, setEditingOwner] = useState<AlertOwnerMappingView | null>(null);
  const [deletingOwner, setDeletingOwner] = useState<AlertOwnerMappingView | null>(null);

  const policiesQuery = useLiveQuery(
    INCIDENTS_OPS_KEYS.policies,
    incidentsOpsApi.listPolicies,
  );
  const runbooksQuery = useLiveQuery(INCIDENTS_OPS_KEYS.runbooks({ limit: 100 }), () =>
    incidentsOpsApi.listRunbooks({ limit: 100 }),
  );
  const ownersQuery = useLiveQuery(INCIDENTS_OPS_KEYS.owners({ limit: 100 }), () =>
    incidentsOpsApi.listOwners({ limit: 100 }),
  );

  const updatePolicyMut = useAppMutation({
    mutationFn: (vars: { severity: IncidentSeverity; input: UpdateSeverityPolicyInput }) =>
      incidentsOpsApi.updatePolicy(vars.severity, vars.input),
    invalidate: [INCIDENTS_OPS_KEYS.all],
    success: (_res, vars) =>
      t('mon.incidents.governanceTab.policySaved', { severity: vars.severity }),
    error: t('mon.incidents.governanceTab.policyError'),
    onSuccess: () => setEditingPolicy(null),
  });

  const createRunbookMut = useAppMutation({
    mutationFn: (input: CreateRunbookInput) => incidentsOpsApi.createRunbook(input),
    invalidate: [INCIDENTS_OPS_KEYS.all],
    success: t('mon.incidents.governanceTab.runbookSaved'),
    error: t('mon.incidents.governanceTab.runbookSaveError'),
    onSuccess: () => {
      setRunbookModalOpen(false);
      setEditingRunbook(null);
    },
  });

  const updateRunbookMut = useAppMutation({
    mutationFn: (vars: { id: number; input: UpdateRunbookInput }) =>
      incidentsOpsApi.updateRunbook(vars.id, vars.input),
    invalidate: [INCIDENTS_OPS_KEYS.all],
    success: t('mon.incidents.governanceTab.runbookSaved'),
    error: t('mon.incidents.governanceTab.runbookSaveError'),
    onSuccess: () => {
      setRunbookModalOpen(false);
      setEditingRunbook(null);
    },
  });

  const deleteRunbookMut = useAppMutation({
    mutationFn: (id: number) => incidentsOpsApi.deleteRunbook(id),
    invalidate: [INCIDENTS_OPS_KEYS.all],
    success: t('mon.incidents.governanceTab.runbookDeleted'),
    error: t('mon.incidents.governanceTab.runbookDeleteError'),
    onSuccess: () => setDeletingRunbook(null),
  });

  const createOwnerMut = useAppMutation({
    mutationFn: (input: CreateOwnerMappingInput) => incidentsOpsApi.createOwner(input),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: t('mon.incidents.governanceTab.ownerSaved'),
    error: t('mon.incidents.governanceTab.ownerSaveError'),
    onSuccess: () => {
      setOwnerModalOpen(false);
      setEditingOwner(null);
    },
  });

  const updateOwnerMut = useAppMutation({
    mutationFn: (vars: { id: number; input: UpdateOwnerMappingInput }) =>
      incidentsOpsApi.updateOwner(vars.id, vars.input),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: t('mon.incidents.governanceTab.ownerSaved'),
    error: t('mon.incidents.governanceTab.ownerSaveError'),
    onSuccess: () => {
      setOwnerModalOpen(false);
      setEditingOwner(null);
    },
  });

  const deleteOwnerMut = useAppMutation({
    mutationFn: (id: number) => incidentsOpsApi.deleteOwner(id),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: t('mon.incidents.governanceTab.ownerDeleted'),
    error: t('mon.incidents.governanceTab.ownerDeleteError'),
    onSuccess: () => setDeletingOwner(null),
  });

  const runbooks = useMemo(() => runbooksQuery.data?.data ?? [], [runbooksQuery.data?.data]);
  const owners = ownersQuery.data?.data ?? [];

  const runbookTitleById = useMemo(() => {
    const map = new Map<number, string>();
    for (const rb of runbooks) map.set(rb.id, `${rb.code} · ${rb.title}`);
    return map;
  }, [runbooks]);

  const runbookColumns = useMemo<ColumnDef<IncidentRunbookView>[]>(
    () => [
      {
        accessorKey: 'code',
        header: t('mon.incidents.governanceTab.runbookCols.code'),
        meta: { mono: true },
      },
      {
        accessorKey: 'title',
        header: t('mon.incidents.governanceTab.runbookCols.title'),
        cell: ({ row }) => <Truncate text={row.original.title} lines={1} />,
      },
      {
        accessorKey: 'alertCode',
        header: t('mon.incidents.governanceTab.runbookCols.alertCode'),
        meta: { mono: true },
        cell: ({ row }) => row.original.alertCode ?? NO_VALUE,
      },
      {
        accessorKey: 'defaultSeverity',
        header: t('mon.incidents.governanceTab.runbookCols.severity'),
        cell: ({ row }) => (
          <Badge tone={severityTone(row.original.defaultSeverity)} size="xs">
            <span className="font-mono font-semibold">{row.original.defaultSeverity}</span>
          </Badge>
        ),
      },
      {
        id: 'steps',
        header: t('mon.incidents.governanceTab.runbookCols.stepsCount'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) =>
          `${row.original.triageSteps.length}/${row.original.mitigationSteps.length}/${row.original.verificationSteps.length}`,
      },
      {
        accessorKey: 'isActive',
        header: t('mon.incidents.governanceTab.runbookCols.active'),
        cell: ({ row }) => (
          <Badge tone={row.original.isActive ? 'ok' : 'unknown'} size="xs">
            <span>
              {row.original.isActive
                ? t('mon.incidents.governanceTab.activeBadge')
                : t('mon.incidents.governanceTab.inactiveBadge')}
            </span>
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: t('mon.incidents.governanceTab.runbookCols.actions'),
        meta: { align: 'right' },
        enableSorting: false,
        cell: ({ row }) => {
          const rb = row.original;
          return (
            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
              <Button
                size="icon-xs"
                variant="ghost"
                onClick={() => {
                  setEditingRunbook(rb);
                  setRunbookModalOpen(true);
                }}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                onClick={() => setDeletingRunbook(rb)}
              >
                <Trash2 className="size-3.5 text-crit-fg" />
              </Button>
            </div>
          );
        },
      },
    ],
    [t],
  );

  const ownerColumns = useMemo<ColumnDef<AlertOwnerMappingView>[]>(
    () => [
      {
        accessorKey: 'alertCode',
        header: t('mon.incidents.governanceTab.ownerCols.alertCode'),
        meta: { mono: true },
      },
      {
        accessorKey: 'alertName',
        header: t('mon.incidents.governanceTab.ownerCols.alertName'),
        cell: ({ row }) => <Truncate text={row.original.alertName} lines={1} />,
      },
      {
        accessorKey: 'source',
        header: t('mon.incidents.governanceTab.ownerCols.source'),
        cell: ({ row }) => (
          <Badge size="xs">
            <span>{t(`mon.incidents.source.${row.original.source}`)}</span>
          </Badge>
        ),
      },
      {
        accessorKey: 'defaultSeverity',
        header: t('mon.incidents.governanceTab.ownerCols.severity'),
        cell: ({ row }) => (
          <Badge tone={severityTone(row.original.defaultSeverity)} size="xs">
            <span className="font-mono font-semibold">{row.original.defaultSeverity}</span>
          </Badge>
        ),
      },
      {
        id: 'owner',
        header: t('mon.incidents.governanceTab.ownerCols.owner'),
        meta: { mono: true },
        cell: ({ row }) => {
          const o = row.original;
          return o.backupOwnerUserId
            ? `#${o.ownerUserId} / #${o.backupOwnerUserId}`
            : `#${o.ownerUserId}`;
        },
      },
      {
        id: 'runbook',
        header: t('mon.incidents.governanceTab.ownerCols.runbook'),
        cell: ({ row }) => {
          const id = row.original.runbookId;
          if (!id) return <span className="text-faint">{NO_VALUE}</span>;
          return (
            <Truncate
              text={runbookTitleById.get(id) ?? `#${id}`}
              lines={1}
              mono
              className="max-w-44"
            />
          );
        },
      },
      {
        accessorKey: 'isEnabled',
        header: t('mon.incidents.governanceTab.ownerCols.enabled'),
        cell: ({ row }) => (
          <Badge tone={row.original.isEnabled ? 'ok' : 'unknown'} size="xs">
            <span>
              {row.original.isEnabled
                ? t('mon.incidents.governanceTab.activeBadge')
                : t('mon.incidents.governanceTab.inactiveBadge')}
            </span>
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: t('mon.incidents.governanceTab.ownerCols.actions'),
        meta: { align: 'right' },
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
              <Button
                size="icon-xs"
                variant="ghost"
                onClick={() => {
                  setEditingOwner(item);
                  setOwnerModalOpen(true);
                }}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                onClick={() => setDeletingOwner(item)}
              >
                <Trash2 className="size-3.5 text-crit-fg" />
              </Button>
            </div>
          );
        },
      },
    ],
    [runbookTitleById, t],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* 4 Severity SLA Cards */}
      <Panel title={t('mon.incidents.governanceTab.policiesTitle')}>
        {policiesQuery.isPending && !policiesQuery.data ? (
          <PanelState status="loading" skeleton="rows" compact />
        ) : policiesQuery.isError && !policiesQuery.data ? (
          <PanelState
            status="error"
            error={policiesQuery.error}
            onRetry={() => void policiesQuery.refetch()}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(policiesQuery.data ?? []).map((p) => (
              <div
                key={p.severity}
                className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-panel-2/50 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge tone={severityTone(p.severity)} size="xs">
                      <span className="font-mono font-semibold">{p.severity}</span>
                    </Badge>
                    <div className="mt-1 text-sm font-semibold text-fg">{p.name}</div>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => setEditingPolicy(p)}>
                    <Pencil className="size-3" />
                    <span>{t('mon.incidents.governanceTab.editPolicyBtn')}</span>
                  </Button>
                </div>
                <div className="flex flex-col gap-0.5 font-mono text-xs text-muted">
                  <span>
                    {t('mon.incidents.governanceTab.responseSla', {
                      min: p.responseSlaMinutes,
                    })}
                  </span>
                  <span>
                    {t('mon.incidents.governanceTab.resolutionSla', {
                      min: p.resolutionSlaMinutes,
                    })}
                  </span>
                  <span className={p.autoEscalate ? 'text-warn-fg' : 'text-faint'}>
                    {p.autoEscalate
                      ? t('mon.incidents.governanceTab.autoEscalateOn')
                      : t('mon.incidents.governanceTab.autoEscalateOff')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Runbooks Table */}
      <Panel
        title={t('mon.incidents.governanceTab.runbooksTitle')}
        actions={
          <Button
            size="xs"
            variant="primary"
            onClick={() => {
              setEditingRunbook(null);
              setRunbookModalOpen(true);
            }}
          >
            <Plus className="size-3.5" />
            <span>{t('mon.incidents.governanceTab.newRunbookBtn')}</span>
          </Button>
        }
      >
        {runbooksQuery.isPending && !runbooksQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : (
          <DataTable
            data={runbooks}
            columns={runbookColumns}
            getRowId={(r) => String(r.id)}
            onRowClick={(r) => {
              setEditingRunbook(r);
              setRunbookModalOpen(true);
            }}
            emptyMessage={t('mon.incidents.governanceTab.runbooksEmpty')}
          />
        )}
      </Panel>

      {/* Owners Table */}
      <Panel
        title={t('mon.incidents.governanceTab.ownersTitle')}
        actions={
          <Button
            size="xs"
            variant="primary"
            onClick={() => {
              setEditingOwner(null);
              setOwnerModalOpen(true);
            }}
          >
            <Plus className="size-3.5" />
            <span>{t('mon.incidents.governanceTab.newOwnerBtn')}</span>
          </Button>
        }
      >
        {ownersQuery.isPending && !ownersQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : (
          <DataTable
            data={owners}
            columns={ownerColumns}
            getRowId={(r) => String(r.id)}
            onRowClick={(r) => {
              setEditingOwner(r);
              setOwnerModalOpen(true);
            }}
            emptyMessage={t('mon.incidents.governanceTab.ownersEmpty')}
          />
        )}
      </Panel>

      {/* Dialogs */}
      <PolicyEditDialog
        policy={editingPolicy}
        open={Boolean(editingPolicy)}
        loading={updatePolicyMut.isPending}
        onOpenChange={(o) => {
          if (!o) setEditingPolicy(null);
        }}
        onSave={(severity, input) => updatePolicyMut.mutate({ severity, input })}
      />

      <RunbookFormDialog
        runbook={editingRunbook}
        open={runbookModalOpen}
        loading={createRunbookMut.isPending || updateRunbookMut.isPending}
        onOpenChange={(o) => {
          setRunbookModalOpen(o);
          if (!o) setEditingRunbook(null);
        }}
        onCreate={(input) => createRunbookMut.mutate(input)}
        onUpdate={(id, input) => updateRunbookMut.mutate({ id, input })}
      />

      <OwnerMappingFormDialog
        mapping={editingOwner}
        runbooks={runbooks}
        open={ownerModalOpen}
        loading={createOwnerMut.isPending || updateOwnerMut.isPending}
        onOpenChange={(o) => {
          setOwnerModalOpen(o);
          if (!o) setEditingOwner(null);
        }}
        onCreate={(input) => createOwnerMut.mutate(input)}
        onUpdate={(id, input) => updateOwnerMut.mutate({ id, input })}
      />

      <ConfirmDialog
        open={Boolean(deletingRunbook)}
        onOpenChange={(o) => {
          if (!o) setDeletingRunbook(null);
        }}
        title={
          deletingRunbook
            ? t('mon.incidents.governanceTab.runbookDeleteTitle', {
                code: deletingRunbook.code,
              })
            : ''
        }
        description={t('mon.incidents.governanceTab.runbookDeleteDesc')}
        confirmLabel={t('mon.incidents.common.delete')}
        tone="danger"
        loading={deleteRunbookMut.isPending}
        onConfirm={() => {
          if (deletingRunbook) deleteRunbookMut.mutate(deletingRunbook.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingOwner)}
        onOpenChange={(o) => {
          if (!o) setDeletingOwner(null);
        }}
        title={
          deletingOwner
            ? t('mon.incidents.governanceTab.ownerDeleteTitle', {
                code: deletingOwner.alertCode,
              })
            : ''
        }
        description={t('mon.incidents.governanceTab.ownerDeleteDesc')}
        confirmLabel={t('mon.incidents.common.delete')}
        tone="danger"
        loading={deleteOwnerMut.isPending}
        onConfirm={() => {
          if (deletingOwner) deleteOwnerMut.mutate(deletingOwner.id);
        }}
      />
    </div>
  );
};
