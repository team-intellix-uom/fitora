import { render, screen, within } from '@testing-library/react';

import type { DashboardResponse } from '../types';

import { KpiGrid } from './KpiGrid';

const DATA: DashboardResponse = {
  metrics: [
    {
      key: 'active_members',
      label: 'Active members',
      unit: 'count',
      value: 640,
      previousValue: 600,
    },
    { key: 'revenue', label: 'Revenue', unit: 'LKR', value: 90000, previousValue: 100000 },
    { key: 'retention', label: 'Retention', unit: 'percent', value: 80, previousValue: 80 },
    {
      key: 'lead_conversion_rate',
      label: 'Lead conversion rate',
      unit: 'percent',
      value: null,
      previousValue: null,
    },
    { key: 'refunds_total', label: 'Refunds', unit: 'LKR', value: 1500, previousValue: 1000 },
  ],
  series: [],
  warnings: [
    { key: 'lead_conversion_rate', message: 'Lead data could not be loaded.' },
    { key: 'refunds_total', message: 'Refund data is incomplete.' },
  ],
};

function card(label: string): HTMLElement {
  const item = screen.getByText(label).closest('li');
  if (!item) throw new Error(`No card for ${label}`);
  return item;
}

describe('KpiGrid', () => {
  it('shows one card per metric, formatted by unit, with the change in words', () => {
    render(<KpiGrid data={DATA} />);

    const list = screen.getByRole('list', { name: 'Key figures' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);

    const members = card('Active members');
    expect(within(members).getByText('640')).toBeInTheDocument();
    expect(members).toHaveTextContent('up');
    expect(members).toHaveTextContent('6.7% vs previous period');

    const revenue = card('Revenue');
    expect(within(revenue).getByText('LKR 90,000.00')).toBeInTheDocument();
    expect(revenue).toHaveTextContent('down');
    expect(revenue).toHaveTextContent('10% vs previous period');

    const retention = card('Retention');
    expect(within(retention).getByText('80%')).toBeInTheDocument();
    expect(retention).toHaveTextContent('No change');
  });

  it('shows "Unavailable" and the warning for a null value or a matching warning', () => {
    render(<KpiGrid data={DATA} />);

    const conversion = card('Lead conversion rate');
    expect(within(conversion).getByText('Unavailable')).toBeInTheDocument();
    expect(within(conversion).getByText('Lead data could not be loaded.')).toBeInTheDocument();

    // A value with a warning is not trusted either.
    const refunds = card('Refunds');
    expect(within(refunds).getByText('Unavailable')).toBeInTheDocument();
    expect(within(refunds).getByText('Refund data is incomplete.')).toBeInTheDocument();
    expect(within(refunds).queryByText('LKR 1,500.00')).not.toBeInTheDocument();
    expect(refunds).not.toHaveTextContent('vs previous period');
  });

  it('falls back to a generic message when a null value has no warning', () => {
    render(
      <KpiGrid
        data={{
          metrics: [{ key: 'x', label: 'Something', unit: 'count', value: null, previousValue: 3 }],
          series: [],
          warnings: [],
        }}
      />,
    );
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(screen.getByText('This number could not be calculated.')).toBeInTheDocument();
  });

  it('shows skeleton cards while loading', () => {
    render(<KpiGrid loading skeletonCount={3} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading key figures');
    expect(screen.getAllByTestId('kpi-skeleton')).toHaveLength(3);
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows an empty state when there are no metrics', () => {
    render(<KpiGrid data={{ metrics: [], series: [], warnings: [] }} />);
    expect(screen.getByRole('heading', { name: 'No data yet' })).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
