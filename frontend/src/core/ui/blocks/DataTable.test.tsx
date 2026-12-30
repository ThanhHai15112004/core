import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createColumnHelper } from '@tanstack/react-table';
import { LocaleProvider } from '../../i18n/index';
import { DataTable, buildPaginationRange } from './data-table';

type Row = { id: string; name: string; count: number };
const col = createColumnHelper<Row>();
const columns = [
  col.accessor('name', { header: 'Name' }),
  col.accessor('count', { header: 'Count', meta: { align: 'right' } }),
];
const rows: Row[] = [
  { id: 'a', name: 'alpha', count: 5 },
  { id: 'b', name: 'beta', count: 50 },
  { id: 'c', name: 'gamma', count: 1 },
];

const names = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent);

afterEach(cleanup);

describe('DataTable', () => {
  it('sorts by header click and reports aria-sort', () => {
    render(
      <LocaleProvider>
        <DataTable data={rows} columns={columns} getRowId={(r) => r.id} initialSorting={[{ id: 'count', desc: true }]} />
      </LocaleProvider>,
    );
    expect(names()).toEqual(['beta', 'alpha', 'gamma']);
    const header = screen.getByRole('columnheader', { name: /Count/ });
    expect(header.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(within(header).getByRole('button'));
    expect(names()).toEqual(['gamma', 'alpha', 'beta']);
  });

  it('filters and shows the no-match state', () => {
    render(
      <LocaleProvider>
        <DataTable data={rows} columns={columns} getRowId={(r) => r.id} globalFilter="zzz" />
      </LocaleProvider>,
    );
    expect(screen.getAllByRole('row')).toHaveLength(1);
  });

  it('calls onRowClick with the row', () => {
    const clicked: string[] = [];
    render(
      <LocaleProvider>
        <DataTable data={rows} columns={columns} getRowId={(r) => r.id} onRowClick={(r) => clicked.push(r.id)} />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByText('beta'));
    expect(clicked).toEqual(['b']);
  });

  it('supports built-in search, checkbox row selection, and client pagination', () => {
    const manyRows: Row[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `r-${idx + 1}`,
      name: `Customer ${idx + 1}`,
      count: (idx + 1) * 10,
    }));
    const onSelectedChange = vi.fn();

    render(
      <LocaleProvider>
        <DataTable
          title="Invoices"
          subtitle="10 records"
          density="comfortable"
          searchable
          searchPlaceholder="Search invoices"
          columnToggle
          selectable
          onSelectedRowIdsChange={onSelectedChange}
          pageSize={4}
          data={manyRows}
          columns={columns}
          getRowId={(r) => r.id}
        />
      </LocaleProvider>,
    );

    // Page 1 shows rows 1–4 of 10
    expect(screen.getByText('1–4')).toBeTruthy();
    expect(screen.getByText('Customer 1')).toBeTruthy();
    expect(screen.queryByText('Customer 5')).toBeNull();

    // Navigate to page 2
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getByText('5–8')).toBeTruthy();
    expect(screen.getByText('Customer 5')).toBeTruthy();

    // Select a row via checkbox
    const rowCheckboxes = screen.getAllByRole('checkbox');
    fireEvent.click(rowCheckboxes[1]!);
    expect(onSelectedChange).toHaveBeenLastCalledWith(['r-5']);

    // Built-in search resets to page 1 and filters matching records
    fireEvent.change(screen.getByPlaceholderText('Search invoices'), { target: { value: 'Customer 10' } });
    expect(screen.getByText('Customer 10')).toBeTruthy();
    expect(screen.queryByText('Customer 5')).toBeNull();
  });

  it('builds compact pagination ranges with ellipsis for large page counts', () => {
    expect(buildPaginationRange(0, 4)).toEqual([1, 2, 3, 4]);
    expect(buildPaginationRange(5, 12)).toEqual([1, 'ellipsis', 5, 6, 7, 'ellipsis', 12]);
  });
});
