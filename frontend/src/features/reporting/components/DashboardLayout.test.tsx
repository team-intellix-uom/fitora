import { render, screen, within } from '@testing-library/react';

import { formatDateLine } from '../dates';

import { DashboardLayout } from './DashboardLayout';

describe('DashboardLayout', () => {
  it('renders the header (title, date line, filters), the KPIs and the card grid', () => {
    render(
      <DashboardLayout
        title="Finance dashboard"
        dateLine={formatDateLine('2026-12-01', '2026-12-23')}
        filters={<button type="button">Date range</button>}
        kpis={<p>KPIs here</p>}
      >
        <section aria-label="Card A" />
        <section aria-label="Card B" />
      </DashboardLayout>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Finance dashboard' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 Dec 2026 – 23 Dec 2026')).toBeInTheDocument();
    const filters = screen.getByRole('group', { name: 'Filters' });
    expect(within(filters).getByRole('button', { name: 'Date range' })).toBeInTheDocument();
    expect(screen.getByText('KPIs here')).toBeInTheDocument();

    const grid = screen.getByTestId('dashboard-grid');
    expect(grid).toHaveClass('grid-cols-1', 'md:grid-cols-2', 'xl:grid-cols-3');
    expect(within(grid).getByRole('region', { name: 'Card A' })).toBeInTheDocument();
    expect(within(grid).getByRole('region', { name: 'Card B' })).toBeInTheDocument();
  });

  it('leaves out the filters and the grid when not given', () => {
    render(<DashboardLayout title="Dashboard" />);
    expect(screen.queryByRole('group', { name: 'Filters' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-grid')).not.toBeInTheDocument();
  });

  it('formats a one-day range as a single date', () => {
    expect(formatDateLine('2026-12-23', '2026-12-23')).toBe('23 Dec 2026');
  });
});
