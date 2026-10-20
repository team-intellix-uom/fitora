import { screen, waitFor, within } from '@testing-library/react';

import { renderApp } from '@/test/render';

// Lazy route: load the page module once so a cold import can't eat the
// findBy* timeout of the first test (see auth's AccountPage.test.tsx).
beforeAll(async () => {
  await import('./ReceptionHomePage');
}, 30_000);

/** First app mount in a worker can exceed 1 s on a busy machine; it's setup. */
const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderReception() {
  const ui = renderApp({ route: '/app/reception', user: 'RECEPTIONIST' });
  await screen.findByRole('heading', { name: 'Reception' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

const occupancyValue = async () => {
  const label = await screen.findByText('In the gym now');
  const card = label.parentElement!;
  await waitFor(() => expect(card.querySelector('p.text-2xl')).not.toBeNull());
  return Number(card.querySelector('p.text-2xl')!.textContent);
};

describe('ReceptionHomePage', () => {
  it('is the receptionist home page', async () => {
    const { router } = renderApp({ route: '/', user: 'RECEPTIONIST' });
    await screen.findByRole('heading', { name: 'Reception' }, { timeout: PAGE_READY_TIMEOUT_MS });
    expect(router.state.location.pathname).toBe('/app/reception');
  });

  it('focuses the card code box for USB scanners', async () => {
    await renderReception();
    expect(screen.getByLabelText('Card code')).toHaveFocus();
  });

  it('checks a member out from the list and updates occupancy', async () => {
    const { user } = await renderReception();
    const before = await occupancyValue();
    const list = await screen.findByRole('list', { name: "Today's check-ins" });

    await user.click(within(list).getByRole('button', { name: 'Check out Anjali Ratnayake' }));

    expect(await screen.findByText('Anjali Ratnayake checked out')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Check out Anjali Ratnayake' })).toBeNull(),
    );
    await waitFor(async () => expect(await occupancyValue()).toBe(before - 1));
  });

  it('shows the placeholder widgets', async () => {
    await renderReception();
    expect(screen.getByRole('heading', { name: 'Expiring today' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Follow-ups' })).toBeInTheDocument();
  });
});
