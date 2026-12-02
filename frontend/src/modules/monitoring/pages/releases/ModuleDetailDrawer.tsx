import React from 'react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge } from '@core/ui/primitives';
import { DetailSection, DetailSheet, KeyValueGrid } from '@core/ui/blocks';
import type { InstalledModuleDto, OwnershipAuditReportDto } from '../../types/system-ops.types';

export const ModuleDetailDrawer: React.FC<{
  mod: InstalledModuleDto | null;
  onClose: () => void;
}> = ({ mod, onClose }) => {
  const { t } = useLocale();
  if (!mod) return null;

  return (
    <DetailSheet
      open={Boolean(mod)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={mod.displayName}
      subtitle={`${mod.name} · v${mod.version}`}
      status={{
        tone: mod.status === 'enabled' ? 'ok' : 'unknown',
        label: t(mod.status === 'enabled' ? 'mon.releases.modules.statusEnabled' : 'mon.releases.modules.statusDisabled'),
      }}
      width="md"
    >
      <DetailSection title={t('mon.releases.modules.detailOverview')}>
        {mod.description && (
          <p className="mb-3 rounded-xl border border-border bg-panel-2/60 p-3 text-xs leading-relaxed text-fg-2">
            {mod.description}
          </p>
        )}
        <KeyValueGrid
          columns={2}
          items={[
            { label: t('mon.releases.modules.colModule'), value: mod.name, mono: true },
            { label: t('mon.releases.modules.colVersion'), value: `v${mod.version}`, mono: true },
            {
              label: t('mon.releases.modules.colType'),
              value: t(mod.type === 'core' ? 'mon.releases.modules.typeCore' : 'mon.releases.modules.typeProject'),
            },
            { label: t('mon.releases.modules.colTables'), value: String(mod.tablesCount), mono: true },
          ]}
        />
      </DetailSection>

      <DetailSection title={t('mon.releases.modules.detailDeps', { count: mod.dependencies.length })}>
        {mod.dependencies.length === 0 ? (
          <div className="text-xs text-muted">{t('mon.releases.modules.detailNoDeps')}</div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {mod.dependencies.map((dep) => (
              <Badge key={dep} tone="unknown" size="xs" className="font-mono">
                {dep}
              </Badge>
            ))}
          </div>
        )}
      </DetailSection>

      {mod.ownership && (
        <DetailSection title={t('mon.releases.modules.detailOwnership')}>
          <KeyValueGrid
            columns={2}
            items={[
              { label: t('mon.releases.modules.detailTeam'), value: mod.ownership.teamName },
              { label: t('mon.releases.modules.detailOwner'), value: mod.ownership.primaryOwner, mono: true },
              { label: t('mon.releases.modules.detailChannel'), value: mod.ownership.escalationChannel, mono: true },
              { label: t('mon.releases.modules.detailSla'), value: mod.ownership.reviewSla },
              { label: t('mon.releases.modules.detailTier'), value: mod.ownership.tier, mono: true },
            ]}
          />
        </DetailSection>
      )}
    </DetailSheet>
  );
};

export const OwnershipAuditDrawer: React.FC<{
  open: boolean;
  report: OwnershipAuditReportDto | undefined;
  onClose: () => void;
}> = ({ open, report, onClose }) => {
  const { t } = useLocale();
  if (!report) return null;

  const totalAssets = report.totalApps + report.totalPackages + report.totalModules;

  return (
    <DetailSheet
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={t('mon.releases.modules.ownershipDrawerTitle')}
      subtitle={report.codeownersPath}
      status={{
        tone: report.codeownersInSync && report.unassignedItems.length === 0 ? 'ok' : 'warn',
        label: t(report.codeownersInSync ? 'mon.releases.modules.codeownersSync' : 'mon.releases.modules.codeownersDrift'),
      }}
      width="lg"
    >
      <DetailSection title={t('mon.releases.modules.ownershipCoverage')}>
        <KeyValueGrid
          columns={2}
          items={[
            { label: t('mon.releases.modules.ownershipCoverage'), value: `${report.assignedCount}/${totalAssets}`, mono: true },
            { label: t('mon.releases.modules.ownershipTeams', { count: report.teams.length }), value: String(report.teams.length), mono: true },
            { label: t('mon.releases.modules.ownershipUnassigned', { count: report.unassignedItems.length }), value: String(report.unassignedItems.length), mono: true },
            { label: t('mon.releases.modules.ownershipMissingDocs', { count: report.missingDocs.length }), value: String(report.missingDocs.length), mono: true },
          ]}
        />
      </DetailSection>

      <DetailSection title={t('mon.releases.modules.ownershipUnassigned', { count: report.unassignedItems.length })}>
        {report.unassignedItems.length === 0 ? (
          <div className="text-xs text-ok-fg">{t('mon.releases.modules.ownershipAllAssigned')}</div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {report.unassignedItems.map((item) => (
              <Badge key={item} tone="warn" size="xs" className="font-mono">
                {item}
              </Badge>
            ))}
          </div>
        )}
      </DetailSection>

      {report.missingDocs.length > 0 && (
        <DetailSection title={t('mon.releases.modules.ownershipMissingDocs', { count: report.missingDocs.length })}>
          <ul className="flex flex-col gap-1 rounded-xl border border-border bg-panel-2/60 p-3 font-mono text-xs text-muted">
            {report.missingDocs.map((doc) => (
              <li key={doc} className="truncate">
                {doc}
              </li>
            ))}
          </ul>
        </DetailSection>
      )}

      <DetailSection title={t('mon.releases.modules.ownershipTeams', { count: report.teams.length })}>
        <ul className="flex flex-col gap-2">
          {report.teams.map((team) => (
            <li key={team.handle} className="rounded-xl border border-border bg-panel-2/60 p-3 text-xs shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-fg">{team.name}</span>
                <span className="font-mono text-2xs text-primary-hover">{team.handle}</span>
              </div>
              <p className="mt-1 text-muted">{team.domain}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-2xs text-faint">
                <span className="font-mono">{team.escalationChannel || NO_VALUE}</span>
                <span>{team.reviewSla}</span>
              </div>
            </li>
          ))}
        </ul>
      </DetailSection>
    </DetailSheet>
  );
};
