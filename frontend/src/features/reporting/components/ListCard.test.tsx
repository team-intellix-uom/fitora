import { render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';

import { ListCard } from './ListCard';

const renderInRouter = (ui: ReactElement) =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      {ui}
    </MemoryRouter>,
  );

describe('ListCard', () => {
  it('lists items, linking the ones with a destination, and shows the action link', () => {
    renderInRouter(
      <ListCard
        title="Expiring soon"
        action={{ label: 'View all', to: '/app/memberships/expiring' }}
        items={[
          {
            id: '1',
            primary: 'Nimal Perera',
            secondary: 'Gold',
            meta: '24 Dec',
            to: '/app/members/1',
          },
          { id: '2', primary: 'Kumari Silva', meta: '27 Dec' },
        ]}
      />,
    );
    const card = screen.getByRole('region', { name: 'Expiring soon' });
    expect(within(card).getAllByRole('listitem')).toHaveLength(2);
    expect(within(card).getByRole('link', { name: /Nimal Perera/ })).toHaveAttribute(
      'href',
      '/app/members/1',
    );
    expect(within(card).getByText('Gold')).toBeInTheDocument();
    expect(within(card).getByText('Kumari Silva').closest('a')).toBeNull();
    expect(within(card).getByRole('link', { name: 'View all' })).toHaveAttribute(
      'href',
      '/app/memberships/expiring',
    );
  });

  it('shows the empty message when there are no items', () => {
    renderInRouter(
      <ListCard title="Expiring soon" items={[]} emptyMessage="No one is expiring." />,
    );
    expect(screen.getByText('No one is expiring.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows skeleton rows while loading', () => {
    renderInRouter(<ListCard title="Expiring soon" items={undefined} loading skeletonRows={2} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading Expiring soon');
    expect(screen.getAllByTestId('list-skeleton')).toHaveLength(2);
  });
});
