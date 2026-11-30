import { useMemo } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { useLocale } from '@core/i18n/index';
import { Badge } from '@core/ui/primitives';
import { DataTable, Panel, QueryView } from '@core/ui/blocks';
import type { ProjectFleetItem } from '../../types/packages.types';
import { useProjectFleetQuery } from './usePackages';

const col = createColumnHelper<ProjectFleetItem>();

const PRIORITY_TONE: Record<ProjectFleetItem['upgradePriority'], 'ok' | 'warn' | 'crit'> = {
  LOW: 'ok',
  MEDIUM: 'warn',
  HIGH: 'warn',
  CRITICAL: 'crit',
};

export function ProjectFleetPanel() {
  const { t } = useLocale();
  const q = useProjectFleetQuery();

  const columns = useMemo(
    () => [
      col.accessor('projectName', {
        header: t('gov.versioning.fleet.colProject'),
        cell: (c) => {
          const p = c.row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-medium text-fg">{p.projectName}</div>
              <div className="truncate font-mono text-2xs text-faint">{p.projectCode}</div>
            </div>
          );
        },
      }),
      col.accessor('environment', {
        header: t('gov.versioning.fleet.colEnv'),
        meta: { mono: true, width: '110px' },
      }),
      col.accessor('coreVersion', {
        header: t('gov.versioning.fleet.colCore'),
        cell: (c) => `${c.getValue()} / ${c.row.original.latestCoreVersion}`,
        meta: { mono: true, width: '140px' },
      }),
      col.accessor('outdatedLevel', {
        header: t('gov.versioning.fleet.colOutdated'),
        cell: (c) => (
          <Badge tone={c.getValue() === 'UP_TO_DATE' ? 'ok' : 'warn'} size="xs">
            {c.getValue()}
          </Badge>
        ),
        meta: { width: '130px' },
      }),
      col.accessor('vulnerableCount', {
        header: t('gov.versioning.fleet.colVulns'),
        cell: (c) => (
          <Badge tone={c.getValue() > 0 ? 'crit' : 'ok'} size="xs">
            {String(c.getValue())}
          </Badge>
        ),
        meta: { align: 'right', width: '90px' },
      }),
      col.accessor('upgradePriority', {
        header: t('gov.versioning.fleet.colPriority'),
        cell: (c) => (
          <Badge tone={PRIORITY_TONE[c.getValue()]} size="xs">
            {c.getValue()}
          </Badge>
        ),
        meta: { width: '100px' },
      }),
    ],
    [t],
  );

  return (
    <Panel
      className="mt-4"
      title={t('gov.versioning.fleet.title')}
      hint={t('gov.versioning.fleet.hint')}
      flush
    >
      <QueryView query={q}>
        {(data) => (
          <DataTable
            data={data.projects}
            columns={columns}
            getRowId={(p) => p.projectCode}
            maxHeight={260}
            emptyMessage={t('gov.versioning.fleet.empty')}
          />
        )}
      </QueryView>
    </Panel>
  );
}
