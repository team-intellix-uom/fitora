import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { RENEWAL_REQUESTED_MESSAGE } from '../components/MembershipStatusCard';
import { setPortalDemoScenario } from '../mocks';

// Lazy route: load the page module once so a cold import can't eat the
// findBy* timeout of the first test.
beforeAll(async () => {
  await import('./PortalHomePage');
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderHome() {
  const ui = renderApp({ route: '/portal', user: 'MEMBER' });
  await screen.findByRole('heading', { name: 'Home' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

describe('PortalHomePage', () => {
  it('shows an active membership and the outstanding balance', async () => {
    await renderHome();
    expect(await screen.findByText('Active')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gold Annual' })).toBeInTheDocument();
    expect(screen.getByText('120 days left')).toBeInTheDocument();
    expect(screen.getByText('You have an outstanding balance of LKR 4,500.00')).toBeInTheDocument();
  });

  it('shows the expiring case', async () => {
    setPortalDemoScenario('expiring');
    await renderHome();
    expect(await screen.findByText('Expiring soon')).toBeInTheDocument();
    expect(screen.getByText('6 days left')).toBeInTheDocument();
  });

  it('hides the balance banner when nothing is owed', async () => {
    setPortalDemoScenario('expired');
    await renderHome();
    expect(await screen.findByText('Expired')).toBeInTheDocument();
    expect(screen.queryByText(/outstanding balance/)).toBeNull();
  });

  it('confirms a renewal request with a toast', async () => {
    const { user } = await renderHome();
    await user.click(await screen.findByRole('button', { name: 'Request renewal' }));
    expect(await screen.findByText(RENEWAL_REQUESTED_MESSAGE)).toBeInTheDocument();
  });

  it('shows an error with retry when loading fails', async () => {
    server.use(
      http.get(apiUrl('/me/dashboard'), () => HttpResponse.json({}, { status: 500 }), {
        once: true,
      }),
    );
    const { user } = await renderHome();
    expect(await screen.findByText("We couldn't load your membership.")).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Active')).toBeInTheDocument();
  });
});
