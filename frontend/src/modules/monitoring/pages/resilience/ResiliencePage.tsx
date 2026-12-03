import React, { useMemo, useState } from 'react';
import { Layers, Network } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  ConfirmDialog,
  PageHeader,
  PageTabs,
  PanelState,
  type PageTab,
} from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { HTTP_CLIENT_OPS_KEYS, httpClientOpsApi } from '../../services/http-client-ops.api';
import type { HttpClientServiceOverviewDto } from '../../types/http-client-ops.types';
import { ResilienceHeaderStrip } from './ResilienceHeaderStrip';
import { ResilienceLayersTab, type ResilienceSettingsTabId } from './ResilienceLayersTab';
import { ResilienceServicesTab } from './ResilienceServicesTab';
import { ResilienceSettingsDrawer } from './ResilienceSettingsDrawer';
import { ServiceDetailDrawer } from './ServiceDetailDrawer';

type ResilienceTabId = 'services' | 'layers';

export const ResiliencePage: React.FC = () => {
  const { t } = useLocale();

  const [activeTab, setActiveTab] = useState<ResilienceTabId>('services');
  const [selectedServiceName, setSelectedServiceName] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<ResilienceSettingsTabId>('api');
  const [resetTargetService, setResetTargetService] = useState<string | null>(null);
  const [resetAllOpen, setResetAllOpen] = useState(false);

  const overviewQuery = useLiveQuery(
    HTTP_CLIENT_OPS_KEYS.overview,
    httpClientOpsApi.getOverview,
  );

  const configQuery = useLiveQuery(
    HTTP_CLIENT_OPS_KEYS.config,
    httpClientOpsApi.getConfig,
    { tier: 'slow' },
  );

  const resetOneMut = useAppMutation({
    mutationFn: (service: string) => httpClientOpsApi.resetCircuit(service),
    invalidate: [HTTP_CLIENT_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (_res, service) => t('mon.resilience.confirmReset.successSingle', { service }),
    error: t('mon.resilience.confirmReset.error'),
    onSuccess: () => {
      setResetTargetService(null);
    },
  });

  const resetAllMut = useAppMutation({
    mutationFn: () => httpClientOpsApi.resetAllCircuits(),
    invalidate: [HTTP_CLIENT_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (res) => t('mon.resilience.confirmReset.successAll', { count: res.resetCount }),
    error: t('mon.resilience.confirmReset.error'),
    onSuccess: () => {
      setResetAllOpen(false);
    },
  });

  const overview = overviewQuery.data;
  const opsResetEnabled = Boolean(configQuery.data?.opsResetEnabled);

  const selectedService = useMemo<HttpClientServiceOverviewDto | null>(() => {
    if (!selectedServiceName || !overview) return null;
    return overview.services.find((s) => s.service === selectedServiceName) ?? null;
  }, [selectedServiceName, overview]);

  const issueCount =
    (overview?.totals.openCircuits ?? 0) + (overview?.totals.activeRetryStorms ?? 0);
  const resettableCount =
    (overview?.totals.openCircuits ?? 0) + (overview?.totals.halfOpenCircuits ?? 0);

  const tabs = useMemo<PageTab<ResilienceTabId>[]>(
    () => [
      {
        id: 'services',
        label: t('mon.resilience.tabs.services'),
        icon: Network,
        count: issueCount > 0 ? issueCount : undefined,
        countTone: (overview?.totals.openCircuits ?? 0) > 0 ? 'crit' : 'warn',
      },
      {
        id: 'layers',
        label: t('mon.resilience.tabs.layers'),
        icon: Layers,
      },
    ],
    [t, issueCount, overview?.totals.openCircuits],
  );

  const handleOpenSettingsTab = (tab: ResilienceSettingsTabId) => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  if (overviewQuery.isError && !overview) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t('mon.resilience.title')} icon={Network} />
        <PanelState
          status="error"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ResilienceHeaderStrip
        overview={overview}
        loading={overviewQuery.isPending}
        opsResetEnabled={opsResetEnabled}
        resettingAll={resetAllMut.isPending}
        onResetAll={() => setResetAllOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <PageTabs tabs={tabs} value={activeTab} onChange={setActiveTab} className="mb-0" />

      {activeTab === 'services' && (
        <ResilienceServicesTab
          overview={overview}
          loading={overviewQuery.isPending}
          opsResetEnabled={opsResetEnabled}
          selectedServiceName={selectedServiceName}
          onSelectService={(svc) => setSelectedServiceName(svc.service)}
          onRequestResetOne={(name) => setResetTargetService(name)}
          onRequestResetAll={() => setResetAllOpen(true)}
        />
      )}

      {activeTab === 'layers' && (
        <ResilienceLayersTab
          fallbackResilience={overview?.resilience}
          onEditLayer={handleOpenSettingsTab}
        />
      )}

      <ServiceDetailDrawer
        service={selectedService}
        config={configQuery.data}
        opsResetEnabled={opsResetEnabled}
        open={Boolean(selectedService)}
        onOpenChange={(o) => {
          if (!o) setSelectedServiceName(null);
        }}
        onRequestReset={(name) => setResetTargetService(name)}
      />

      <ResilienceSettingsDrawer
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        activeTab={settingsTab}
        onTabChange={setSettingsTab}
        config={configQuery.data}
        resilience={overview?.resilience}
      />

      <ConfirmDialog
        open={Boolean(resetTargetService)}
        onOpenChange={(o) => {
          if (!o) setResetTargetService(null);
        }}
        title={t('mon.resilience.confirmReset.singleTitle', {
          service: resetTargetService ?? NO_VALUE,
        })}
        description={t('mon.resilience.confirmReset.singleDesc')}
        impact={[
          t('mon.resilience.confirmReset.singleImpact1'),
          t('mon.resilience.confirmReset.singleImpact2'),
        ]}
        confirmLabel={t('mon.resilience.confirmReset.singleConfirmBtn')}
        tone="primary"
        loading={resetOneMut.isPending}
        onConfirm={() => {
          if (resetTargetService) {
            resetOneMut.mutate(resetTargetService);
          }
        }}
      />

      <ConfirmDialog
        open={resetAllOpen}
        onOpenChange={setResetAllOpen}
        title={t('mon.resilience.confirmReset.allTitle', { count: resettableCount })}
        description={t('mon.resilience.confirmReset.allDesc')}
        impact={[
          t('mon.resilience.confirmReset.allImpact1'),
          t('mon.resilience.confirmReset.allImpact2'),
        ]}
        confirmLabel={t('mon.resilience.confirmReset.allConfirmBtn')}
        tone="primary"
        loading={resetAllMut.isPending}
        onConfirm={() => resetAllMut.mutate()}
      />
    </div>
  );
};
