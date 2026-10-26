import { screen, waitFor, within } from '@testing-library/react';

import { renderApp } from '@/test/render';

import { MOCK_PASSWORD, mockSignIn } from '../mocks';

// The account page is a lazy route: the router renders nothing until its module
// has loaded. Load it once up front so a slow cold import can't eat the 1 s
// findBy* timeout of the first tests.
beforeAll(async () => {
  await import('./AccountPage');
}, 30_000);

/**
 * Mounting the whole app (router, staff layout, page) is slow the first time in
 * a worker, well over 1 s on a busy machine. Waiting for the page is setup, so it
 * gets its own budget; every assertion after it keeps the default timeout.
 */
const PAGE_READY_TIMEOUT_MS = 5_000;

const sessionsList = () => screen.getByRole('list', { name: 'Active sessions' });

async function renderAccount(email = 'owner@atlasfitness.lk', route = '/app/account') {
  const ui = renderApp({ route, user: mockSignIn(email) });
  await screen.findByRole(
    'heading',
    { level: 1, name: 'My account' },
    { timeout: PAGE_READY_TIMEOUT_MS },
  );
  return ui;
}

/**
 * A data router updates `location` only after the target lazy page has loaded,
 * which can take over 1 s cold on a busy machine; that load is not under test.
 */
const NAVIGATION_TIMEOUT_MS = 5_000;
describe('AccountPage', () => {
  it('lists active sessions with the current device marked', async () => {
    await renderAccount();
    const list = await screen.findByRole('list', { name: 'Active sessions' });
    const items = within(list).getAllByRole('listitem');

    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('This device');
    expect(within(items[0]!).queryByRole('button')).not.toBeInTheDocument();
  });

  it('revokes another session after confirmation', async () => {
    const { user } = await renderAccount();
    await user.click(await screen.findByRole('button', { name: 'Sign out Safari on iPhone' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Sign out this device?' });
    await user.click(within(dialog).getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(within(sessionsList()).getAllByRole('listitem')).toHaveLength(2));
    expect(within(sessionsList()).queryByText('Safari on iPhone')).not.toBeInTheDocument();
  });

  it('logs out of all devices and returns to the login page', async () => {
    const { user, router } = await renderAccount();
    await user.click(await screen.findByRole('button', { name: 'Log out of all devices' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Log out of all devices?' });
    await user.click(within(dialog).getByRole('button', { name: 'Log out everywhere' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'), {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
  });

  it('rejects a wrong current password', async () => {
    const { user } = await renderAccount();
    await user.type(await screen.findByLabelText(/^Current password/), 'not-it-1');
    await user.type(screen.getByLabelText(/^New password/), 'Stronger2026');
    await user.type(screen.getByLabelText(/^Confirm new password/), 'Stronger2026');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('Current password is incorrect')).toBeInTheDocument();
  });

  it('changes the password and signs out the other sessions', async () => {
    const { user } = await renderAccount();
    await screen.findByRole('list', { name: 'Active sessions' });
    await user.type(screen.getByLabelText(/^Current password/), MOCK_PASSWORD);
    await user.type(screen.getByLabelText(/^New password/), 'Stronger2026');
    await user.type(screen.getByLabelText(/^Confirm new password/), 'Stronger2026');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
    await waitFor(() => expect(within(sessionsList()).getAllByRole('listitem')).toHaveLength(1));
    expect(screen.getByLabelText(/^Current password/)).toHaveValue('');
  });

  it('does not allow the email as the new password', async () => {
    const { user } = await renderAccount();
    await user.type(await screen.findByLabelText(/^New password/), 'owner@atlasfitness.lk1');
    expect(
      within(screen.getByRole('list', { name: 'Password requirements' })).getByText(
        /not your email/,
      ),
    ).toHaveTextContent('(met)');

    await user.clear(screen.getByLabelText(/^New password/));
    await user.type(screen.getByLabelText(/^New password/), 'OWNER@atlasfitness.lk');
    expect(
      within(screen.getByRole('list', { name: 'Password requirements' })).getByText(
        /not your email/,
      ),
    ).toHaveTextContent('(not met)');
  });

  it('shows recent sign-ins', async () => {
    await renderAccount();
    const table = await screen.findByRole('table', { name: 'Your recent sign-ins' });
    expect(within(table).getAllByRole('row')).toHaveLength(11); // header + 10
  });

  it('shows the verification banner for an unverified email', async () => {
    await renderAccount('unverified@atlasfitness.lk');
    expect(await screen.findByText(/Please verify/)).toHaveTextContent(
      'unverified@atlasfitness.lk',
    );
  });

  it.each([
    ['admin@fitora.lk', '/platform/account'],
    ['member@atlasfitness.lk', '/portal/account'],
  ])('is available to %s at %s', async (email, route) => {
    const { router } = await renderAccount(email, route);
    expect(router.state.location.pathname).toBe(route);
    expect(screen.getByRole('heading', { level: 1, name: 'My account' })).toBeInTheDocument();
  });
});
