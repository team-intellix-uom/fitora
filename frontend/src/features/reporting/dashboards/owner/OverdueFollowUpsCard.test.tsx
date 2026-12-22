import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { leadPath } from '@/features/crm';
import { tokenStore, type AuthUser } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { formatDateTime } from '@/lib/utils/date';
import { ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { OverdueFollowUpsCard } from './OverdueFollowUpsCard';

/** The CRM mocks read the caller from the token: act as the mock owner. */
function signInAsOwner(): AuthUser {
  const user = createMockUser('OWNER');
  tokenStore.set(`mock.${user.id}`);
  return user;
}

function renderCard(branchId?: string) {
  return renderWithProviders(<OverdueFollowUpsCard branchId={branchId} />, {
    route: '/app/dashboard',
    user: signInAsOwner(),
  });
}

const card = () => screen.getByRole('region', { name: 'Overdue follow-ups' });
const rows = () => within(within(card()).getByRole('list')).getAllByRole('listitem');

/** Records the query of every follow-up queue request; the CRM mock still answers. */
function spyOnQueue(): Array<Record<string, string>> {
  const seen: Array<Record<string, string>> = [];
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    if (url.pathname.endsWith('/leads/followups')) seen.push(Object.fromEntries(url.searchParams));
  });
  return seen;
}

afterEach(() => server.events.removeAllListeners());

describe('OverdueFollowUpsCard', () => {
  it('lists overdue follow-ups of every branch, oldest first, with phone, channel and due time', async () => {
    const seen = spyOnQueue();
    renderCard();

    await waitFor(() => expect(rows()).toHaveLength(2));
    const [amal, nimali] = rows();
    // Amal (Nugegoda) is 2 days overdue, Nimali (Colombo) 3 hours.
    expect(amal).toHaveTextContent('Amal Dissanayake');
    expect(amal).toHaveTextContent('+94771234507 · Call · Due');
    expect(nimali).toHaveTextContent('Nimali Perera');
    expect(nimali).toHaveTextContent('+94771234501 · Call · Due');
    // Due later today, not overdue.
    expect(card()).not.toHaveTextContent('Kasun');
    expect(seen.at(-1)).toEqual({ due: 'OVERDUE', size: '5', branchId: 'ALL' });
  });

  it('shows the due time in Asia/Colombo', async () => {
    const dueAt = '2026-12-01T04:30:00Z'; // 10:00 am in Colombo
    server.use(
      http.get(apiUrl('/leads/followups'), () =>
        HttpResponse.json({
          content: [
            {
              id: 'f-1',
              leadId: 'lead-1',
              channel: 'WHATSAPP',
              status: 'SCHEDULED',
              dueAt,
              completedAt: null,
              outcome: null,
              notes: null,
              overdue: true,
              createdAt: dueAt,
              lead: {
                id: 'lead-1',
                fullName: 'Test Lead',
                phone: '+94770000000',
                status: 'NEW',
                branchId: ATLAS_NUGEGODA_BRANCH_ID,
              },
            },
          ],
          page: 0,
          size: 5,
          totalElements: 1,
          totalPages: 1,
        }),
      ),
    );
    renderCard();

    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(formatDateTime(dueAt)).toMatch(/10:00 am/i);
    expect(rows()[0]).toHaveTextContent(
      `+94770000000 · WhatsApp · Due ${formatDateTime(dueAt)}`,
    );
  });

  it('links each row to the lead', async () => {
    renderCard();

    await waitFor(() => expect(rows()).toHaveLength(2));
    for (const row of rows()) {
      const link = within(row).getByRole('link');
      expect(link.getAttribute('href')).toMatch(/^\/app\/leads\/[^/]+$/);
    }
    const amalLink = within(rows()[0]!).getByRole('link');
    const leadId = amalLink.getAttribute('href')!.split('/').at(-1)!;
    expect(amalLink).toHaveAttribute('href', leadPath(leadId));
    expect(within(card()).getByRole('link', { name: 'View leads' })).toHaveAttribute(
      'href',
      '/app/leads',
    );
  });

  it("follows the dashboard's branch filter", async () => {
    const seen = spyOnQueue();
    renderCard(ATLAS_NUGEGODA_BRANCH_ID);

    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]).toHaveTextContent('Amal Dissanayake');
    expect(seen.at(-1)).toEqual({
      due: 'OVERDUE',
      size: '5',
      branchId: ATLAS_NUGEGODA_BRANCH_ID,
    });
  });

  it('shows "No overdue follow-ups" when nothing is past due', async () => {
    server.use(
      http.get(apiUrl('/leads/followups'), () =>
        HttpResponse.json({ content: [], page: 0, size: 5, totalElements: 0, totalPages: 0 }),
      ),
    );
    renderCard();

    expect(await screen.findByText('No overdue follow-ups')).toBeInTheDocument();
    expect(within(card()).queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows an error with Retry, and Retry refetches', async () => {
    let calls = 0;
    server.use(
      http.get(apiUrl('/leads/followups'), () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ title: 'Boom' }, { status: 500 })
          : HttpResponse.json({ content: [], page: 0, size: 5, totalElements: 0, totalPages: 0 });
      }),
    );
    const { user } = renderCard();

    const alert = await within(await screen.findByRole('region', { name: 'Overdue follow-ups' }))
      .findByRole('alert');
    expect(alert).toHaveTextContent('Could not load follow-ups');
    await user.click(within(alert).getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(calls).toBe(2));
    expect(await screen.findByText('No overdue follow-ups')).toBeInTheDocument();
  });
});
