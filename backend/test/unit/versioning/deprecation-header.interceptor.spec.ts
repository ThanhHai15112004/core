import { describe, it, expect } from '@jest/globals';
import { of } from 'rxjs';
import {
  DeprecatedApi,
  DeprecationHeaderInterceptor,
  DeprecationRegistryService,
} from '@packages/http/index.js';

class SampleController {
  @DeprecatedApi({
    code: 'SAMPLE_LEGACY_ENDPOINT',
    since: '2026-10-01',
    sunsetAt: '2027-06-01T00:00:00.000Z',
    replacement: '/api/v2/sample',
    message: 'Migrate to /api/v2/sample before sunset.',
    module: 'sample',
  })
  public legacyAction() {
    return { ok: true };
  }
}

describe('DeprecationHeaderInterceptor & @DeprecatedApi', () => {
  it('sets RFC Deprecation, Sunset, X-Deprecation-Code, and Link headers and tracks hit count', (done) => {
    const registry = new DeprecationRegistryService();
    registry.register({
      code: 'SAMPLE_LEGACY_ENDPOINT',
      since: '2026-10-01',
      sunsetAt: '2027-06-01T00:00:00.000Z',
      replacement: '/api/v2/sample',
      message: 'Migrate to /api/v2/sample before sunset.',
      module: 'sample',
    });

    const headers: Record<string, string> = {};
    const interceptor = new DeprecationHeaderInterceptor(undefined, registry);
    const handler = SampleController.prototype.legacyAction;

    const fakeContext = {
      getType: () => 'http',
      getHandler: () => handler,
      getClass: () => SampleController,
      switchToHttp: () => ({
        getRequest: () => ({ method: 'GET', url: '/api/v1/sample?foo=1' }),
        getResponse: () => ({
          header: (k: string, v: string) => {
            headers[k] = v;
          },
        }),
      }),
    };

    interceptor.intercept(fakeContext as never, { handle: () => of({ ok: true }) }).subscribe({
      complete: () => {
        expect(headers['Deprecation']).toMatch(/^@\d+$/);
        expect(headers['Sunset']).toContain('2027');
        expect(headers['X-Deprecation-Code']).toBe('SAMPLE_LEGACY_ENDPOINT');
        expect(headers['Link']).toBe('</api/v2/sample>; rel="successor-version"');
        expect(registry.get('SAMPLE_LEGACY_ENDPOINT')?.hitCount).toBe(1);
        done();
      },
    });
  });
});
