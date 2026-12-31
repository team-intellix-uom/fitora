import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';

import { tokenStore } from '@/lib/auth';
import { apiUrl, problem } from '@/mocks/db';
import { server } from '@/test/msw/server';
import { renderApp, testUser } from '@/test/render';

beforeAll(async () => {
  await import('./PlatformHomePage');
}, 30_000);

function renderOverview() {
  const admin = testUser('SUPER_ADMIN');
  tokenStore.set(`mock.${admin.id}`);
  return renderApp({ route: '/platform', user: admin });
}

const counts = () => within(screen.getByRole('list', { name: 'Gyms by status' }));

describe('PlatformHomePage', () => {
  it('counts the gyms by status and lists the newest', async () => {
    renderOverview();
    await screen.findByRole('heading', { level: 1, name: 'Platform overview' });

    for (const [label, count] of [
      ['All gyms', '24'],
      ['Active', '15'],
      ['On trial', '4'],
      ['Suspended', '3'],
      ['Cancelled', '2'],
    ] as const) {
      const card = counts().getByRole('link', { name: new RegExp(label) });
      await waitFor(() => expect(card).toHaveTextContent(`${label}${count}`));
    }

    const newest = within(await screen.findByRole('table', { name: 'Newest gyms' }));
    expect((await newest.findAllByRole('link')).map((a) => a.textContent)).toEqual([
      'Iron Temple',
      'Lagoon Fit',
      'Pulse Studio',
      'Summit Strength',
      'Coral Yoga House',
    ]);
  });

  it('opens the gyms behind a count', async () => {
    const { user, router } = renderOverview();
    await user.click(await screen.findByRole('link', { name: /Suspended/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Gyms' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?status=SUSPENDED');
  });

  it('says when the numbers could not be loaded', async () => {
    server.use(
      http.get(apiUrl('/platform/tenants'), () =>
        problem({ status: 400, code: 'OOPS', message: 'No numbers today.' }),
      ),
    );
    renderOverview();
    expect(await screen.findByText('No numbers today.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('Could not load')).toHaveLength(5));
  });
});
