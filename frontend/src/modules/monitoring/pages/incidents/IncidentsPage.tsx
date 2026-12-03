import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { PageHeader, PageTabs, PanelState, type PageTab } from '@core/ui/blocks';
import { MONITORING_KEYS, useMonitoring } from '../../context/monitoring-context';
import { INCIDENTS_OPS_KEYS, incidentsOpsApi } from '../../services/incidents-ops.api';
import type {
  IncidentSeverity,
  IncidentView,
} from '../../types/incidents-ops.types';
import { ActiveIncidentsTab, type IncidentQuickPreset } from './ActiveIncidentsTab';
import { GovernanceTab } from './GovernanceTab';
import { IncidentSettingsDrawer } from './IncidentSettingsDrawer';
import { IncidentWarRoomDrawer } from './IncidentWarRoomDrawer';
import {
  IncidentWorkflowDialogs,
  type IncidentWorkflowDialogMode,
} from './IncidentWorkflowDialogs';
import { IncidentsHeaderStrip } from './IncidentsHeaderStrip';
import { PostmortemEditorDrawer } from './PostmortemEditorDrawer';
import { PostmortemsNoiseTab } from './PostmortemsNoiseTab';
import { SiemIntegrationTab } from './SiemIntegrationTab';

type IncidentsTabId = 'active' | 'postmortems' | 'governance' | 'siem';

