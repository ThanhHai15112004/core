import { useMemo, useState } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { ArrowUpRight } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { useFormat } from '@core/hooks/useFormat';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import { DataTable, Panel, QueryView, StatGrid, StatTile } from '@core/ui/blocks';
import type {
  DeprecationStatusItem,
  ModuleCompatibilityRow,
  UpgradePreviewReport,
} from '../../types/packages.types';
import { previewUpgrade } from '../../services/packages.api';
import {
  useDeprecationsQuery,
  useProjectFleetQuery,
  useVersionMatrixQuery,
  useVersionUpdatesQuery,
} from './usePackages';
import { ProjectFleetPanel } from './ProjectFleetPanel';
import { UpgradePreviewSheet } from './UpgradePreviewSheet';

const matrixCol = createColumnHelper<ModuleCompatibilityRow>();
const depCol = createColumnHelper<DeprecationStatusItem>();

export function VersionsUpgradesView() {
  const { t } = useLocale();
  const f = useFormat();
  const matrixQ = useVersionMatrixQuery();
  const updatesQ = useVersionUpdatesQuery();
  const depQ = useDeprecationsQuery();
  const fleetQ = useProjectFleetQuery();
  const [preview, setPreview] = useState<UpgradePreviewReport | null>(null);

  const previewMut = useAppMutation<
    { targetType: 'CORE' | 'MODULE'; targetName: string; toVersion?: string },
    UpgradePreviewReport
  >({
    mutationFn: (payload) => previewUpgrade(payload),
    success: false,
    error: t('gov.versioning.preview.applyFail'),
    onSuccess: (report) => setPreview(report),
  });

  const matrixColumns = useMemo(
    () => [
      matrixCol.accessor('displayName', {
        header: t('gov.versioning.matrix.colModule'),
        cell: (c) => {
          const r = c.row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-medium text-fg">{r.displayName}</div>
              <div className="truncate font-mono text-2xs text-faint">{r.name}</div>
            </div>
          );
        },
      }),
      matrixCol.accessor('installedVersion', {
        header: t('gov.versioning.matrix.colInstalled'),
        meta: { mono: true, width: '100px' },
      }),
      matrixCol.accessor('compatibleCoreRange', {
        header: t('gov.versioning.matrix.colCoreRange'),
        meta: { mono: true, width: '110px' },
      }),
      matrixCol.accessor('compatibilityStatus', {
        header: t('gov.versioning.matrix.colStatus'),
        cell: (c) => (
          <Badge tone={c.getValue() === 'COMPATIBLE' ? 'ok' : 'crit'} size="xs">
            {c.getValue()}
          </Badge>
        ),
        meta: { width: '130px' },
      }),
      matrixCol.accessor('latestAvailableVersion', {
        header: t('gov.versioning.matrix.colLatest'),
        cell: (c) => {
          const r = c.row.original;
          if (!r.latestAvailableVersion) return NO_VALUE;
          return r.updateAvailable
            ? `${r.latestAvailableVersion} (${r.bumpType})`
            : r.latestAvailableVersion;
        },
        meta: { mono: true, width: '150px' },
      }),
      matrixCol.display({
        id: 'actions',
        header: t('gov.versioning.matrix.colAction'),
        cell: (c) => {
          const r = c.row.original;
          return (
            <Button
              size="xs"
              variant="outline"
              disabled={previewMut.isPending}
              onClick={() =>
                previewMut.mutate({
                  targetType: 'MODULE',
                  targetName: r.name,
                  toVersion: r.latestAvailableVersion ?? r.installedVersion,
                })
              }
            >
              <ArrowUpRight />
              {t('gov.versioning.matrix.preview')}
            </Button>
          );
        },
        meta: { align: 'right', width: '150px' },
      }),
    ],
    [t, previewMut],
  );

  const depColumns = useMemo(
    () => [
      depCol.accessor('code', {
        header: t('gov.versioning.deprecations.colCode'),
        meta: { mono: true, width: '180px' },
      }),
      depCol.accessor('target', {
        header: t('gov.versioning.deprecations.colTarget'),
        meta: { mono: true, truncate: true },
      }),
      depCol.display({
        id: 'sunset',
        header: t('gov.versioning.deprecations.colSunset'),
        cell: (c) => {
          const d = c.row.original;
          return `${d.sunsetAt.slice(0, 10)} (${t('gov.versioning.deprecations.daysLeft', {
            days: d.daysRemaining,
          })})`;
        },
        meta: { mono: true, width: '160px' },
      }),
      depCol.accessor('replacement', {
        header: t('gov.versioning.deprecations.colReplacement'),
        cell: (c) => c.getValue() ?? NO_VALUE,
        meta: { mono: true, truncate: true },
      }),
      depCol.accessor('status', {
        header: t('gov.versioning.deprecations.colStatus'),
        cell: (c) => (
          <Badge tone={c.getValue() === 'ACTIVE_WARNING' ? 'warn' : 'crit'} size="xs">
            {c.getValue()}
          </Badge>
        ),
        meta: { width: '130px' },
      }),
    ],
    [t],
  );

  const m = matrixQ.data;
  const u = updatesQ.data;
  const fleet = fleetQ.data;
  const highCritical = fleet ? fleet.criticalCount + fleet.highCount : null;

  return (
    <>
      <StatGrid columns={4}>
        <StatTile
          label={t('gov.versioning.kpi.coreVersion')}
          value={m ? `v${m.coreVersion}` : NO_VALUE}
          sub={m ? t('gov.versioning.kpi.latestCore', { version: m.latestCoreVersion }) : undefined}
          loading={matrixQ.isPending}
        />
        <StatTile
          label={t('gov.versioning.kpi.updatable')}
          value={u ? f.number(u.upgradableCount) : NO_VALUE}
          tone={u && u.upgradableCount > 0 ? 'warn' : 'ok'}
          loading={updatesQ.isPending}
        />
        <StatTile
          label={t('gov.versioning.kpi.deprecations')}
          value={depQ.data ? f.number(depQ.data.length) : NO_VALUE}
          tone={depQ.data && depQ.data.length > 0 ? 'warn' : 'ok'}
          loading={depQ.isPending}
        />
        <StatTile
          label={t('gov.versioning.kpi.priorityProjects')}
          value={highCritical !== null ? f.number(highCritical) : NO_VALUE}
          tone={highCritical && highCritical > 0 ? 'crit' : 'ok'}
          loading={fleetQ.isPending}
        />
      </StatGrid>

      <Panel
        title={t('gov.versioning.matrix.title')}
        hint={t('gov.versioning.matrix.hint')}
        flush
        actions={
          u?.coreUpdate ? (
            <Button
              size="xs"
              disabled={previewMut.isPending}
              onClick={() =>
                previewMut.mutate({
                  targetType: 'CORE',
                  targetName: 'core',
                  toVersion: u.coreUpdate!.latestVersion,
                })
              }
            >
              <ArrowUpRight />
              {t('gov.versioning.matrix.preview')} ({u.coreUpdate.latestVersion})
            </Button>
          ) : undefined
        }
      >
        <QueryView query={matrixQ}>
          {(data) => (
            <DataTable
              data={data.modules}
              columns={matrixColumns}
              getRowId={(r) => r.name}
              maxHeight={300}
              emptyMessage={t('gov.versioning.matrix.empty')}
            />
          )}
        </QueryView>
      </Panel>

      <Panel
        className="mt-4"
        title={t('gov.versioning.deprecations.title')}
        hint={t('gov.versioning.deprecations.hint')}
        flush
      >
        <QueryView query={depQ}>
          {(rows) => (
            <DataTable
              data={rows}
              columns={depColumns}
              getRowId={(r) => r.code}
              maxHeight={220}
              emptyMessage={t('gov.versioning.deprecations.empty')}
            />
          )}
        </QueryView>
      </Panel>

      <ProjectFleetPanel />

      <UpgradePreviewSheet
        preview={preview}
        onClose={() => setPreview(null)}
        onUpgraded={() => {
          void matrixQ.refetch();
          void updatesQ.refetch();
          void fleetQ.refetch();
        }}
      />
    </>
  );
}
