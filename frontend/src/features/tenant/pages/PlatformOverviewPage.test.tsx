import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

// Lazy route: load the page module once so a cold import can't eat the 1 s
// findBy* timeout of the first test.
beforeAll(async () => {
  await import('./PlatformOverviewPage');
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderOverview() {
  const ui = renderApp({ route: '/platform', user: signInAs('SUPER_ADMIN') });
  await screen.findByRole(
    'table',
    { name: 'Recently onboarded gyms' },
    { timeout: PAGE_READY_TIMEOUT_MS },
  );
  return ui;
}

describe('PlatformOverviewPage', () => {
  it('shows the gym KPIs', async () => {
    await renderOverview();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Platform overview' }),
    ).toBeInTheDocument();
    const totalCard = screen.getByText('Total gyms').parentElement!;
    expect(totalCard).toHaveTextContent('12');
    expect(screen.getByText('Total branches')).toBeInTheDocument();
  });

  it('has exactly one Overview and one Gyms menu item', async () => {
    await renderOverview();

    const nav = screen.getByRole('navigation', { name: 'Platform' });
    expect(within(nav).getAllByRole('link', { name: 'Overview' })).toHaveLength(1);
    expect(within(nav).getAllByRole('link', { name: 'Gyms' })).toHaveLength(1);
  });

  it('lists the five newest gyms, newest first, with links to their detail page', async () => {
    await renderOverview();

    const table = screen.getByRole('table', { name: 'Recently onboarded gyms' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('Pulse Studio');
    expect(within(rows[0]!).getByText('Trial')).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('link', { name: 'View Pulse Studio' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/platform\/tenants\//),
    );
  });

  it('opens the register gym modal and links to all gyms', async () => {
    await renderOverview();

    expect(screen.getByRole('link', { name: 'View all gyms' })).toHaveAttribute(
      'href',
      '/platform/tenants',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Register gym' }));
    expect(await screen.findByRole('dialog', { name: 'Register gym' })).toBeInTheDocument();
  });
});
