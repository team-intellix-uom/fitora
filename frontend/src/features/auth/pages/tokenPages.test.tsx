import { screen, waitFor, within } from '@testing-library/react';

import { renderApp } from '@/test/render';

// Pages are lazy routes: the router renders nothing until the page module has
// loaded. Load them once up front so a slow cold import can't eat the 1 s
// findBy* timeout of the first tests.
beforeAll(async () => {
  await Promise.all([
    import('./ResetPasswordPage'),
    import('./AcceptInvitationPage'),
    import('./VerifyEmailPage'),
    import('./ForgotPasswordPage'),
  ]);
}, 30_000);

async function fillPasswords(
  ui: ReturnType<typeof renderApp>,
  password: string,
  confirm = password,
) {
  await ui.user.type(await screen.findByLabelText(/^New password/), password);
  await ui.user.type(screen.getByLabelText(/^Confirm new password/), confirm);
}

/**
 * A data router updates `location` only after the target lazy page has loaded,
 * which can take over 1 s cold on a busy machine; that load is not under test.
 */
const NAVIGATION_TIMEOUT_MS = 5_000;
describe('ResetPasswordPage', () => {
  it('updates the policy checklist live', async () => {
    const ui = renderApp({ route: '/reset-password?token=valid-token', user: null });
    const checklist = await screen.findByRole('list', { name: 'Password requirements' });
    const item = (name: RegExp) => within(checklist).getByText(name);

    expect(item(/At least 8 characters/)).toHaveTextContent('(not met)');
    await ui.user.type(screen.getByLabelText(/^New password/), 'abc1');
    expect(item(/Contains a letter/)).toHaveTextContent('(met)');
    expect(item(/Contains a number/)).toHaveTextContent('(met)');
    expect(item(/At least 8 characters/)).toHaveTextContent('(not met)');
  });

  it('blocks a weak password and mismatched confirmation', async () => {
    const ui = renderApp({ route: '/reset-password?token=valid-token', user: null });
    await fillPasswords(ui, 'abcdefgh', 'different');
    await ui.user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(await screen.findByText('Password must contain a number')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
  });

  it('sets the new password', async () => {
    const ui = renderApp({ route: '/reset-password?token=valid-token', user: null });
    await fillPasswords(ui, 'NewPassw0rd');
    await ui.user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(await screen.findByRole('heading', { name: 'Password updated' })).toBeInTheDocument();
  });

  it('explains an expired link', async () => {
    const ui = renderApp({ route: '/reset-password?token=expired-token', user: null });
    await fillPasswords(ui, 'NewPassw0rd');
    await ui.user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Link expired');
    expect(screen.getByRole('link', { name: 'Request a new link' })).toBeInTheDocument();
  });

  it('handles a link without a token', async () => {
    renderApp({ route: '/reset-password', user: null });
    expect(await screen.findByRole('heading', { name: 'Invalid reset link' })).toBeInTheDocument();
  });
});

describe('AcceptInvitationPage', () => {
  it('activates the account and signs the user in', async () => {
    const ui = renderApp({ route: '/accept-invitation?token=valid-token', user: null });
    await fillPasswords(ui, 'Welcome2026');
    await ui.user.click(screen.getByRole('button', { name: 'Activate account' }));

    await waitFor(() => expect(ui.router.state.location.pathname).toBe('/app/reception'), {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
  });

  it('explains an invitation that was already used', async () => {
    const ui = renderApp({ route: '/accept-invitation?token=used-token', user: null });
    await fillPasswords(ui, 'Welcome2026');
    await ui.user.click(screen.getByRole('button', { name: 'Activate account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invitation already accepted');
  });
});

describe('VerifyEmailPage', () => {
  it('confirms a valid link', async () => {
    renderApp({ route: '/verify-email?token=valid-token', user: null });
    expect(await screen.findByRole('heading', { name: 'Email verified' })).toBeInTheDocument();
    expect(screen.getByText('unverified@atlasfitness.lk')).toBeInTheDocument();
  });

  it('explains an expired link', async () => {
    renderApp({ route: '/verify-email?token=expired-token', user: null });
    expect(await screen.findByRole('heading', { name: 'Email not verified' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Link expired');
  });
});

describe('ForgotPasswordPage', () => {
  it('always confirms, without revealing whether the account exists', async () => {
    const ui = renderApp({ route: '/forgot-password', user: null });
    await ui.user.type(await screen.findByLabelText(/Gym ID/), 'atlas-fitness');
    await ui.user.type(screen.getByLabelText(/^Email/), 'nobody@atlasfitness.lk');
    await ui.user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByText(/If an account exists for/)).toHaveTextContent(
      'nobody@atlasfitness.lk',
    );
  });
});
