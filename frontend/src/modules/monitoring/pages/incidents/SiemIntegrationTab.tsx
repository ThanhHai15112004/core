import React, { useMemo, useState } from 'react';
import { FlaskConical, Save } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { ApiError } from '@core/services/api';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import {
  DataTable,
  DetailSection,
  DetailSheet,
  FilterBar,
  JsonView,
  KeyValueGrid,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  StatusBanner,
  Truncate,
  type ColumnDef,
} from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { INCIDENTS_OPS_KEYS, incidentsOpsApi } from '../../services/incidents-ops.api';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import {
  ALL_SIEM_DRIVERS,
  INCIDENTS_SETTING_KEYS,
  type SiemDispatchLogView,
  type SiemDispatchStatus,
  type SiemDriver,
  type TestSiemConnectionInput,
} from '../../types/incidents-ops.types';
import type { DynamicSettingItemDto } from '../../types/system-ops.types';
import { siemStatusTone } from './incidents-format';

const SIEM_KEYS: readonly string[] = [
  INCIDENTS_SETTING_KEYS.SIEM_ENABLED,
  INCIDENTS_SETTING_KEYS.SIEM_DRIVER,
  INCIDENTS_SETTING_KEYS.SIEM_ENDPOINT,
  INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN,
];

export const SiemIntegrationTab: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();

  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [statusFilter, setStatusFilter] = useState<'__all__' | SiemDispatchStatus>('__all__');
  const [searchText, setSearchText] = useState('');
  const [selectedLog, setSelectedLog] = useState<SiemDispatchLogView | null>(null);

  const settingsQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.dynamicSettings,
    systemOpsApi.getDynamicSettings,
    { tier: 'slow' },
  );

  const logsParams = useMemo(
    () => ({
      page: 1,
      limit: 40,
      status: statusFilter === '__all__' ? null : statusFilter,
      search: searchText.trim() || null,
    }),
    [searchText, statusFilter],
  );

  const logsQuery = useLiveQuery(
    INCIDENTS_OPS_KEYS.siemLogs(logsParams),
    () => incidentsOpsApi.listSiemLogs(logsParams),
    { tier: 'live' },
  );

  const settingsMap = useMemo(() => {
    const map = new Map<string, DynamicSettingItemDto>();
    for (const item of settingsQuery.data ?? []) {
      if (SIEM_KEYS.includes(item.key)) map.set(item.key, item);
    }
    return map;
  }, [settingsQuery.data]);

  const isForbidden =
    settingsQuery.error instanceof ApiError && settingsQuery.error.status === 403;
  const isEditable = !isForbidden && settingsMap.size > 0;

  const valOf = <T,>(key: string, fallback: T): T => {
    if (key in drafts) return drafts[key] as T;
    const remote = settingsMap.get(key);
    if (remote && remote.value !== undefined && remote.value !== null) {
      return remote.value as T;
    }
    return fallback;
  };

  const siemEnabled = Boolean(valOf<boolean>(INCIDENTS_SETTING_KEYS.SIEM_ENABLED, false));
  const siemDriver = valOf<SiemDriver>(
    INCIDENTS_SETTING_KEYS.SIEM_DRIVER,
    'internal_log',
  );
  const siemEndpoint = String(valOf<string>(INCIDENTS_SETTING_KEYS.SIEM_ENDPOINT, ''));
  const tokenConfigured = Boolean(
    settingsMap.get(INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN)?.value,
  );
  const tokenDraft =
    typeof drafts[INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN] === 'string'
      ? (drafts[INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN] as string)
      : '';

  const dirtyItems = useMemo(() => {
    const out: Array<{ key: string; value: unknown }> = [];
    for (const [k, v] of Object.entries(drafts)) {
      if (k === INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN) {
        if (typeof v === 'string' && v.trim().length > 0) {
          out.push({ key: k, value: v.trim() });
        }
        continue;
      }
      out.push({ key: k, value: v });
    }
    return out;
  }, [drafts]);

  const saveMut = useAppMutation({
    mutationFn: (items: Array<{ key: string; value: unknown }>) =>
      systemOpsApi.bulkUpdateDynamicSettings(items),
    invalidate: [
      INCIDENTS_OPS_KEYS.all,
      SYSTEM_OPS_KEYS.dynamicSettings,
      MONITORING_KEYS.overview,
    ],
    success: t('mon.incidents.siemTab.saveSuccess'),
    error: t('mon.incidents.siemTab.saveError'),
    onSuccess: () => setDrafts({}),
  });

  const testMut = useAppMutation({
    mutationFn: (input: TestSiemConnectionInput) => incidentsOpsApi.testSiemConnection(input),
    invalidate: [INCIDENTS_OPS_KEYS.all],
    success: (res) =>
      t('mon.incidents.siemTab.testSuccess', { status: res.status }),
    error: t('mon.incidents.siemTab.testError'),
  });

  const columns = useMemo<ColumnDef<SiemDispatchLogView>[]>(
    () => [
      {
        accessorKey: 'dispatchedAt',
        header: t('mon.incidents.siemTab.logCols.dispatchedAt'),
        cell: ({ row }) => <RelativeTime value={row.original.dispatchedAt} />,
      },
      {
        accessorKey: 'eventType',
        header: t('mon.incidents.siemTab.logCols.eventType'),
        meta: { mono: true },
      },
      {
        id: 'driver',
        header: t('mon.incidents.siemTab.logCols.driver'),
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-mono text-xs text-fg">{row.original.driver}</span>
            <Truncate
              text={row.original.destination}
              lines={1}
              mono
              className="max-w-56 text-2xs text-muted"
            />
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: t('mon.incidents.siemTab.logCols.status'),
        cell: ({ row }) => {
          const isLocalOnly =
            row.original.status === 'SENT' && row.original.driver === 'internal_log';
          return (
            <Badge tone={isLocalOnly ? 'info' : siemStatusTone(row.original.status)} size="xs">
              <span>
                {isLocalOnly
                  ? t('mon.incidents.siemStatus.LOCAL_LOG')
                  : t(`mon.incidents.siemStatus.${row.original.status}`)}
              </span>
            </Badge>
          );
        },
      },
      {
        accessorKey: 'httpStatus',
        header: t('mon.incidents.siemTab.logCols.httpStatus'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => row.original.httpStatus ?? NO_VALUE,
      },
      {
        accessorKey: 'attemptCount',
        header: t('mon.incidents.siemTab.logCols.attempts'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.number(row.original.attemptCount),
      },
      {
        accessorKey: 'errorMessage',
        header: t('mon.incidents.siemTab.logCols.error'),
        cell: ({ row }) =>
          row.original.errorMessage ? (
            <Truncate
              text={row.original.errorMessage}
              lines={1}
              mono
              className="max-w-56 text-crit-fg"
            />
          ) : (
            <span className="text-faint">{NO_VALUE}</span>
          ),
      },
    ],
    [f, t],
  );

  const testResult = testMut.data;
  const logs = logsQuery.data?.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title={t('mon.incidents.siemTab.configTitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="xs"
              variant="secondary"
              disabled={testMut.isPending}
              onClick={() =>
                testMut.mutate({
                  driver: siemDriver,
                  ...(siemEndpoint.trim() ? { endpoint: siemEndpoint.trim() } : {}),
                  ...(tokenDraft.trim() ? { authToken: tokenDraft.trim() } : {}),
                })
              }
            >
              <FlaskConical className="size-3.5" />
              <span>{t('mon.incidents.siemTab.testBtn')}</span>
            </Button>
            {isEditable && (
              <Button
                size="xs"
                variant="primary"
                disabled={dirtyItems.length === 0 || saveMut.isPending}
                onClick={() => saveMut.mutate(dirtyItems)}
              >
                <Save className="size-3.5" />
                <span>{t('mon.incidents.siemTab.saveBtn')}</span>
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          {isForbidden && (
            <StatusBanner
              tone="warn"
              className="mb-0"
              title={t('mon.incidents.siemTab.readOnlyHint')}
            />
          )}

          {siemDriver === 'internal_log' && (
            <StatusBanner
              tone="info"
              className="mb-0"
              title={t('mon.incidents.siemTab.internalLogNotice')}
            />
          )}

          {testResult && (
            <StatusBanner
              tone={siemStatusTone(testResult.status)}
              className="mb-0"
              title={t('mon.incidents.siemTab.testResultTitle', {
                status: testResult.status,
                httpStatus: testResult.httpStatus ?? NO_VALUE,
              })}
              description={testResult.errorMessage ?? testResult.destination}
            />
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex items-center justify-between gap-2 rounded-lg border border-border bg-panel-2/40 px-3 py-2.5 text-xs text-fg-2">
              <span>{t('mon.incidents.siemTab.fields.enabled')}</span>
              <Switch
                checked={siemEnabled}
                disabled={!isEditable}
                onCheckedChange={(checked) =>
                  setDrafts((prev) => ({
                    ...prev,
                    [INCIDENTS_SETTING_KEYS.SIEM_ENABLED]: checked,
                  }))
                }
              />
            </label>

            <div className="flex flex-col gap-1 text-xs text-muted">
              <span>{t('mon.incidents.siemTab.fields.driver')}</span>
              <Select
                value={siemDriver}
                disabled={!isEditable}
                onValueChange={(v) =>
                  setDrafts((prev) => ({
                    ...prev,
                    [INCIDENTS_SETTING_KEYS.SIEM_DRIVER]: v,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ALL_SIEM_DRIVERS.map((drv) => (
                    <SelectItem key={drv} value={drv}>
                      {t(`mon.incidents.siemDriver.${drv}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <label className="flex flex-col gap-1 text-xs text-muted">
              <span>{t('mon.incidents.siemTab.fields.endpoint')}</span>
              <Input
                value={siemEndpoint}
                disabled={!isEditable}
                placeholder={t('mon.incidents.siemTab.fields.endpointPlaceholder')}
                onChange={(e) =>
                  setDrafts((prev) => ({
                    ...prev,
                    [INCIDENTS_SETTING_KEYS.SIEM_ENDPOINT]: e.target.value,
                  }))
                }
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-muted">
              <div className="flex items-center justify-between gap-2">
                <span>{t('mon.incidents.siemTab.fields.authToken')}</span>
                <Badge tone={tokenConfigured ? 'ok' : 'unknown'} size="xs">
                  <span>
                    {tokenConfigured
                      ? t('mon.incidents.siemTab.tokenConfigured')
                      : t('mon.incidents.siemTab.tokenNotConfigured')}
                  </span>
                </Badge>
              </div>
              <Input
                type="password"
                disabled={!isEditable}
                value={tokenDraft}
                placeholder={t('mon.incidents.siemTab.fields.authTokenPlaceholder')}
                onChange={(e) =>
                  setDrafts((prev) => ({
                    ...prev,
                    [INCIDENTS_SETTING_KEYS.SIEM_AUTH_TOKEN]: e.target.value,
                  }))
                }
              />
            </label>
          </div>
        </div>
      </Panel>

      <Panel title={t('mon.incidents.siemTab.logsTitle')}>
        <FilterBar
          active={statusFilter !== '__all__' || Boolean(searchText)}
          onClear={() => {
            setStatusFilter('__all__');
            setSearchText('');
          }}
        >
          <SearchInput
            value={searchText}
            onChange={setSearchText}
            placeholder={t('mon.incidents.siemTab.logsSearchPlaceholder')}
            className="w-64"
          />
          <div className="w-40">
            <Select
              value={statusFilter}
              onValueChange={(v) =>
                setStatusFilter(v as '__all__' | SiemDispatchStatus)
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">
                  {t('mon.incidents.siemTab.allStatuses')}
                </SelectItem>
                <SelectItem value="SENT">{t('mon.incidents.siemStatus.SENT')}</SelectItem>
                <SelectItem value="FAILED">{t('mon.incidents.siemStatus.FAILED')}</SelectItem>
                <SelectItem value="SKIPPED">{t('mon.incidents.siemStatus.SKIPPED')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </FilterBar>

        {logsQuery.isPending && !logsQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : logsQuery.isError && !logsQuery.data ? (
          <PanelState
            status="error"
            error={logsQuery.error}
            onRetry={() => void logsQuery.refetch()}
          />
        ) : (
          <DataTable
            data={logs}
            columns={columns}
            getRowId={(r) => String(r.id)}
            rowTone={(r) =>
              r.status === 'SENT' && r.driver === 'internal_log' ? 'info' : siemStatusTone(r.status)
            }
            onRowClick={setSelectedLog}
            emptyMessage={t('mon.incidents.siemTab.logsEmpty')}
          />
        )}
      </Panel>

      <DetailSheet
        open={Boolean(selectedLog)}
        onOpenChange={(o) => {
          if (!o) setSelectedLog(null);
        }}
        width="lg"
        title={
          selectedLog
            ? t('mon.incidents.siemTab.payloadDrawerTitle', {
                eventType: selectedLog.eventType,
              })
            : NO_VALUE
        }
        subtitle={
          selectedLog
            ? t('mon.incidents.siemTab.payloadDrawerSubtitle', {
                driver: selectedLog.driver,
                destination: selectedLog.destination,
              })
            : undefined
        }
        status={
          selectedLog
            ? selectedLog.status === 'SENT' && selectedLog.driver === 'internal_log'
              ? {
                  tone: 'info',
                  label: t('mon.incidents.siemStatus.LOCAL_LOG'),
                }
              : {
                  tone: siemStatusTone(selectedLog.status),
                  label: t(`mon.incidents.siemStatus.${selectedLog.status}`),
                }
            : undefined
        }
      >
        {selectedLog && (
          <div className="flex flex-col gap-4">
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.incidents.siemTab.logCols.httpStatus'),
                  value: selectedLog.httpStatus ?? NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.incidents.siemTab.logCols.attempts'),
                  value: f.number(selectedLog.attemptCount),
                  mono: true,
                },
                {
                  label: t('mon.incidents.siemTab.logCols.dispatchedAt'),
                  value: f.dateTime(selectedLog.dispatchedAt, true),
                  mono: true,
                },
                {
                  label: t('mon.incidents.siemTab.logCols.error'),
                  value: selectedLog.errorMessage ?? NO_VALUE,
                  mono: true,
                },
              ]}
            />
            <DetailSection title={t('mon.incidents.siemTab.payloadSection')}>
              <JsonView value={selectedLog.payload} maxHeight={420} />
            </DetailSection>
          </div>
        )}
      </DetailSheet>
    </div>
  );
};
