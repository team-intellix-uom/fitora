import { screen, waitFor, within } from '@testing-library/react';

import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { authHandlers, mockSignIn, resetAuthMocks } from '../mocks';

// Lazy route: load the page module once so a cold import can't eat the 1 s
// findBy* timeout of the first test (see AccountPage.test.tsx).
beforeAll(async () => {
  await import('./AuditLogPage');
}, 30_000);
beforeEach(() => server.use(...authHandlers));
afterEach(resetAuthMocks);

/** First app mount in a worker can exceed 1 s on a busy machine; it's setup. */
const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderAuditLog(route = '/app/settings/audit-log') {
  const ui = renderApp({ route, user: mockSignIn('owner@powerhouse.lk') });
  await screen.findByRole('table', { name: 'Audit log' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

const bodyRows = () =>
  within(screen.getByRole('table', { name: 'Audit log' }))
    .getAllByRole('row')
    .slice(1);

describe('AuditLogPage', () => {
  it('pages through the log', async () => {
    const { user, router } = await renderAuditLog();

    expect(bodyRows()).toHaveLength(25);
    expect(screen.getByText('1–25 of 60')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('26–50 of 60')).toBeInTheDocument();
    expect(router.state.location.search).toContain('page=1');
  });

  it('filters by action and resets to the first page', async () => {
    const { user, router } = await renderAuditLog('/app/settings/audit-log?page=1');
    await user.selectOptions(screen.getByLabelText('Action'), 'USER_INVITED');

    await waitFor(() => bodyRows().forEach((row) => expect(row).toHaveTextContent('User invited')));
    expect(router.state.location.search).toBe('?action=USER_INVITED');
  });

  it('shows the details of an entry as formatted JSON', async () => {
    const { user } = await renderAuditLog();
    await user.selectOptions(screen.getByLabelText('Action'), 'USER_UPDATED');
    await waitFor(() => expect(bodyRows()[0]).toHaveTextContent('User updated'));

    await user.click(within(bodyRows()[0]!).getByRole('button', { name: /View details/ }));
    const dialog = await screen.findByRole('dialog', { name: 'User updated' });
    const json = within(dialog).getByLabelText('Details JSON');

    expect(json.textContent).toContain('"before": {\n    "role": "RECEPTIONIST"');
    expect(dialog).toHaveTextContent('USER_UPDATED');
  });

  it('flags a date range that ends before it starts', async () => {
    renderApp({
      route: '/app/settings/audit-log?from=2026-10-10&to=2026-10-01',
      user: mockSignIn('owner@powerhouse.lk'),
    });
    expect(
      await screen.findByText("'To' must be on or after 'From'", undefined, {
        timeout: PAGE_READY_TIMEOUT_MS,
      }),
    ).toBeInTheDocument();
  });

  it('is owner-only', async () => {
    renderApp({ route: '/app/settings/audit-log', user: 'FINANCE' });
    expect(
      await screen.findByRole(
        'heading',
        { name: 'Access denied' },
        { timeout: PAGE_READY_TIMEOUT_MS },
      ),
    ).toBeInTheDocument();
  });
});
