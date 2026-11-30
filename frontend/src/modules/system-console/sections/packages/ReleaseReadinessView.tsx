import { useMemo, useState } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button, ToggleGroup, ToggleGroupItem } from '@core/ui/primitives';
import { DataTable, Panel, QueryView, StatGrid, StatTile } from '@core/ui/blocks';
import type {
  CoreV1ModuleEvaluation,
  PilotFeedbackItem,
  ReleaseGateCheckItem,
} from '../../types/packages.types';
import { submitPilotFeedback, updatePilotFeedbackStatus } from '../../services/packages.api';
import { usePilotFeedbacksQuery, useReleaseReadinessQuery } from './usePackages';

const gateCol = createColumnHelper<ReleaseGateCheckItem>();
const modCol = createColumnHelper<CoreV1ModuleEvaluation>();
const fbCol = createColumnHelper<PilotFeedbackItem>();

export function ReleaseReadinessView() {
  const { t } = useLocale();
  const qc = useQueryClient();
  const readinessQuery = useReleaseReadinessQuery();
  const feedbackQuery = usePilotFeedbacksQuery();

  const [scopeTab, setScopeTab] = useState<'stable' | 'optional' | 'excluded' | 'project'>('stable');
  const [projectCode, setProjectCode] = useState('admin-pilot');
  const [moduleName, setModuleName] = useState('internal-requests');
  const [severity, setSeverity] = useState<PilotFeedbackItem['severity']>('minor');
  const [category, setCategory] = useState<PilotFeedbackItem['category']>('ux');
  const [reporter, setReporter] = useState('pilot-admin');
  const [title, setTitle] = useState('');

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['console', 'versioning', 'release-readiness'] });
    void qc.invalidateQueries({ queryKey: ['console', 'versioning', 'pilot-feedback'] });
  };

  const submitMut = useMutation({
    mutationFn: () =>
      submitPilotFeedback({
        projectCode,
        moduleName: moduleName.trim() || null,
        severity,
        category,
        reporter,
        title: title.trim(),
      }),
    onSuccess: () => {
      setTitle('');
      invalidate();
    },
  });

  const resolveMut = useMutation({
    mutationFn: (id: number) =>
      updatePilotFeedbackStatus(id, {
        status: 'RESOLVED',
        resolutionNote: 'Resolved during Core V1 Pilot review',
        resolvedBy: 'console-operator',
      }),
    onSuccess: invalidate,
  });

  const gateColumns = useMemo(
    () => [
      gateCol.accessor('name', { header: 'Gate' }),
      gateCol.accessor('blocking', {
        header: 'Type',
        cell: (c) => (
          <Badge tone={c.getValue() ? 'warn' : undefined} size="xs">
            {c.getValue() ? 'BLOCKING' : 'ADVISORY'}
          </Badge>
        ),
        meta: { width: '110px' },
      }),
      gateCol.accessor('passed', {
        header: 'Status',
        cell: (c) => (
          <Badge tone={c.getValue() ? 'ok' : c.row.original.blocking ? 'crit' : 'warn'} size="xs">
            {c.getValue() ? 'PASS' : 'FAIL'}
          </Badge>
        ),
        meta: { width: '90px' },
      }),
      gateCol.accessor('detail', { header: 'Detail', meta: { truncate: true } }),
    ],
    [],
  );

  const moduleColumns = useMemo(
    () => [
      modCol.accessor('name', {
        header: 'Module',
        cell: (c) => (
          <div className="min-w-0">
            <div className="truncate font-medium text-fg">{c.row.original.displayName}</div>
            <div className="truncate font-mono text-2xs text-faint">{c.getValue()}</div>
          </div>
        ),
      }),
      modCol.accessor('version', { header: 'Version', meta: { mono: true, width: '90px' } }),
      modCol.accessor('ownerTeam', { header: 'Owner', meta: { mono: true, width: '180px' } }),
      modCol.accessor('track', {
        header: 'Track',
        cell: (c) => (
          <Badge
            tone={c.getValue() === 'stable' ? 'ok' : c.getValue() === 'excluded' ? 'crit' : 'warn'}
            size="xs"
          >
            {c.getValue()}
          </Badge>
        ),
        meta: { width: '140px' },
      }),
      modCol.display({
        id: 'notes',
        header: 'Rationale / Exclusion',
        cell: (c) => {
          const item = c.row.original;
          const text =
            item.exclusionReasons.length > 0
              ? item.exclusionReasons.join('; ')
              : (item.rationale ?? NO_VALUE);
          return <span className="text-xs text-muted">{text}</span>;
        },
      }),
    ],
    [],
  );

  const feedbackColumns = useMemo(
    () => [
      fbCol.accessor('feedbackCode', { header: 'Code', meta: { mono: true, width: '120px' } }),
      fbCol.accessor('title', {
        header: 'Feedback',
        cell: (c) => (
          <div className="min-w-0">
            <div className="truncate font-medium text-fg">{c.getValue()}</div>
            <div className="truncate font-mono text-2xs text-faint">
              {c.row.original.projectCode} · {c.row.original.moduleName ?? 'core'} · {c.row.original.reporter}
            </div>
          </div>
        ),
      }),
      fbCol.accessor('severity', {
        header: 'Severity',
        cell: (c) => (
          <Badge
            tone={
              c.getValue() === 'blocker'
                ? 'crit'
                : c.getValue() === 'major'
                  ? 'warn'
                  : undefined
            }
            size="xs"
          >
            {c.getValue().toUpperCase()}
          </Badge>
        ),
        meta: { width: '105px' },
      }),
      fbCol.accessor('status', {
        header: 'Status',
        cell: (c) => (
          <Badge tone={c.getValue() === 'RESOLVED' ? 'ok' : 'warn'} size="xs">
            {c.getValue()}
          </Badge>
        ),
        meta: { width: '115px' },
      }),
      fbCol.display({
        id: 'action',
        header: '',
        cell: (c) => {
          const item = c.row.original;
          if (item.status === 'RESOLVED' || item.status === 'WONT_FIX') {
            return <span className="text-xs text-faint">{NO_VALUE}</span>;
          }
          return (
            <Button
              size="xs"
              variant="secondary"
              disabled={resolveMut.isPending}
              onClick={() => resolveMut.mutate(item.id)}
            >
              {t('gov.versioning.release.resolve')}
            </Button>
          );
        },
        meta: { align: 'right', width: '130px' },
      }),
    ],
    [resolveMut, t],
  );

  const report = readinessQuery.data;
  const displayedModules = useMemo(() => {
    if (!report) return [];
    if (scopeTab === 'stable') return report.stableModules;
    if (scopeTab === 'optional') return report.optionalModules;
    if (scopeTab === 'excluded') return report.excludedModules;
    return report.projectModules;
  }, [report, scopeTab]);

  return (
    <div className="space-y-4">
      <StatGrid columns={4}>
        <StatTile
          label={t('gov.versioning.release.kpiStatus')}
          value={
            report
              ? report.readyForStable
                ? t('gov.versioning.release.ready')
                : t('gov.versioning.release.blocked')
              : NO_VALUE
          }
          sub={report ? `Core v${report.targetCoreVersion} (${report.releaseChannel})` : undefined}
          tone={report ? (report.readyForStable ? 'ok' : 'crit') : undefined}
          loading={readinessQuery.isPending}
        />
        <StatTile
          label={t('gov.versioning.release.kpiStable')}
          value={report ? String(report.summary.stableIncludedCount) : NO_VALUE}
          sub={
            report
              ? `${report.summary.gatesPassed}/${report.summary.gatesTotal} gates`
              : undefined
          }
          loading={readinessQuery.isPending}
        />
        <StatTile
          label={t('gov.versioning.release.kpiOptional')}
          value={report ? String(report.summary.optionalEnterpriseCount) : NO_VALUE}
          sub={report ? `Excluded: ${report.summary.excludedCount}` : undefined}
          loading={readinessQuery.isPending}
        />
        <StatTile
          label={t('gov.versioning.release.kpiBlockers')}
          value={report ? String(report.summary.openPilotBlockers) : NO_VALUE}
          tone={report && report.summary.openPilotBlockers > 0 ? 'crit' : 'ok'}
          loading={readinessQuery.isPending}
        />
      </StatGrid>

      <Panel
        title={t('gov.versioning.release.gatesTitle')}
        hint={t('gov.versioning.release.gatesHint')}
        flush
      >
        <QueryView query={readinessQuery}>
          {(data) => (
            <DataTable
              data={data.gates}
              columns={gateColumns}
              getRowId={(g) => g.id}
              maxHeight={260}
            />
          )}
        </QueryView>
      </Panel>

      <Panel
        title={t('gov.versioning.release.scopeTitle')}
        hint={t('gov.versioning.release.scopeHint')}
        actions={
          <ToggleGroup
            type="single"
            value={scopeTab}
            onValueChange={(v) =>
              v && setScopeTab(v as 'stable' | 'optional' | 'excluded' | 'project')
            }
          >
            <ToggleGroupItem value="stable">
              Stable ({report?.summary.stableIncludedCount ?? 0})
            </ToggleGroupItem>
            <ToggleGroupItem value="optional">
              Optional ({report?.summary.optionalEnterpriseCount ?? 0})
            </ToggleGroupItem>
            <ToggleGroupItem value="excluded">
              Excluded ({report?.summary.excludedCount ?? 0})
            </ToggleGroupItem>
            <ToggleGroupItem value="project">
              Sample ({report?.summary.sampleProjectModulesCount ?? 0})
            </ToggleGroupItem>
          </ToggleGroup>
        }
        flush
      >
        <QueryView query={readinessQuery}>
          {() => (
            <DataTable
              data={displayedModules}
              columns={moduleColumns}
              getRowId={(m) => `${m.type}:${m.name}`}
              maxHeight={300}
            />
          )}
        </QueryView>
      </Panel>

      <Panel
        title={t('gov.versioning.release.feedbackTitle')}
        hint={t('gov.versioning.release.feedbackHint')}
      >
        <form
          className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim().length >= 3) submitMut.mutate();
          }}
        >
          <input
            className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-fg"
            value={projectCode}
            onChange={(e) => setProjectCode(e.target.value)}
            placeholder={t('gov.versioning.release.placeholderProject')}
            required
          />
          <input
            className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-fg"
            value={moduleName}
            onChange={(e) => setModuleName(e.target.value)}
            placeholder={t('gov.versioning.release.placeholderModule')}
          />
          <select
            className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-fg"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as PilotFeedbackItem['severity'])}
          >
            <option value="blocker">{t('gov.versioning.release.severity.blocker')}</option>
            <option value="major">{t('gov.versioning.release.severity.major')}</option>
            <option value="minor">{t('gov.versioning.release.severity.minor')}</option>
            <option value="enhancement">{t('gov.versioning.release.severity.enhancement')}</option>
          </select>
          <select
            className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-fg"
            value={category}
            onChange={(e) => setCategory(e.target.value as PilotFeedbackItem['category'])}
          >
            <option value="bug">{t('gov.versioning.release.category.bug')}</option>
            <option value="rbac">{t('gov.versioning.release.category.rbac')}</option>
            <option value="integration">{t('gov.versioning.release.category.integration')}</option>
            <option value="performance">{t('gov.versioning.release.category.performance')}</option>
            <option value="ux">{t('gov.versioning.release.category.ux')}</option>
            <option value="ops">{t('gov.versioning.release.category.ops')}</option>
            <option value="docs">{t('gov.versioning.release.category.docs')}</option>
          </select>
          <input
            className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-fg sm:col-span-2"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('gov.versioning.release.placeholderTitle')}
            required
          />
          <div className="flex items-center gap-2 sm:col-span-6">
            <input
              className="w-48 rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-fg"
              value={reporter}
              onChange={(e) => setReporter(e.target.value)}
              placeholder={t('gov.versioning.release.placeholderReporter')}
              required
            />
            <Button
              type="submit"
              size="xs"
              disabled={submitMut.isPending || title.trim().length < 3}
            >
              {t('gov.versioning.release.submitFeedback')}
            </Button>
          </div>
        </form>

        <QueryView query={feedbackQuery}>
          {(data) => (
            <DataTable
              data={data.items}
              columns={feedbackColumns}
              getRowId={(item) => item.feedbackCode}
              maxHeight={240}
              emptyMessage={t('gov.versioning.release.emptyFeedback')}
            />
          )}
        </QueryView>
      </Panel>
    </div>
  );
}
