import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { Badge } from './Badge';
import { DataTable, type DataTableColumn, type SortState } from './DataTable';

interface Member {
  id: string;
  name: string;
  plan: string;
  status: 'Active' | 'Expiring';
}

const MEMBERS: Member[] = [
  { id: '1', name: 'Sarah Johnson', plan: 'Premium', status: 'Active' },
  { id: '2', name: 'Mike Wilson', plan: 'Standard', status: 'Expiring' },
];

const COLUMNS: DataTableColumn<Member>[] = [
  { id: 'name', header: 'Name', cell: (m) => m.name, sortable: true },
  { id: 'plan', header: 'Plan', cell: (m) => m.plan, sortable: true, hideBelow: 'md' },
  {
    id: 'status',
    header: 'Status',
    cell: (m) => <Badge variant={m.status === 'Active' ? 'active' : 'pending'}>{m.status}</Badge>,
  },
];

function SortableTable({ onSortChange }: { onSortChange?: (sort: SortState) => void }) {
  const [sort, setSort] = useState<SortState>();
  return (
    <DataTable
      caption="Member records"
      columns={COLUMNS}
      rows={MEMBERS}
      getRowId={(m) => m.id}
      sort={sort}
      onSortChange={(next) => {
        onSortChange?.(next);
        setSort(next);
      }}
    />
  );
}

const header = (name: string) => screen.getByRole('columnheader', { name: new RegExp(name) });

describe('DataTable', () => {
  it('renders a captioned table with a row per item', () => {
    render(<SortableTable />);
    const table = screen.getByRole('table', { name: 'Member records' });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3); // header + 2
    expect(within(rows[1]!).getByText('Sarah Johnson')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('Expiring')).toHaveAttribute('data-variant', 'pending');
  });

  it('only marks sortable columns with aria-sort', () => {
    render(<SortableTable />);
    expect(header('Name')).toHaveAttribute('aria-sort', 'none');
    expect(header('Status')).not.toHaveAttribute('aria-sort');
    expect(within(header('Status')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('cycles asc → desc and reports it, from the keyboard', async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(<SortableTable onSortChange={onSortChange} />);

    await user.tab();
    expect(screen.getByRole('button', { name: /Name/ })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onSortChange).toHaveBeenLastCalledWith({ id: 'name', direction: 'asc' });
    expect(header('Name')).toHaveAttribute('aria-sort', 'ascending');

    await user.keyboard(' ');
    expect(onSortChange).toHaveBeenLastCalledWith({ id: 'name', direction: 'desc' });
    expect(header('Name')).toHaveAttribute('aria-sort', 'descending');

    await user.click(screen.getByRole('button', { name: /Plan/ }));
    expect(onSortChange).toHaveBeenLastCalledWith({ id: 'plan', direction: 'asc' });
    expect(header('Name')).toHaveAttribute('aria-sort', 'none');
  });

  it('hides secondary columns below their breakpoint', () => {
    render(<SortableTable />);
    expect(header('Plan')).toHaveClass('hidden', 'md:table-cell');
    expect(screen.getByText('Premium').closest('td')).toHaveClass('hidden', 'md:table-cell');
  });

  it('shows skeleton rows and announces loading', () => {
    render(
      <DataTable
        caption="Member records"
        columns={COLUMNS}
        rows={undefined}
        getRowId={(m) => m.id}
        loading
        skeletonRows={4}
      />,
    );
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getAllByTestId('skeleton-row')).toHaveLength(4);
    expect(screen.getByText('Loading Member records')).toBeInTheDocument();
  });

  it('shows the default empty state when there are no rows', () => {
    render(<DataTable caption="Members" columns={COLUMNS} rows={[]} getRowId={(m) => m.id} />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeInTheDocument();
  });

  it('shows a custom empty state', () => {
    render(
      <DataTable
        caption="Members"
        columns={COLUMNS}
        rows={[]}
        getRowId={(m) => m.id}
        emptyState={<p>No members match your filters.</p>}
      />,
    );
    expect(screen.getByText('No members match your filters.')).toBeInTheDocument();
  });

  it('shows an error with a retry button', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <DataTable
        caption="Member records"
        columns={COLUMNS}
        rows={undefined}
        getRowId={(m) => m.id}
        error
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load member records");
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('pages through results', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <DataTable
        caption="Members"
        columns={COLUMNS}
        rows={MEMBERS}
        getRowId={(m) => m.id}
        pagination={{ page: 0, size: 2, totalElements: 5, onPageChange }}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Members pages' });
    expect(nav).toHaveTextContent('Showing 1–2 of 5');
    expect(within(nav).getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await user.click(within(nav).getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  describe('row actions', () => {
    function ActionsTable({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
      return (
        <>
          <DataTable
            caption="Members"
            columns={COLUMNS}
            rows={MEMBERS}
            getRowId={(m) => m.id}
            getRowLabel={(m) => m.name}
            rowActions={() => [
              { label: 'Edit', onSelect: onEdit },
              { label: 'Archive', onSelect: () => undefined, disabled: true },
              { label: 'Delete', onSelect: onDelete, destructive: true },
            ]}
          />
          <button type="button">After</button>
        </>
      );
    }

    it('opens from the keyboard, moves with arrows and activates with Enter', async () => {
      const user = userEvent.setup();
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      render(<ActionsTable onEdit={onEdit} onDelete={onDelete} />);

      const trigger = screen.getByRole('button', { name: 'Actions for Sarah Johnson' });
      trigger.focus();
      await user.keyboard('{Enter}');
      const menu = screen.getByRole('menu', { name: 'Actions for Sarah Johnson' });
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(within(menu).getByRole('menuitem', { name: 'Edit' })).toHaveFocus();

      // disabled "Archive" is skipped
      await user.keyboard('{ArrowDown}');
      expect(within(menu).getByRole('menuitem', { name: 'Delete' })).toHaveFocus();
      expect(within(menu).getByRole('menuitem', { name: 'Delete' })).toHaveClass('text-danger');
      await user.keyboard('{ArrowDown}');
      expect(within(menu).getByRole('menuitem', { name: 'Edit' })).toHaveFocus(); // wraps
      await user.keyboard('{End}');
      await user.keyboard('{Enter}');

      expect(onDelete).toHaveBeenCalledOnce();
      expect(onEdit).not.toHaveBeenCalled();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    });

    it('ArrowUp on the trigger opens on the last item; Escape closes and restores focus', async () => {
      const user = userEvent.setup();
      render(<ActionsTable onEdit={vi.fn()} onDelete={vi.fn()} />);
      const trigger = screen.getByRole('button', { name: 'Actions for Mike Wilson' });
      trigger.focus();
      await user.keyboard('{ArrowUp}');
      expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    });

    it('closes when clicking outside', async () => {
      const user = userEvent.setup();
      render(<ActionsTable onEdit={vi.fn()} onDelete={vi.fn()} />);
      await user.click(screen.getByRole('button', { name: 'Actions for Sarah Johnson' }));
      expect(screen.getByRole('menu')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'After' }));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
  });
});
