import { screen, within } from '@testing-library/react';

import { ROLE_HOME, type Role } from '@/lib/auth';
import { renderApp } from '@/test/render';

/** Each role lands on its home, in the right layout, with a role-filtered menu. */
describe('app routing by role', () => {
  it.each<[Role, string, string]>([
    ['OWNER', 'Your gym, at a glance.', 'Main'],
    ['RECEPTIONIST', 'Reception', 'Main'],
    ['FINANCE', 'Finance', 'Main'],
    ['TRAINER', 'Trainer home', 'Main'],
    ['SUPER_ADMIN', 'Platform overview', 'Platform'],
    ['MEMBER', 'Home', 'Portal'],
  ])('%s lands on its home page', async (role, heading, navLabel) => {
    const { router } = renderApp({ route: '/', user: role });

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(ROLE_HOME[role]);
    expect(screen.getByRole('navigation', { name: navLabel })).toBeInTheDocument();
  });

  it('filters the staff sidebar by role', async () => {
    renderApp({ route: '/', user: 'FINANCE' });
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    const links = within(nav)
      .getAllByRole('link')
      .map((a) => a.textContent);

    expect(links).toEqual(['Finance', 'Memberships', 'Billing', 'Reports', 'My account']);
  });

  it('gives OWNER every staff menu item', async () => {
    renderApp({ route: '/', user: 'OWNER' });
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link')).toHaveLength(17);
  });

  it('shows Forbidden when a member opens a staff page', async () => {
    renderApp({ route: '/app/members', user: 'MEMBER' });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });

  it('shows Forbidden inside the staff layout for a staff page outside the role', async () => {
    renderApp({ route: '/app/settings', user: 'TRAINER' });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('labels placeholder pages with their owning module', async () => {
    renderApp({ route: '/app/classes', user: 'OWNER' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Classes' })).toBeInTheDocument();
    expect(screen.getByText('Module 8 · Group Classes · Member 4')).toBeInTheDocument();
  });

  it('opens the real invoices page from /app/billing', async () => {
    const { router } = renderApp({ route: '/app/billing', user: 'OWNER' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoices' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app/billing/invoices');
    expect(screen.getByRole('table', { name: 'Invoices' })).toBeInTheDocument();
  });

  it('sends signed-out visitors to the login page', async () => {
    renderApp({ route: '/app/members', user: null });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to Fitora' }),
    ).toBeInTheDocument();
  });

  it('renders NotFound for unknown URLs', async () => {
    renderApp({ route: '/nope', user: null });
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
