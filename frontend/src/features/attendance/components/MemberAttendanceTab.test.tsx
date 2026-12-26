import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { tokenStore, type Role } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { renderApp } from '@/test/render';

import { mockMemberId } from '../mocks';

const READY = { timeout: 5_000 };
/** Malsha Ekanayake, a regular with visits at Colombo. */
const REGULAR = mockMemberId(112);
/** Piumi Herath's membership expired, so no visits. */
const NO_VISITS = mockMemberId(105);

// The feature index registers the tab (renderApp loads every feature).
beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

async function renderTab(memberId: string, role: Role = 'RECEPTIONIST') {
  // The members mocks read the caller from the access token.
  const user = createMockUser(role);
  tokenStore.set(`mock.${user.id}`);
  const result = renderApp({ route: `/app/members/${memberId}?tab=attendance`, user });
  await screen.findByRole('tab', { name: 'Attendance' }, READY);
  return result;
}

const table = () => screen.getByRole('table', { name: 'Member attendance' });
const bodyRows = () => within(table()).getAllByRole('row').slice(1);
/** Waits past the skeleton rows for real visits. */
const visitsShown = () =>
  waitFor(() => expect(within(table()).getAllByText('Colombo').length).toBeGreaterThan(0), READY);

describe('MemberAttendanceTab', () => {
  it.each<Role>(['OWNER', 'RECEPTIONIST'])(
    "shows the member's visits at the branch to %s",
    async (role) => {
      await renderTab(REGULAR, role);
      expect(screen.getByRole('tab', { name: 'Attendance' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await visitsShown();

      const headers = within(table())
        .getAllByRole('columnheader')
        .map((h) => h.textContent);
      expect(headers).not.toContain('Member');
      bodyRows().forEach((row) => expect(row).toHaveTextContent('Colombo'));
    },
  );

  it('filters by date and clears the filter', async () => {
    const { user } = await renderTab(REGULAR);
    await visitsShown();

    const filters = within(screen.getByRole('search', { name: 'Filter member attendance' }));
    fireEvent.change(filters.getByLabelText('From'), { target: { value: '2000-01-01' } });
    fireEvent.change(filters.getByLabelText('To'), { target: { value: '2000-01-31' } });
    expect(
      await screen.findByText('No visits match these dates', undefined, READY),
    ).toBeInTheDocument();

    await user.click(filters.getByRole('button', { name: 'Clear filters' }));
    await visitsShown();
  });

  it("flags a 'To' date before 'From'", async () => {
    await renderTab(REGULAR);
    const filters = within(
      await screen.findByRole('search', { name: 'Filter member attendance' }, READY),
    );
    fireEvent.change(filters.getByLabelText('From'), { target: { value: '2026-02-10' } });
    fireEvent.change(filters.getByLabelText('To'), { target: { value: '2026-02-01' } });
    expect(await screen.findByText("'To' must be on or after 'From'")).toBeInTheDocument();
  });

  it('shows the empty state for a member without visits', async () => {
    await renderTab(NO_VISITS, 'OWNER');
    expect(await screen.findByText('No visits recorded yet', undefined, READY)).toBeInTheDocument();
  });
});
