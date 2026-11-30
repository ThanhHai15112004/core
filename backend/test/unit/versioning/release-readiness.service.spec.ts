import { describe, expect, it } from '@jest/globals';
import {
  ModuleOwnershipService,
  PilotFeedbackService,
  ProjectFleetService,
  ReleaseReadinessService,
  VersionCatalogService,
} from '@modules/system-ops/index.js';
import type { CorePilotFeedbackRepository } from '@modules/system-ops/repositories/core-pilot-feedback.repository.js';
import type { CoreProjectVersionRepository } from '@modules/system-ops/repositories/core-project-version.repository.js';

function createOfflineProjectRepo(): CoreProjectVersionRepository {
  return {
    isDatabaseReady: () => false,
    findByProjectCodeSafe: async () => null,
    saveSafe: async () => null,
    listAllSafe: async () => [],
  } as unknown as CoreProjectVersionRepository;
}

function createOfflineFeedbackRepo(): CorePilotFeedbackRepository {
  return {
    isDatabaseReady: () => false,
    findByCodeOrIdSafe: async () => null,
    saveSafe: async () => null,
    listAllSafe: async () => [],
  } as unknown as CorePilotFeedbackRepository;
}

describe('ReleaseReadinessService & PilotFeedbackService (Section 15.7)', () => {
  const buildServices = () => {
    const catalogService = new VersionCatalogService();
    const ownershipService = new ModuleOwnershipService();
    const fleetService = new ProjectFleetService(catalogService, createOfflineProjectRepo());
    const feedbackService = new PilotFeedbackService(createOfflineFeedbackRepo());
    const readinessService = new ReleaseReadinessService(
      catalogService,
      ownershipService,
      fleetService,
      feedbackService,
    );
    return { feedbackService, readinessService };
  };

  it('passes all Core V1 Stable release gates when there are zero open pilot blockers', async () => {
    const { readinessService } = buildServices();
    const report = await readinessService.evaluateCoreV1Readiness();

    expect(report.targetCoreVersion).toBe('1.0.0');
    expect(report.readyForStable).toBe(true);
    expect(report.blockingFailures).toEqual([]);
    expect(report.summary.stableIncludedCount).toBeGreaterThanOrEqual(45);
    expect(report.summary.optionalEnterpriseCount).toBeGreaterThanOrEqual(5);
    expect(report.summary.excludedCount).toBe(0);
    expect(report.projectModules.some((m) => m.name === 'internal-requests')).toBe(true);
  });

  it('blocks Core V1 Stable release and excludes a module when an open pilot blocker exists, then recovers once resolved', async () => {
    const { feedbackService, readinessService } = buildServices();

    const blocker = await feedbackService.submitFeedback({
      projectCode: 'admin-pilot',
      moduleName: 'files',
      severity: 'blocker',
      category: 'integration',
      reporter: 'pilot-qa',
      title: 'Upload fails on large PDF attachment',
    });

    expect(blocker.status).toBe('OPEN');
    expect(blocker.severity).toBe('blocker');

    const blockedReport = await readinessService.evaluateCoreV1Readiness();
    expect(blockedReport.readyForStable).toBe(false);
    expect(blockedReport.summary.openPilotBlockers).toBe(1);
    expect(blockedReport.excludedModules.some((m) => m.name === 'files')).toBe(true);
    expect(
      blockedReport.excludedModules
        .find((m) => m.name === 'files')
        ?.exclusionReasons.some((r) => r.includes('blocker')),
    ).toBe(true);

    await feedbackService.updateStatus(blocker.feedbackCode, {
      status: 'RESOLVED',
      resolutionNote: 'Increased streaming buffer and verified PDF upload',
      resolvedBy: 'core-team',
    });

    const recoveredReport = await readinessService.evaluateCoreV1Readiness();
    expect(recoveredReport.readyForStable).toBe(true);
    expect(recoveredReport.summary.openPilotBlockers).toBe(0);
    expect(recoveredReport.stableModules.some((m) => m.name === 'files')).toBe(true);
  });
});
