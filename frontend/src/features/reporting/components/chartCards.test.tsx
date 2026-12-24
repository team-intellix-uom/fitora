import { render, screen, within } from '@testing-library/react';

import { stubResizeObserver } from '../testUtils';
import type { Series } from '../types';

import { BarChartCard } from './BarChartCard';
import { LineChartCard } from './LineChartCard';

stubResizeObserver();

const CHECKINS: Series = {
  key: 'checkins_by_hour',
  label: 'Check-ins by hour',
  points: [
    { x: '06:00', y: 30 },
    { x: '07:00', y: 42 },
    { x: '08:00', y: 25 },
  ],
};

describe.each([
  ['LineChartCard', LineChartCard],
  ['BarChartCard', BarChartCard],
] as const)('%s', (_name, ChartCard) => {
  it('shows the title, subtitle and a summary of the data in words', () => {
    render(<ChartCard title="Busy hours" subtitle="Today" series={[CHECKINS]} unit="count" />);
    const card = screen.getByRole('region', { name: 'Busy hours' });
    expect(within(card).getByRole('heading', { name: 'Busy hours' })).toBeInTheDocument();
    expect(within(card).getByText('Today')).toBeInTheDocument();
    expect(
      within(card).getByText(
        'Check-ins by hour: 3 points from 06:00 to 08:00. Highest 42 on 07:00, lowest 25 on 08:00, latest 25.',
      ),
    ).toBeInTheDocument();
    expect(within(card).queryByText('No data yet')).not.toBeInTheDocument();
  });

  it('shows "No data yet" without series or points', () => {
    const { rerender } = render(<ChartCard title="Busy hours" series={[]} unit="count" />);
    expect(screen.getByText('No data yet')).toBeInTheDocument();

    rerender(
      <ChartCard
        title="Busy hours"
        series={[{ ...CHECKINS, points: [] }]}
        unit="count"
        emptyMessage="No check-ins today."
      />,
    );
    expect(screen.getByText('No data yet')).toBeInTheDocument();
    expect(screen.getByText('No check-ins today.')).toBeInTheDocument();
  });

  it('shows a skeleton while loading', () => {
    render(<ChartCard title="Busy hours" series={[CHECKINS]} unit="count" loading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading Busy hours');
    expect(screen.queryByText(/Check-ins by hour:/)).not.toBeInTheDocument();
  });
});
