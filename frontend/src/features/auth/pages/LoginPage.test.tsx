import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { MOCK_PASSWORD, MOCK_TENANT_SLUG } from '../mocks';

// Pages are lazy routes: the router renders nothing until the page module has
// loaded. Load it once up front so a slow cold import can't eat the 1 s findBy*
// timeout of the first tests.
beforeAll(async () => {
  await import('./LoginPage');
}, 30_000);

type Ui = ReturnType<typeof renderApp>;

async function signIn(
  { user }: Ui,
  { slug, email, password }: { slug?: string; email: string; password: string },
) {
  if (slug !== undefined) {
    const slugInput = screen.getByLabelText(/Gym ID/);
    await user.clear(slugInput);
    await user.type(slugInput, slug);
  }
  await user.type(screen.getByLabelText(/^Email/), email);
  await user.type(screen.getByLabelText(/^Password/), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

/**
 * A data router updates `location` only after the target lazy page has loaded,
 * which can take over 1 s cold on a busy machine; that load is not under test.
 */
const NAVIGATION_TIMEOUT_MS = 5_000;
describe('LoginPage', () => {
  it.each([
    [
      'owner@atlasfitness.lk',
      'wrong-pass1',
      'Sign-in failed',
      /gym ID, email or password is incorrect/,
    ],
    [
      'locked@test.lk',
      MOCK_PASSWORD,
      'Account temporarily locked',
      /Try again after .+ \(Sri Lanka time\)/,
    ],
    ['disabled@test.lk', MOCK_PASSWORD, 'Account deactivated', /Contact your gym owner/],
    ['suspended@test.lk', MOCK_PASSWORD, 'Gym not active', /isn't active right now/],
  ])('shows the right message for %s', async (email, password, title, detail) => {
    const ui = await renderLogin();
    await signIn(ui, { slug: MOCK_TENANT_SLUG, email, password });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(title);
    expect(alert).toHaveTextContent(detail);
    expect(screen.getByLabelText(/^Password/)).toHaveValue('');
    expect(ui.router.state.location.pathname).toBe('/login');
  });

  it('shows the unlock time in Asia/Colombo', async () => {
    server.use(
      http.post('*/api/v1/auth/login', () =>
        HttpResponse.json(
          {
            status: 423,
            code: 'ACCOUNT_LOCKED',
            title: 'Account locked',
            lockedUntil: '2026-10-19T09:00:00Z',
          },
          { status: 423 },
        ),
      ),
    );
    const ui = await renderLogin();
    await signIn(ui, { slug: MOCK_TENANT_SLUG, email: 'x@y.lk', password: 'secret' });

    // 09:00 UTC = 14:30 in Colombo (UTC+5:30)
    expect(await screen.findByRole('alert')).toHaveTextContent(/19 Oct 2026, 02:30\s?pm/i);
  });

  it('signs in, goes to returnTo and remembers the gym ID', async () => {
    const ui = await renderLogin('/login?returnTo=%2Fapp%2Fmembers');
    await signIn(ui, {
      slug: MOCK_TENANT_SLUG,
      email: 'owner@atlasfitness.lk',
      password: MOCK_PASSWORD,
    });

    await waitFor(() => expect(ui.router.state.location.pathname).toBe('/app/members'), {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
    expect(window.localStorage.getItem('fitora.lastTenantSlug')).toBe(MOCK_TENANT_SLUG);

    ui.unmount();
    await renderLogin();
    expect(screen.getByLabelText(/Gym ID/)).toHaveValue(MOCK_TENANT_SLUG);
  });

  it('sends an already signed-in user to returnTo, not their home page', async () => {
    // Right after sign-in this redirect and the returnTo navigation both fire;
    // they must agree or the user can land on their home page instead.
    const ui = renderApp({ route: '/login?returnTo=%2Fapp%2Fmembers', user: 'OWNER' });
    await waitFor(() => expect(ui.router.state.location.pathname).toBe('/app/members'), {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
  });

  it('shows and hides the password', async () => {
    const { user } = await renderLogin();
    const password = screen.getByLabelText(/^Password/);
    await user.type(password, 'secret-pass');
    expect(password).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    const hide = screen.getByRole('button', { name: 'Hide password' });
    expect(hide).toHaveAttribute('aria-pressed', 'true');

    await user.click(hide);
    expect(password).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Show password' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(password).toHaveValue('secret-pass');
  });

  it('submits with Enter', async () => {
    const ui = await renderLogin();
    const slugInput = screen.getByLabelText(/Gym ID/);
    await ui.user.clear(slugInput);
    await ui.user.type(slugInput, MOCK_TENANT_SLUG);
    await ui.user.type(screen.getByLabelText(/^Email/), 'owner@atlasfitness.lk');
    await ui.user.type(screen.getByLabelText(/^Password/), `${MOCK_PASSWORD}{Enter}`);

    await waitFor(() => expect(ui.router.state.location.pathname).not.toBe('/login'), {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
  });

  it('requires the gym ID for gym users', async () => {
    const ui = await renderLogin();
    await signIn(ui, { email: 'owner@atlasfitness.lk', password: MOCK_PASSWORD });
    expect(await screen.findByText('Gym ID is required')).toBeInTheDocument();
  });

  it('has no platform admin link on the gym sign-in page', async () => {
    await renderLogin();
    expect(screen.getByText('Welcome back. Manage your gym in one place.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Platform admin/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Or$/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to gym sign-in' })).not.toBeInTheDocument();
  });

  it('hides the gym ID for platform admins at /platform/login', async () => {
    const ui = await renderLogin('/platform/login');

    expect(screen.getByRole('heading', { name: 'Platform admin sign in' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Gym ID/)).not.toBeInTheDocument();

    await signIn(ui, { email: 'admin@fitora.lk', password: MOCK_PASSWORD });
    await waitFor(() => expect(ui.router.state.location.pathname).toBe('/platform'), {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
  });

  it('still supports the old ?platform=1 link', async () => {
    await renderLogin('/login?platform=1');
    expect(screen.getByRole('heading', { name: 'Platform admin sign in' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Gym ID/)).not.toBeInTheDocument();
  });

  it('goes back to gym sign-in from the platform page, keeping returnTo', async () => {
    const ui = await renderLogin('/platform/login?returnTo=%2Fapp%2Fmembers');
    await ui.user.click(screen.getByRole('link', { name: 'Back to gym sign-in' }));

    expect(await screen.findByLabelText(/Gym ID/)).toBeInTheDocument();
    expect(ui.router.state.location.pathname).toBe('/login');
    expect(ui.router.state.location.search).toBe('?returnTo=%2Fapp%2Fmembers');
  });
});

async function renderLogin(route = '/login') {
  const ui = renderApp({ route, user: null });
  // First mount of the app in a worker can exceed 1 s on a busy machine; waiting
  // for the page is setup, so it gets its own budget.
  await screen.findByRole('button', { name: 'Sign in' }, { timeout: 5_000 });
  return ui;
}
