import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('./modules/admin/AdminApp', () => ({ default: () => <div>admin-app</div> }));
vi.mock('./modules/monitoring/MonitoringApp', () => ({ default: () => <div>monitoring-app</div> }));

/** Mở ứng dụng với cấu hình triển khai cho trước. */
async function openApp(path: string, enableAdmin: boolean, enableMonitoring: boolean) {
  vi.resetModules();
  vi.doMock('./config/index', () => ({ frontendConfig: { enableAdmin, enableMonitoring } }));
  const { default: App } = await import('./App');
  const { MemoryRouter } = await import('./core/router/index');
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

vi.stubGlobal('scrollTo', vi.fn());
afterEach(cleanup);

describe('App bật/tắt cả trang theo cấu hình triển khai', () => {
  it('mặc định vào trang quản trị', async () => {
    await openApp('/', true, true);
    expect(await screen.findByText('admin-app')).toBeTruthy();
  });

  it('bỏ giám sát thì đường dẫn giám sát quay về quản trị', async () => {
    await openApp('/monitoring', true, false);
    expect(await screen.findByText('admin-app')).toBeTruthy();
  });

  it('bỏ quản trị thì mọi đường dẫn vào giám sát', async () => {
    await openApp('/admin/users', false, true);
    expect(await screen.findByText('monitoring-app')).toBeTruthy();
  });

  it('bỏ cả hai thì hiện trang báo đang tắt', async () => {
    await openApp('/', false, false);
    expect(await screen.findByTestId('site-off')).toBeTruthy();
  });
});
