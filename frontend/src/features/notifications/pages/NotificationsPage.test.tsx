import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

// Lazy route: load the page module once so a cold import can't eat the
// findBy* timeout of the first test.
beforeAll(async () => {
  await import('./NotificationsPage');
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderPage(route = '/portal/notifications', user: 'MEMBER' | 'OWNER' = 'MEMBER') {
  const ui = renderApp({ route, user });
  await screen.findByRole('heading', { name: 'Notifications' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

const list = () => screen.findByRole('list', { name: 'Notification list' });

describe('NotificationsPage', () => {
  it('lists all my notifications, newest first', async () => {
    await renderPage();
    const items = within(await list()).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent('Membership renewal due');
    expect(await screen.findByText('You have 2 unread.')).toBeInTheDocument();
  });

  it('shows only unread ones on the Unread tab', async () => {
    const { user } = await renderPage();
    await list();
    await user.click(screen.getByRole('tab', { name: 'Unread' }));
    await waitFor(async () => expect(within(await list()).getAllByRole('listitem')).toHaveLength(2));
  });

  it('marks one notification read', async () => {
    const { user } = await renderPage();
    await list();
    await user.click(screen.getByRole('button', { name: 'Mark "Membership renewal due" as read' }));
    expect(await screen.findByText('You have 1 unread.')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Mark "Membership renewal due" as read' }),
      ).toBeNull(),
    );
  });

  it('mark all read empties the Unread tab', async () => {
    const { user } = await renderPage();
    await list();
    await user.click(screen.getByRole('button', { name: 'Mark all read' }));
    expect(await screen.findByText('You are all caught up.')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Unread' }));
    expect(await screen.findByText('All caught up')).toBeInTheDocument();
  });

  it('shows an error with retry when loading fails', async () => {
    server.use(
      http.get(apiUrl('/notifications'), () => HttpResponse.json({}, { status: 500 }), {
        once: true,
      }),
    );
    const { user } = await renderPage();
    expect(await screen.findByText("We couldn't load your notifications.")).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await list()).toBeInTheDocument();
  });

  it('is also available to staff', async () => {
    await renderPage('/app/notifications', 'OWNER');
    expect(await list()).toBeInTheDocument();
  });

  it('denies members the staff page', async () => {
    renderApp({ route: '/app/notifications', user: 'MEMBER' });
    expect(
      await screen.findByRole('heading', { name: 'Access denied' }, { timeout: PAGE_READY_TIMEOUT_MS }),
    ).toBeInTheDocument();
  });
});
