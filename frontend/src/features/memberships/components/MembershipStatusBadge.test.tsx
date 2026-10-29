import { render, screen } from '@testing-library/react';

import { MEMBERSHIP_STATUSES } from '../types';

import { MembershipStatusBadge } from './MembershipStatusBadge';

describe('MembershipStatusBadge', () => {
  it.each([
    ['PENDING', 'Pending', 'pending'],
    ['ACTIVE', 'Active', 'active'],
    ['FROZEN', 'Frozen', 'neutral'],
    ['EXPIRED', 'Expired', 'expired'],
    ['CANCELLED', 'Cancelled', 'expired'],
  ] as const)('%s reads "%s" (%s)', (status, label, variant) => {
    render(<MembershipStatusBadge status={status} />);
    expect(screen.getByText(label)).toHaveAttribute('data-variant', variant);
  });

  it('covers every status with a distinct label', () => {
    const labels = MEMBERSHIP_STATUSES.map((status) => {
      const { unmount } = render(<MembershipStatusBadge status={status} />);
      const text = document.body.textContent;
      unmount();
      return text;
    });
    expect(new Set(labels).size).toBe(MEMBERSHIP_STATUSES.length);
  });
});
