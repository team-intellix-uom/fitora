import { screen, within } from '@testing-library/react';
import { Inbox } from 'lucide-react';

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
});
