import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { FOLLOW_UPS_DUE_PATH, FollowUpsDueCard } from './FollowUpsDueCard';

function renderCard() {
  // The CRM mocks read the caller from the token: act as the mock receptionist (Colombo).
  const user = createMockUser('RECEPTIONIST');
  tokenStore.set(`mock.${user.id}`);
  return renderWithProviders(<FollowUpsDueCard />, { route: '/app/reception', user });
}

const card = () => screen.getByRole('region', { name: 'Follow-ups due' });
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

describe('FollowUpsDueCard', () => {
  it('lists the branch’s follow-ups due today, overdue first, linking to each lead', async () => {
    const seen = spyOnQueue();
    renderCard();

    await waitFor(() => expect(rows()).toHaveLength(2));
    const [nimali, kasun] = rows();
    // Nimali is 3 hours overdue, Kasun is due later today; both Colombo.
    expect(nimali).toHaveTextContent('Nimali Perera');
    expect(nimali).toHaveTextContent('+94771234501 · Call · Due');
    expect(kasun).toHaveTextContent('Kasun Silva');
    // Amal is overdue at Nugegoda, another branch.
    expect(card()).not.toHaveTextContent('Amal');
    expect(within(nimali!).getByRole('link')).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/app\/leads\/[0-9a-f-]+$/),
    );
    expect(card()).toHaveTextContent('2 due today');
    expect(seen.at(-1)).toEqual({ due: 'DUE', size: '5' });
  });

  it('links View all to the Leads page filtered to due follow-ups', async () => {
    renderCard();
    expect(await screen.findByRole('link', { name: 'View all' })).toHaveAttribute(
      'href',
      FOLLOW_UPS_DUE_PATH,
    );
    expect(FOLLOW_UPS_DUE_PATH).toBe('/app/leads?followUp=DUE');
  });

  it('shows an error with Try again, and Try again refetches', async () => {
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

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No lead follow-ups due today.')).toBeInTheDocument();
    expect(calls).toBe(2);
  });
});
