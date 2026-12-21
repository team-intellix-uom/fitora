import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { addDays, colomboToday, formatShortDate } from '../dates';
import { mockMemberId } from '../mocks';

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
  // Label sits in the card's header row (label + icon).
  const card = label.parentElement!.parentElement!;
  await waitFor(() => expect(card.querySelector('p.text-heading')).not.toBeNull());
  return Number(card.querySelector('p.text-heading')!.textContent);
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

  describe('check-in result', () => {
    const today = colomboToday();
    const short = (days: number) => formatShortDate(addDays(today, days));

    async function scan(code: string) {
      const ui = await renderReception();
      await ui.user.type(screen.getByLabelText('Card code'), `${code}{Enter}`);
      const card = await screen.findByRole('region', { name: 'Check-in result' });
      return { ...ui, card };
    }

    it.each([
      ['QR-MEM-0103', 'No active membership'],
      ['QR-MEM-0104', `Membership starts on ${short(5)}`],
      ['QR-MEM-0105', `Expired on ${short(-8)}`],
      ['QR-MEM-0106', `Frozen until ${short(10)}`],
      ['QR-MEM-0107', 'Membership cancelled'],
      ['QR-MEM-0108', 'Not valid at this branch (valid at Nugegoda)'],
      ['QR-MEM-0109', 'Outside allowed hours (10:00–16:00)'],
      ['QR-MEM-0110', 'Member is archived'],
    ])('%s is denied: "%s"', async (code, message) => {
      const { card } = await scan(code);
      expect(within(card).getByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
      expect(card).toHaveTextContent(message);
      expect(card).toHaveTextContent('Denied');
    });

    it('grants a valid member with plan and days left, and adds them to today', async () => {
      const { card } = await scan('QR-MEM-0102');
      expect(within(card).getByRole('heading', { name: 'Access granted' })).toBeInTheDocument();
      expect(card).toHaveTextContent('Ruwan Bandara');
      expect(card).toHaveTextContent('MEM-000102');
      expect(card).toHaveTextContent('Monthly Standard · 12 days left');
      expect(within(card).queryByRole('status')).toBeNull();
      expect(
        await screen.findByRole('button', { name: 'Check out Ruwan Bandara' }),
      ).toBeInTheDocument();
    });

    it('shows health warnings in a banner', async () => {
      const { card } = await scan('QR-MEM-0101');
      expect(within(card).getByRole('status')).toHaveTextContent('Health warning on file');
    });

    it('offers Renew (sell flow link) and Collect payment for an expired member', async () => {
      // Billing's mocks don't know attendance's mock members: answer for this member only,
      // so the dialog shows the invoice only if it was opened for the scanned member.
      const sunil = mockMemberId(105);
      server.use(
        http.get(apiUrl('/members/:memberId/invoices'), ({ params }) =>
          params.memberId === sunil
            ? HttpResponse.json({
                content: [
                  {
                    id: '77777777-0000-0000-0000-000000000105',
                    number: 'INV-2026-000105',
                    status: 'ISSUED',
                    source: 'MEMBERSHIP',
                    member: { id: sunil, memberNumber: 'MEM-000105', fullName: 'Sunil Rajapaksa' },
                    branchId: '11111111-0000-0000-0000-000000000001',
                    branchName: 'Colombo',
                    issueDate: addDays(today, -8),
                    dueDate: addDays(today, -1),
                    total: 6500,
                    amountPaid: 0,
                    balanceDue: 6500,
                    overdue: true,
                  },
                ],
                page: 0,
                size: 50,
                totalElements: 1,
                totalPages: 1,
              })
            : HttpResponse.json({ code: 'MEMBER_NOT_FOUND' }, { status: 404 }),
        ),
      );
      const { card, user } = await scan('QR-MEM-0105');
      expect(within(card).getByRole('link', { name: 'Renew' })).toHaveAttribute(
        'href',
        `/app/memberships/sell?memberId=${mockMemberId(105)}`,
      );

      await user.click(within(card).getByRole('button', { name: 'Collect payment' }));
      const dialog = await screen.findByRole('dialog', { name: 'Record payment' });
      expect(await within(dialog).findByText('INV-2026-000105')).toBeInTheDocument();
    });

    it('offers no membership actions for a branch restriction', async () => {
      const { card } = await scan('QR-MEM-0108');
      expect(within(card).queryByRole('link', { name: 'Renew' })).toBeNull();
      expect(within(card).queryByRole('button', { name: 'Collect payment' })).toBeNull();
    });

    it('handles a duplicate check-in (409) and lets staff check the member out', async () => {
      const { card, user } = await scan('QR-MEM-0111');
      expect(within(card).getByRole('heading', { name: 'Already checked in' })).toBeInTheDocument();
      expect(card).toHaveTextContent(/Already checked in at \d{2}:\d{2}/);
      expect(card).toHaveTextContent('Anjali Ratnayake');

      await user.click(within(card).getByRole('button', { name: 'Check out' }));
      expect(await within(card).findByText('Checked out now')).toBeInTheDocument();
    });

    it('treats a second scan of the same card as a duplicate', async () => {
      const { user } = await scan('QR-MEM-0102');
      await user.type(screen.getByLabelText('Card code'), 'QR-MEM-0102{Enter}');
      expect(
        await screen.findByRole('heading', { name: 'Already checked in' }),
      ).toBeInTheDocument();
    });

    it.each([
      ['an unknown card', 'QR-NOPE'],
      ["another gym's member (tenant isolation)", 'QR-MEM-0201'],
    ])('shows "Member not found" for %s', async (_label, code) => {
      const { card } = await scan(code);
      expect(within(card).getByRole('heading', { name: 'Member not found' })).toBeInTheDocument();
    });

    it('clears and refocuses the card code box after a result', async () => {
      await scan('QR-MEM-0103');
      const input = screen.getByLabelText('Card code');
      expect(input).toHaveValue('');
      expect(input).toHaveFocus();
    });

    it('checks in a member found by search', async () => {
      const { user } = await renderReception();
      await user.click(screen.getByRole('tab', { name: 'Search member' }));
      await user.type(screen.getByRole('searchbox', { name: 'Search member' }), 'ruwan');
      await user.click(await screen.findByRole('button', { name: 'Check in Ruwan Bandara' }));

      const card = await screen.findByRole('region', { name: 'Check-in result' });
      expect(within(card).getByRole('heading', { name: 'Access granted' })).toBeInTheDocument();
    });

    it('shows an empty state when search finds nobody', async () => {
      const { user } = await renderReception();
      await user.click(screen.getByRole('tab', { name: 'Search member' }));
      await user.type(screen.getByRole('searchbox', { name: 'Search member' }), 'zzzz');
      expect(await screen.findByText('No members found')).toBeInTheDocument();
    });
  });

  it('shows the placeholder widgets', async () => {
    await renderReception();
    expect(screen.getByRole('heading', { name: 'Expiring today' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Follow-ups' })).toBeInTheDocument();
  });
});