export const IncidentsPage: React.FC = () => {
  const { t } = useLocale();
  const { openDeclareIncident } = useMonitoring();

  const [activeTab, setActiveTab] = useState<IncidentsTabId>('active');
  const [preset, setPreset] = useState<IncidentQuickPreset>('open');
  const [selectedIncidentId, setSelectedIncidentId] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [workflowState, setWorkflowState] = useState<{
    incident: Pick<
      IncidentView,
      'id' | 'incidentCode' | 'ownerUserId' | 'mitigationSummary' | 'rootCause'
    >;
    mode: Exclude<IncidentWorkflowDialogMode, null>;
  } | null>(null);

  const [pmTarget, setPmTarget] = useState<Pick<
    IncidentView,
    'id' | 'incidentCode' | 'title' | 'rootCause'
  > | null>(null);

  const overviewQuery = useLiveQuery(
    INCIDENTS_OPS_KEYS.overview,
    incidentsOpsApi.getOverview,
  );

  const ackMut = useAppMutation({
    mutationFn: (vars: { id: number; note?: string }) =>
      incidentsOpsApi.acknowledge(vars.id, vars.note),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (res) =>
      t('mon.incidents.dialogs.ackSuccess', { code: res.incidentCode }),
    error: t('mon.incidents.dialogs.actionError'),
    onSuccess: () => setWorkflowState(null),
  });

  const mitigateMut = useAppMutation({
    mutationFn: (vars: { id: number; mitigationSummary: string }) =>
      incidentsOpsApi.mitigate(vars.id, {
        mitigationSummary: vars.mitigationSummary,
      }),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (res) =>
      t('mon.incidents.dialogs.mitigateSuccess', { code: res.incidentCode }),
    error: t('mon.incidents.dialogs.actionError'),
    onSuccess: () => setWorkflowState(null),
  });

  const resolveMut = useAppMutation({
    mutationFn: (vars: {
      id: number;
      rootCause: string;
      mitigationSummary: string;
      resolutionNote?: string;
    }) =>
      incidentsOpsApi.resolve(vars.id, {
        rootCause: vars.rootCause,
        mitigationSummary: vars.mitigationSummary,
        resolutionNote: vars.resolutionNote,
      }),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (res) =>
      t('mon.incidents.dialogs.resolveSuccess', { code: res.incidentCode }),
    error: t('mon.incidents.dialogs.actionError'),
    onSuccess: () => setWorkflowState(null),
  });

  const closeMut = useAppMutation({
    mutationFn: (vars: { id: number; note?: string }) =>
      incidentsOpsApi.close(vars.id, vars.note),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (res) =>
      t('mon.incidents.dialogs.closeSuccess', { code: res.incidentCode }),
    error: t('mon.incidents.dialogs.actionError'),
    onSuccess: () => setWorkflowState(null),
  });

  const assignMut = useAppMutation({
    mutationFn: (vars: { id: number; ownerUserId: number; note?: string }) =>
      incidentsOpsApi.assignOwner(vars.id, {
        ownerUserId: vars.ownerUserId,
        note: vars.note,
      }),
    invalidate: [INCIDENTS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (res) =>
      t('mon.incidents.dialogs.assignSuccess', { code: res.incidentCode }),
    error: t('mon.incidents.dialogs.actionError'),
    onSuccess: () => setWorkflowState(null),
  });

  const overview = overviewQuery.data;
  const openCount = overview?.openTotal ?? 0;
  const siemFailed = overview?.siem.failedLast24h ?? 0;

  const tabs = useMemo<PageTab<IncidentsTabId>[]>(
    () => [
      {
        id: 'active',
        label: t('mon.incidents.tabs.active'),
        icon: ShieldAlert,
        count: openCount > 0 ? openCount : undefined,
        countTone:
          (overview?.slaBreachedCount ?? 0) > 0 || (overview?.openBySeverity.P1 ?? 0) > 0
            ? 'crit'
            : 'warn',
      },
      {
        id: 'postmortems',
        label: t('mon.incidents.tabs.postmortems'),
        icon: FileText,
        count:
          (overview?.repeatedIncidentsCount ?? 0) > 0
            ? overview?.repeatedIncidentsCount
            : undefined,
        countTone: 'warn',
      },
      {
        id: 'governance',
        label: t('mon.incidents.tabs.governance'),
        icon: BookOpen,
      },
      {
        id: 'siem',
        label: t('mon.incidents.tabs.siem'),
        icon: Radio,
        count: siemFailed > 0 ? siemFailed : undefined,
        countTone: 'crit',
      },
    ],
    [
      openCount,
      overview?.openBySeverity.P1,
      overview?.repeatedIncidentsCount,
      overview?.slaBreachedCount,
      siemFailed,
      t,
    ],
  );

  if (overviewQuery.isError && !overview) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t('mon.incidents.title')} icon={ShieldAlert} />
        <PanelState
          status="error"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  const handleQuickSeverity = (sev: IncidentSeverity) => {
    if (sev === 'P1') setPreset('p1');
    else if (sev === 'P2') setPreset('p2');
    else setPreset('open');
    setActiveTab('active');
  };

  return (
    <div className="flex flex-col gap-3">
      <IncidentsHeaderStrip
        overview={overview}
        loading={overviewQuery.isPending}
        onQuickSeverity={handleQuickSeverity}
        onQuickSlaBreached={() => {
          setPreset('breached');
          setActiveTab('active');
        }}
        onDeclareIncident={openDeclareIncident}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <PageTabs
        tabs={tabs}
        value={activeTab}
        onChange={setActiveTab}
        className="mb-0"
      />

      {activeTab === 'active' && (
        <ActiveIncidentsTab
          preset={preset}
          onPresetChange={setPreset}
          selectedIncidentId={selectedIncidentId}
          onSelectIncident={setSelectedIncidentId}
        />
      )}

      {activeTab === 'postmortems' && (
        <PostmortemsNoiseTab
          onSelectIncident={(id) => {
            setSelectedIncidentId(id);
            setActiveTab('active');
          }}
          onEditPostmortem={(pm) =>
            setPmTarget({
              id: pm.incidentId,
              incidentCode: pm.incidentCode,
              title: pm.title,
              rootCause: pm.rootCauseAnalysis,
            })
          }
        />
      )}

      {activeTab === 'governance' && <GovernanceTab />}

      {activeTab === 'siem' && <SiemIntegrationTab />}

      {/* War-Room 2-Column Drawer */}
      <IncidentWarRoomDrawer
        incidentId={selectedIncidentId}
        open={Boolean(selectedIncidentId)}
        onOpenChange={(o) => {
          if (!o) setSelectedIncidentId(null);
        }}
        onOpenWorkflow={(incident, mode) => setWorkflowState({ incident, mode })}
        onOpenPostmortem={(incident) =>
          setPmTarget({
            id: incident.id,
            incidentCode: incident.incidentCode,
            title: incident.title,
            rootCause: incident.rootCause,
          })
        }
        onManageRunbooks={() => {
          setSelectedIncidentId(null);
          setActiveTab('governance');
        }}
      />

      <PostmortemEditorDrawer
        incidentId={pmTarget?.id ?? null}
        incidentHint={pmTarget}
        open={Boolean(pmTarget)}
        onOpenChange={(o) => {
          if (!o) setPmTarget(null);
        }}
      />

      <IncidentSettingsDrawer open={settingsOpen} onOpenChange={setSettingsOpen} />

      <IncidentWorkflowDialogs
        incident={workflowState?.incident ?? null}
        mode={workflowState?.mode ?? null}
        loading={
          ackMut.isPending ||
          mitigateMut.isPending ||
          resolveMut.isPending ||
          closeMut.isPending ||
          assignMut.isPending
        }
        onOpenChange={(o) => {
          if (!o) setWorkflowState(null);
        }}
        onAck={(id, note) => ackMut.mutate({ id, note })}
        onMitigate={(id, mitigationSummary) =>
          mitigateMut.mutate({ id, mitigationSummary })
        }
        onResolve={(id, payload) => resolveMut.mutate({ id, ...payload })}
        onCloseIncident={(id, note) => closeMut.mutate({ id, note })}
        onAssignOwner={(id, ownerUserId, note) =>
          assignMut.mutate({ id, ownerUserId, note })
        }
      />
    </div>
  );
};
