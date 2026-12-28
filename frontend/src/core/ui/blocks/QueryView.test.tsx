import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ApiError } from '../../services/api';
import { QueryView } from './QueryView';

vi.mock('../../i18n/index', () => ({ useLocale: () => ({ t: (key: string) => key }) }));

afterEach(cleanup);

/** Vẽ một query đã có dữ liệu cũ nhưng lần tải lại bị lỗi. */
function renderFailedRefresh(error: ApiError) {
  render(
    <QueryView query={{ data: ['old'], error, isPending: false, isError: true, refetch: vi.fn() }}>
      {(rows) => <span>{rows.join(',')}</span>}
    </QueryView>,
  );
}

describe('QueryView', () => {
  it('báo module đang tắt, không báo mất kết nối, khi API trả MODULE_DISABLED', () => {
    renderFailedRefresh(new ApiError('off', 503, 'MODULE_DISABLED'));
    expect(screen.getByTestId('module-off')).toBeTruthy();
    expect(screen.queryByText('ui.state.offline')).toBeNull();
  });

  it('vẫn giữ dữ liệu cũ khi lỗi khác', () => {
    renderFailedRefresh(new ApiError('boom', 500));
    expect(screen.getByText('old')).toBeTruthy();
    expect(screen.getByText('ui.state.offline')).toBeTruthy();
  });
});
