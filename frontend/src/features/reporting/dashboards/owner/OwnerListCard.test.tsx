import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Inbox } from 'lucide-react';
import { vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { OwnerListCard } from './OwnerListCard';

const action = { label: 'View schedule', to: '/app/classes' };

describe('OwnerListCard', () => {
  it('lists items, linking the ones with a destination', () => {
    renderWithProviders(
      <OwnerListCard
        title="Upcoming sessions"
        icon={Inbox}
        emptyTitle="None"
        emptyMessage="Nothing here"
        action={action}
        items={[
          { id: '1', title: '09:00 Strength', detail: '18 / 24 booked', to: '/app/classes/1' },
          { id: '2', title: '11:30 Mobility' },
        ]}
      />,
    );

    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByRole('link')).toHaveAttribute('href', '/app/classes/1');
    expect(items[0]).toHaveTextContent('18 / 24 booked');
    expect(within(items[1]!).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText('Nothing here')).not.toBeInTheDocument();
  });

  it('shows the empty state and still links to the module', () => {
    renderWithProviders(
      <OwnerListCard
        title="Upcoming sessions"
        icon={Inbox}
        emptyTitle="No sessions to show"
        emptyMessage="Nothing here"
        action={action}
        items={[]}
      />,
    );

    expect(screen.getByText('No sessions to show')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View schedule' })).toHaveAttribute(
      'href',
      '/app/classes',
    );
  });

  it('shows the error with Retry instead of the items, and keeps the module link', async () => {
    const onRetry = vi.fn();
    renderWithProviders(
      <OwnerListCard
        title="Overdue follow-ups"
        icon={Inbox}
        emptyTitle="None"
        emptyMessage="Nothing here"
        action={{ label: 'View leads', to: '/app/leads' }}
        items={[{ id: '1', title: 'Should not show' }]}
        error={{ message: 'Could not load follow-ups', onRetry }}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Could not load follow-ups');
    expect(screen.queryByText('Should not show')).not.toBeInTheDocument();
    expect(screen.queryByText('Nothing here')).not.toBeInTheDocument();
    await userEvent.setup().click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'View leads' })).toHaveAttribute('href', '/app/leads');
  });
});
