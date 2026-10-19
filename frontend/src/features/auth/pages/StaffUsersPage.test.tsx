import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { MOCK_BRANCH_IDS, authHandlers, mockSignIn, resetAuthMocks } from '../mocks';
import type { InviteStaffRequest } from '../types';

// Lazy route: load the page module once so a cold import can't eat the 1 s
// findBy* timeout of the first test (see AccountPage.test.tsx).
beforeAll(async () => {
  await import('./StaffUsersPage');
}, 30_000);
beforeEach(() => server.use(...authHandlers));
afterEach(resetAuthMocks);

/** First app mount in a worker can exceed 1 s on a busy machine; it's setup. */
const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderStaffUsers(route = '/app/settings/staff-users') {
  const ui = renderApp({ route, user: mockSignIn('owner@powerhouse.lk') });
  await screen.findByRole('table', { name: 'Staff users' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

const table = () => screen.getByRole('table', { name: 'Staff users' });
const bodyRows = () => within(table()).getAllByRole('row').slice(1);
const rowOf = (name: string) => {
  const row = bodyRows().find((r) => within(r).queryByText(name));
  if (!row) throw new Error(`No row for ${name}`);
  return row;
};

describe('StaffUsersPage', () => {
  it('lists staff with role, branches and status', async () => {
    await renderStaffUsers();

    expect(bodyRows()).toHaveLength(8);
    const chamari = rowOf('Chamari Atapattu');
    expect(chamari).toHaveTextContent('Trainer');
    expect(chamari).toHaveTextContent('Kandy');
    expect(chamari).toHaveTextContent('Invited');
    expect(chamari).toHaveTextContent('Never');
    expect(rowOf('Nimal Perera')).toHaveTextContent('All branches');
  });

  it('blocks deactivating yourself', async () => {
    let deactivateCalls = 0;
    server.use(
      http.post(apiUrl('/users/:id/deactivate'), () => {
        deactivateCalls += 1;
        return HttpResponse.json({}, { status: 500 });
      }),
    );
    const { user } = await renderStaffUsers();

    const me = rowOf('Nimal Perera');
    expect(within(me).getByText('You')).toBeInTheDocument();
    const deactivate = within(me).getByRole('button', { name: 'Deactivate Nimal Perera' });
    expect(deactivate).toBeDisabled();
    expect(me).toHaveTextContent("You can't deactivate your own account.");

    await user.click(deactivate);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deactivateCalls).toBe(0);
  });

  it('deactivates and re-activates another user after confirmation', async () => {
    const { user } = await renderStaffUsers();

    await user.click(screen.getByRole('button', { name: 'Deactivate Kasun Jayasuriya' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Deactivate Kasun Jayasuriya?',
    });
    await user.click(within(confirm).getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(rowOf('Kasun Jayasuriya')).toHaveTextContent('Inactive'));

    await user.click(screen.getByRole('button', { name: 'Activate Kasun Jayasuriya' }));
    const activate = await screen.findByRole('alertdialog', { name: 'Activate Kasun Jayasuriya?' });
    await user.click(within(activate).getByRole('button', { name: 'Activate' }));
    await waitFor(() => expect(rowOf('Kasun Jayasuriya')).toHaveTextContent('Active'));
  });

  it('invites a user with role, branches and a normalised phone number', async () => {
    let sent: InviteStaffRequest | undefined;
    server.use(
      http.post(apiUrl('/users/invite'), async ({ request }) => {
        sent = (await request.json()) as InviteStaffRequest;
        return HttpResponse.json(
          {
            ...sent,
            id: '11111111-0000-0000-0000-000000000200',
            phone: sent.phone ?? null,
            status: 'INVITED',
            emailVerified: false,
            lastLoginAt: null,
            createdAt: new Date().toISOString(),
          },
          { status: 201 },
        );
      }),
    );
    const { user } = await renderStaffUsers();

    await user.click(screen.getByRole('button', { name: 'Invite staff' }));
    const dialog = await screen.findByRole('dialog', { name: 'Invite staff user' });
    await user.type(within(dialog).getByLabelText(/^Full name/), 'Sanduni Herath');
    await user.type(within(dialog).getByLabelText(/^Email/), 'Sanduni@PowerHouse.lk');
    await user.type(within(dialog).getByLabelText(/^Mobile number/), '077 123 4567');
    await user.selectOptions(within(dialog).getByLabelText(/^Role/), 'TRAINER');

    // No branch chosen yet → blocked client-side.
    await user.click(within(dialog).getByRole('button', { name: 'Send invitation' }));
    expect(await within(dialog).findByText('Choose at least one branch')).toBeInTheDocument();
    expect(sent).toBeUndefined();

    await user.click(within(dialog).getByRole('checkbox', { name: /Kandy/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual({
      fullName: 'Sanduni Herath',
      email: 'sanduni@powerhouse.lk',
      phone: '+94771234567',
      role: 'TRAINER',
      branchIds: [MOCK_BRANCH_IDS.kandy],
    });
    expect(screen.getByText('Invitation sent to sanduni@powerhouse.lk')).toBeInTheDocument();
  });

  it('shows a taken email on the email field', async () => {
    const { user } = await renderStaffUsers();

    await user.click(screen.getByRole('button', { name: 'Invite staff' }));
    const dialog = await screen.findByRole('dialog', { name: 'Invite staff user' });
    await user.type(within(dialog).getByLabelText(/^Full name/), 'Duplicate');
    await user.type(within(dialog).getByLabelText(/^Email/), 'trainer@powerhouse.lk');
    await user.click(within(dialog).getByRole('checkbox', { name: /Colombo/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Send invitation' }));

    expect(
      await within(dialog).findByText('A staff user with this email already exists'),
    ).toBeInTheDocument();
  });

  it('does not offer a role change when editing yourself', async () => {
    const { user } = await renderStaffUsers();

    await user.click(screen.getByRole('button', { name: 'Edit Nimal Perera' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Nimal Perera' });
    expect(within(dialog).queryByLabelText(/^Role/)).not.toBeInTheDocument();
    expect(dialog).toHaveTextContent("You can't change your own role.");
    expect(within(dialog).getByLabelText(/^Email/)).toHaveAttribute('readonly');
  });

  it('filters by role and search, keeping the filters in the URL', async () => {
    const { user, router } = await renderStaffUsers();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Role' }), 'RECEPTIONIST');
    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(router.state.location.search).toContain('role=RECEPTIONIST');

    await user.type(screen.getByRole('searchbox'), 'lahiru');
    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    expect(rowOf('Lahiru Gunasekara')).toBeInTheDocument();
    expect(router.state.location.search).toContain('search=lahiru');
  });

  it('opens the sign-in history of a user', async () => {
    const { user } = await renderStaffUsers();

    await user.click(screen.getByRole('button', { name: 'Sign-in history of Kasun Jayasuriya' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Sign-in history: Kasun Jayasuriya',
    });
    const history = await within(dialog).findByRole('table', {
      name: 'Sign-ins of Kasun Jayasuriya',
    });
    expect(within(history).getAllByRole('row').length).toBeGreaterThan(1);
  });

  it('is owner-only', async () => {
    renderApp({ route: '/app/settings/staff-users', user: 'RECEPTIONIST' });
    expect(
      await screen.findByRole(
        'heading',
        { name: 'Access denied' },
        { timeout: PAGE_READY_TIMEOUT_MS },
      ),
    ).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).queryByRole('link', { name: 'Staff users' })).not.toBeInTheDocument();
  });
});
