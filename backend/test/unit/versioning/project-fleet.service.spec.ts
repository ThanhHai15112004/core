import { describe, it, expect } from '@jest/globals';
import { ProjectFleetService, VersionCatalogService } from '@modules/system-ops/index.js';
import type { CoreReleaseCatalog } from '@packages/kernel/index.js';

type ProjectRepoParam = ConstructorParameters<typeof ProjectFleetService>[1];

const SAMPLE_CATALOG: CoreReleaseCatalog = {
  schemaVersion: '1.0.0',
  generatedAt: '2026-11-30T00:00:00.000Z',
  latestCoreVersion: '1.2.0',
  coreReleases: [
    {
      version: '0.8.0',
      releasedAt: '2025-01-01T00:00:00.000Z',
      channel: 'stable',
      eolAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  compatibilityMatrix: [],
  modules: {},
  securityAdvisories: [
    {
      id: 'ADV-CRIT-1',
      targetType: 'CORE',
      targetName: 'core',
      affectedRange: '<1.0.0',
      fixedVersion: '1.0.0',
      severity: 'CRITICAL',
      title: 'Critical core vuln',
      description: 'Upgrade to 1.0.0+',
    },
  ],
};

describe('ProjectFleetService', () => {
  it('classifies outdated levels, matches advisories, and prioritizes critical projects first', async () => {
    const storedRows: Array<Record<string, unknown>> = [
      {
        projectCode: 'proj-new',
        projectName: 'New Portal',
        environment: 'production',
        repositoryUrl: null,
        ownerTeam: 'Team A',
        coreVersion: '1.2.0',
        moduleVersionsJson: '{}',
        outdatedLevel: 'UP_TO_DATE',
        vulnerableCount: 0,
        upgradePriority: 'LOW',
        advisoriesJson: '[]',
        notes: null,
        lastReportedAt: new Date(),
      },
      {
        projectCode: 'proj-old-vuln',
        projectName: 'Legacy LMS',
        environment: 'production',
        repositoryUrl: null,
        ownerTeam: 'Team B',
        coreVersion: '0.8.0',
        moduleVersionsJson: '{}',
        outdatedLevel: 'EOL',
        vulnerableCount: 1,
        upgradePriority: 'CRITICAL',
        advisoriesJson: JSON.stringify(SAMPLE_CATALOG.securityAdvisories),
        notes: null,
        lastReportedAt: new Date(),
      },
    ];

    const catalogSvc = {
      loadCatalog: () => SAMPLE_CATALOG,
      readProjectState: () => ({ manifest: { name: 'core-backend', coreVersion: '1.2.0' } }),
      discoverModules: () => [],
    } as unknown as VersionCatalogService;

    const repo = {
      listAllSafe: async () => storedRows,
      findByProjectCodeSafe: async () => null,
      saveSafe: async (d: Record<string, unknown>) => d,
    } as unknown as ProjectRepoParam;

    const fleetSvc = new ProjectFleetService(catalogSvc, repo);
    const risk = fleetSvc.evaluateProjectRisk(
      { coreVersion: '0.9.0', moduleVersions: {} },
      SAMPLE_CATALOG,
    );
    expect(risk.upgradePriority).toBe('CRITICAL');
    expect(risk.vulnerableCount).toBe(1);
    expect(risk.outdatedLevel).toBe('MAJOR_BEHIND');

    const minorRisk = fleetSvc.evaluateProjectRisk(
      { coreVersion: '1.1.0', moduleVersions: {} },
      SAMPLE_CATALOG,
    );
    expect(minorRisk.outdatedLevel).toBe('MINOR_BEHIND');
    expect(minorRisk.upgradePriority).toBe('MEDIUM');

    const summary = await fleetSvc.listProjects();
    expect(summary.criticalCount).toBe(1);
    expect(summary.projects[0]?.projectCode).toBe('proj-old-vuln');
  });
});
