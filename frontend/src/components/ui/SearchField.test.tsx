import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { SearchField } from './SearchField';

function Search({ onClear }: { onClear?: () => void }) {
  const [q, setQ] = useState('');
  return (
    <SearchField
      aria-label="Search members"
      placeholder="Search members, classes, invoices..."
      value={q}
      onChange={(e) => setQ(e.target.value)}
      onClear={
        onClear &&
        (() => {
          onClear();
          setQ('');
        })
      }
    />
  );
}

describe('SearchField', () => {
  it('is a labelled search box', () => {
    render(<Search />);
    expect(screen.getByRole('searchbox', { name: 'Search members' })).toHaveAttribute(
      'placeholder',
      'Search members, classes, invoices...',
    );
  });

  it('shows the clear button only while there is a value', async () => {
    const user = userEvent.setup();
    render(<Search onClear={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox'), 'ana');
    expect(screen.getByRole('button', { name: 'Clear search' })).toBeInTheDocument();
  });

  it('clears, calls onClear and returns focus to the field', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(<Search onClear={onClear} />);
    const box = screen.getByRole('searchbox');
    await user.type(box, 'ana');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onClear).toHaveBeenCalledOnce();
    expect(box).toHaveValue('');
    expect(box).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  });

  it('has no clear button without onClear', async () => {
    const user = userEvent.setup();
    render(<Search />);
    await user.type(screen.getByRole('searchbox'), 'ana');
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  });
});
