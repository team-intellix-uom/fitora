import { screen, waitFor, within } from '@testing-library/react';

import { renderApp } from '@/test/render';

import { eraseMember } from '../api';
import { signInAs } from '../testUtils';

// Lazy route: load the page module once so a cold import can't eat the 1 s
// findBy* timeout of the first test (see the auth page tests).
beforeAll(async () => {
  await import('./MembersPage');
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderMembers(role: Parameters<typeof signInAs>[0], route = '/app/members') {
  const ui = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('table', { name: 'Members' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

const table = () => screen.getByRole('table', { name: 'Members' });
const bodyRows = () => within(table()).getAllByRole('row').slice(1);
const filters = () => within(screen.getByRole('search', { name: 'Filter members' }));

describe('MembersPage', () => {
  it('lists members of the current branch with number, phone, status and branch', async () => {
    await renderMembers('RECEPTIONIST');

    expect(bodyRows()).toHaveLength(20);
    expect(screen.getByText(/^1–20 of \d+$/)).toBeInTheDocument();
    const row = bodyRows()[0]!;
    expect(row).toHaveTextContent(/MEM-\d{6}/);
    expect(row).toHaveTextContent(/0\d{2} \d{3} \d{4}/);
    expect(row).toHaveTextContent('Colombo');
    expect(within(row).getByText(/Active|Inactive/)).toBeInTheDocument();
    // No branch filter for non-owners: the server only allows it for OWNER.
    expect(filters().queryByRole('combobox', { name: 'Filter by branch' })).not.toBeInTheDocument();
  });

  it('searches after typing pauses and keeps the search in the URL', async () => {
    const { user, router } = await renderMembers('RECEPTIONIST');
    const firstNumber = /MEM-\d{6}/.exec(bodyRows()[0]!.textContent ?? '')![0];

    await user.type(filters().getByRole('searchbox'), firstNumber);

    await waitFor(() => expect(bodyRows()).toHaveLength(1), { timeout: PAGE_READY_TIMEOUT_MS });
    expect(bodyRows()[0]).toHaveTextContent(firstNumber);
    expect(router.state.location.search).toContain(`search=${firstNumber}`);
  });

  it('filters by status, including archived members', async () => {
    const { user } = await renderMembers('OWNER');

    await user.selectOptions(filters().getByRole('combobox', { name: 'Status' }), 'ARCHIVED');

    await waitFor(() =>
      expect(bodyRows().every((r) => within(r).queryByText('Archived'))).toBe(true),
    );
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });

  it('lists an erased member with a badge and no personal data', async () => {
    signInAs('OWNER');
    await eraseMember('33333333-0000-0000-0001-000000000009'); // archived in the seed

    await renderMembers('OWNER', '/app/members?status=ERASED');

    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    const row = bodyRows()[0]!;
    expect(row).toHaveTextContent('Erased member');
    expect(row).toHaveTextContent(/MEM-\d{6}/);
    expect(within(row).getByText('Erased')).toBeInTheDocument();
  });

  it('lets the owner list every branch', async () => {
    const { user } = await renderMembers('OWNER', '/app/members?status=ALL');

    await user.selectOptions(filters().getByRole('combobox', { name: 'Filter by branch' }), 'ALL');

    await waitFor(() =>
      expect(bodyRows().some((r) => r.textContent?.includes('Nugegoda'))).toBe(true),
    );
  });

  it('shows a trainer only the members assigned to them', async () => {
    await renderMembers('TRAINER');

    expect(screen.getByText(/Members assigned to you/)).toBeInTheDocument();
    expect(bodyRows().length).toBeGreaterThan(0);
    expect(bodyRows().length).toBeLessThan(20);
  });

  it('shows an empty state when nothing matches', async () => {
    renderApp({ route: '/app/members?search=zzzz-nobody', user: signInAs('RECEPTIONIST') });

    expect(
      await screen.findByText(
        'No members match these filters',
        {},
        { timeout: PAGE_READY_TIMEOUT_MS },
      ),
    ).toBeInTheDocument();
  });
});
