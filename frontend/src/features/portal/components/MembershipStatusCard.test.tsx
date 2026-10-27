import { screen } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';

import type { MembershipStatus, MyMembership } from '../types';

import { MembershipStatusCard } from './MembershipStatusCard';

function membership(status: MembershipStatus, daysLeft: number): MyMembership {
  return { status, planName: 'Gold Annual', endDate: '2026-12-31', daysLeft };
}

describe('MembershipStatusCard', () => {
  it.each([
    ['ACTIVE', 120, 'Active', 'active', '120 days left'],
    ['EXPIRING', 6, 'Expiring soon', 'pending', '6 days left'],
    ['EXPIRED', 0, 'Expired', 'expired', 'Ended on 31 Dec 2026'],
    ['FROZEN', 200, 'Frozen', 'neutral', '200 days left'],
  ] as const)('shows %s as "%s"', (status, daysLeft, label, variant, timeLeft) => {
    renderWithProviders(<MembershipStatusCard membership={membership(status, daysLeft)} />);

    const badge = screen.getByText(label).closest('[data-variant]');
    expect(badge).toHaveAttribute('data-variant', variant);
    expect(screen.getByText('31 Dec 2026')).toBeInTheDocument();
    expect(screen.getByText(timeLeft)).toBeInTheDocument();
  });

  it('shows an empty state without a membership', () => {
    renderWithProviders(<MembershipStatusCard membership={null} />);
    expect(screen.getByText('No membership yet')).toBeInTheDocument();
  });
});
