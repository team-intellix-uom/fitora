import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Pagination } from './Pagination';

describe('Pagination', () => {
  it('shows the range for a zero-based page', () => {
    render(<Pagination page={1} size={20} totalElements={312} onPageChange={vi.fn()} />);
    expect(screen.getByRole('navigation')).toHaveTextContent('Showing 21–40 of 312');
    expect(screen.getByText('Page 2 of 16')).toBeInTheDocument();
  });

  it('clamps the last page range', () => {
    render(<Pagination page={15} size={20} totalElements={312} onPageChange={vi.fn()} />);
    expect(screen.getByRole('navigation')).toHaveTextContent('Showing 301–312 of 312');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('handles zero results', () => {
    render(<Pagination page={0} size={20} totalElements={0} onPageChange={vi.fn()} />);
    expect(screen.getByRole('navigation')).toHaveTextContent('Showing 0–0 of 0');
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('moves between pages', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Pagination page={3} size={10} totalElements={100} onPageChange={onPageChange} />);
    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(2);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(4);
  });

  it('changes the page size when enabled', async () => {
    const user = userEvent.setup();
    const onSizeChange = vi.fn();
    render(
      <Pagination
        page={0}
        size={10}
        totalElements={100}
        onPageChange={vi.fn()}
        onSizeChange={onSizeChange}
      />,
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rows per page' }), '50');
    expect(onSizeChange).toHaveBeenCalledWith(50);
  });
});
