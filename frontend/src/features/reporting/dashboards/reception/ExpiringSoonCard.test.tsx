import { screen, within } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';

import type { DashboardResponse } from '../../types';

import { EXPIRING_SOON_PATH, ExpiringSoonCard } from './ExpiringSoonCard';

const withExpiring = (value: number | null): DashboardResponse => ({
  metrics: [
    { key: 'expiring_7d', label: 'Expiring in 7 days', unit: 'count', value, previousValue: 0 },
  ],
  series: [],
  warnings: [],
});

const renderCard = (data?: DashboardResponse, loading = false) =>
  renderWithProviders(<ExpiringSoonCard data={data} loading={loading} />, {
    user: 'RECEPTIONIST',
  });

const card = () => screen.getByRole('region', { name: 'Expiring soon' });

describe('ExpiringSoonCard', () => {
  it('shows the number expiring in 7 days and links to the expiring memberships page', () => {
    renderCard(withExpiring(9));
    expect(card()).toHaveTextContent('9 memberships expire in the next 7 days.');
    expect(within(card()).getByRole('link', { name: 'View all' })).toHaveAttribute(
      'href',
      '/app/memberships/expiring?days=7',
    );
    expect(EXPIRING_SOON_PATH).toBe('/app/memberships/expiring?days=7');
  });

  it('uses the singular for one membership', () => {
    renderCard(withExpiring(1));
    expect(card()).toHaveTextContent('1 membership expires in the next 7 days.');
  });

  it('points to Memberships when the number is unavailable', () => {
    renderCard(withExpiring(null));
    expect(card()).toHaveTextContent('Open Memberships to see who needs renewing.');
  });

  it('shows a skeleton while loading', () => {
    renderCard(undefined, true);
    expect(within(card()).getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });
});
