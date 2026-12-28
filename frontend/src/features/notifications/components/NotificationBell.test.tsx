import { screen, waitFor, within } from '@testing-library/react';

import { renderWithProviders } from '@/test/render';

import { NotificationBell } from './NotificationBell';

async function openBell() {
  const ui = renderWithProviders(<NotificationBell />, { user: 'MEMBER' });
  const bell = await screen.findByRole('button', { name: 'Notifications, 2 unread' });
  await ui.user.click(bell);
  const list = await screen.findByRole('list', { name: 'Notification list' });
  return { ...ui, list };
}

describe('NotificationBell', () => {
  it('shows the unread count and the list, newest first', async () => {
    const { list } = await openBell();
    expect(screen.getByTestId('unread-badge')).toHaveTextContent('2');
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent('Membership renewal due');
  });

  it('marks one notification read', async () => {
    const { user } = await openBell();
    await user.click(screen.getByRole('button', { name: 'Mark "Membership renewal due" as read' }));
    expect(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Mark "Membership renewal due" as read' }),
      ).toBeNull(),
    );
  });

  it('mark all read sets the count to 0', async () => {
    const { user } = await openBell();
    await user.click(screen.getByRole('button', { name: 'Mark all read' }));

    expect(
      await screen.findByRole('button', { name: 'Notifications, no unread' }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('unread-badge')).toBeNull();
    await waitFor(() => expect(screen.queryByRole('button', { name: /as read$/ })).toBeNull());
  });

  it('links members to the portal page', async () => {
    await openBell();
    expect(screen.getByRole('link', { name: 'View all notifications' })).toHaveAttribute(
      'href',
      '/portal/notifications',
    );
  });

  it('links staff to the staff page', async () => {
    const { user } = renderWithProviders(<NotificationBell />, { user: 'RECEPTIONIST' });
    await user.click(await screen.findByRole('button', { name: /^Notifications,/ }));
    expect(
      await screen.findByRole('link', { name: 'View all notifications' }),
    ).toHaveAttribute('href', '/app/notifications');
  });

  it('closes on Escape', async () => {
    const { user } = await openBell();
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Your notifications' })).toBeNull(),
    );
    expect(screen.getByRole('button', { name: 'Notifications, 2 unread' })).toHaveFocus();
  });
});
