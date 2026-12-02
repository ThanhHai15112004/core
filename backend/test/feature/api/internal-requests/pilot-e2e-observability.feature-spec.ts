import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { SYSTEM_OPS_ROUTES, SYSTEM_VERSIONING_ROUTES } from '@modules/system-ops/index.js';
import { INTERNAL_REQUESTS_ROUTES } from '@project-modules/internal-requests/index.js';
import { actingAs } from '../../../concerns/permission.concern.js';
import { createTestApp, type TestAppContext } from '../../../concerns/test-app.concern.js';

describe('Feature: Core V1 Pilot E2E — RBAC, Operations Console, Release Readiness & Error Observability', () => {
  let context: TestAppContext;

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    if (context) {
      await context.close();
    }
  });

  it('rejects unauthenticated access (401) and missing RBAC permissions (403) on /internal-requests with request tracing', async () => {
    const unauth = await context.injectJson({
      method: 'GET',
      url: `/${INTERNAL_REQUESTS_ROUTES.PREFIX}`,
    });
    expect(unauth.status).toBe(401);
    expect(unauth.body.success).toBe(false);
    expect(unauth.headers['x-request-id']).toBeDefined();

    const viewerSession = actingAs(context.app, {
      id: 999,
      email: 'viewer@pilot.local',
      roles: ['viewer'],
      permissions: ['users.read'],
    });
    const forbidden = await context.injectJson({
      method: 'GET',
      url: `/${INTERNAL_REQUESTS_ROUTES.PREFIX}`,
      headers: viewerSession.headers,
    });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.success).toBe(false);
    expect(forbidden.headers['x-request-id']).toBeDefined();
  });

  it('allows authorized access to /internal-requests/import/template and returns structured error envelope + correlation headers on invalid body (400)', async () => {
    const adminSession = actingAs(context.app, {
      id: 1,
      email: 'admin@pilot.local',
      roles: ['super_admin'],
      permissions: [
        'internal-requests.read',
        'internal-requests.create',
        'internal-requests.import',
      ],
    });

    const tplRes = await context.injectJson<{
      fileName: string;
      format: string;
      csvContent: string;
    }>({
      method: 'GET',
      url: `/${INTERNAL_REQUESTS_ROUTES.PREFIX}${INTERNAL_REQUESTS_ROUTES.IMPORT_TEMPLATE}?format=csv`,
      headers: { ...adminSession.headers, 'x-correlation-id': 'pilot-corr-200' },
    });
    expect(tplRes.status).toBe(200);
    expect(tplRes.body.success).toBe(true);
    expect(tplRes.body.data.format).toBe('csv');
    expect(tplRes.body.data.csvContent).toContain('REQ-PILOT-001');
    expect(tplRes.headers['x-request-id']).toBeDefined();
    expect(tplRes.headers['x-correlation-id']).toBe('pilot-corr-200');

    const badCreate = await context.injectJson({
      method: 'POST',
      url: `/${INTERNAL_REQUESTS_ROUTES.PREFIX}`,
      headers: { ...adminSession.headers, 'x-correlation-id': 'pilot-corr-400' },
      payload: { title: 'a' },
    });
    expect(badCreate.status).toBe(400);
    expect(badCreate.body.success).toBe(false);
    expect(badCreate.headers['x-request-id']).toBeDefined();
    expect(badCreate.headers['x-correlation-id']).toBe('pilot-corr-400');
  });

  it('exposes Health probes, Operations Console overview, Core V1 Release Readiness and Pilot Feedback lifecycle', async () => {
    const live = await context.injectJson<{ status: string }>({
      method: 'GET',
      url: '/health/live',
    });
    expect(live.status).toBe(200);
    expect(live.body.success).toBe(true);

    const opsSession = actingAs(context.app, {
      id: 2,
      email: 'ops@pilot.local',
      roles: ['super_admin'],
    });

    const overview = await context.injectJson({
      method: 'GET',
      url: SYSTEM_OPS_ROUTES.buildOverviewPath(),
      headers: opsSession.headers,
    });
    expect(overview.status).toBe(200);
    expect(overview.body.success).toBe(true);

    const readiness = await context.injectJson<{
      targetCoreVersion: string;
      readyForStable: boolean;
      summary: { stableIncludedCount: number; optionalEnterpriseCount: number };
    }>({
      method: 'GET',
      url: `/${SYSTEM_VERSIONING_ROUTES.PREFIX}/${SYSTEM_VERSIONING_ROUTES.RELEASE_READINESS}`,
      headers: opsSession.headers,
    });
    expect(readiness.status).toBe(200);
    expect(readiness.body.success).toBe(true);
    expect(readiness.body.data.targetCoreVersion).toBe('1.0.0');
    expect(readiness.body.data.summary.stableIncludedCount).toBeGreaterThanOrEqual(45);

    const submitted = await context.injectJson<{
      id: number;
      feedbackCode: string;
      status: string;
    }>({
      method: 'POST',
      url: `/${SYSTEM_VERSIONING_ROUTES.PREFIX}/${SYSTEM_VERSIONING_ROUTES.PILOT_FEEDBACK}`,
      headers: opsSession.headers,
      payload: {
        projectCode: 'admin-pilot',
        moduleName: 'internal-requests',
        severity: 'minor',
        category: 'ux',
        reporter: 'pilot-user-1',
        title: 'Add keyboard shortcut for quick approve',
      },
    });
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.status).toBe('OPEN');

    const resolved = await context.injectJson<{ status: string }>({
      method: 'PATCH',
      url: `/${SYSTEM_VERSIONING_ROUTES.PREFIX}/pilot-feedback/${submitted.body.data.feedbackCode}`,
      headers: opsSession.headers,
      payload: {
        status: 'RESOLVED',
        resolutionNote: 'Planned for Core V1.1 UI polish',
        resolvedBy: 'platform-team',
      },
    });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.status).toBe('RESOLVED');
  });
});
