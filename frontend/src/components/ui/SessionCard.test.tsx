import { render, screen } from '@testing-library/react';

import { SessionCard } from './SessionCard';

describe('SessionCard', () => {
  it('shows the start time in the gym timezone (Asia/Colombo, 24-hour)', () => {
    // 03:30 UTC = 09:00 in Colombo (UTC+5:30)
    render(<SessionCard title="Strength & conditioning" start="2026-10-26T03:30:00Z" />);
    const time = screen.getByText('09:00');
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('dateTime', '2026-10-26T03:30:00.000Z');
    expect(time.closest('p')).toHaveTextContent('09:00 • , Strength & conditioning');
  });

  it('shows a time range when an end is given', () => {
    render(<SessionCard title="Yoga" start="2026-10-26T12:30:00Z" end="2026-10-26T13:30:00Z" />);
    expect(screen.getByText('18:00')).toBeInTheDocument();
    expect(screen.getByText('19:00')).toBeInTheDocument();
  });

  it('joins the available details with " · " and skips missing ones', () => {
    const { rerender } = render(
      <SessionCard
        title="Strength & conditioning"
        start="2026-10-26T03:30:00Z"
        trainer="Jordan Lee"
        location="Studio A"
        capacity={{ booked: 18, total: 24 }}
      />,
    );
    expect(screen.getByText('Jordan Lee · Studio A · 18 / 24 booked')).toBeInTheDocument();

    rerender(
      <SessionCard
        title="Strength & conditioning"
        start="2026-10-26T03:30:00Z"
        location="Studio A"
      />,
    );
    expect(screen.getByText('Studio A')).toBeInTheDocument();
  });

  it('shows a status badge and actions', () => {
    render(
      <SessionCard
        title="Spin"
        start="2026-10-26T03:30:00Z"
        status={{ label: 'Full', variant: 'expired' }}
        actions={<button type="button">Join waitlist</button>}
      />,
    );
    expect(screen.getByText('Full')).toHaveAttribute('data-variant', 'expired');
    expect(screen.getByRole('button', { name: 'Join waitlist' })).toBeInTheDocument();
  });
});
