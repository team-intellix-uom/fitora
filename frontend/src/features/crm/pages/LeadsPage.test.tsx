import { screen, waitFor, within } from '@testing-library/react';

import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

// Lazy routes: load the page modules once so a cold import can't eat the 1 s
// findBy* timeout of the first test.
beforeAll(async () => {
  await Promise.all([import('./LeadsPage'), import('./LeadDetailPage')]);
}, 30_000);

const READY = { timeout: 5_000 };

async function renderLeads(role: 'OWNER' | 'RECEPTIONIST', route = '/app/leads') {
  const ui = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('table', { name: 'Leads' }, READY);
  return ui;
}

const table = () => screen.getByRole('table', { name: 'Leads' });
const bodyRows = () => within(table()).getAllByRole('row').slice(1);
const filters = () => within(screen.getByRole('search', { name: 'Filter leads' }));

describe('LeadsPage', () => {
  it("lists the branch's open leads and the follow-ups due", async () => {
    await renderLeads('RECEPTIONIST');

    await waitFor(() => expect(bodyRows()).toHaveLength(4));
    expect(table()).toHaveTextContent('Nimali Perera');
    expect(table()).toHaveTextContent('077 123 4501');
    expect(table()).not.toHaveTextContent('Sanduni'); // converted: closed
    expect(table()).not.toHaveTextContent('Amal'); // Nugegoda
    expect(filters().queryByRole('combobox', { name: 'Filter by branch' })).not.toBeInTheDocument();

    const due = await screen.findByRole('list', { name: 'Follow-ups due' }, READY);
    expect(within(due).getByRole('link', { name: 'Nimali Perera' })).toBeInTheDocument();
    expect(within(due).getAllByText('Overdue').length).toBeGreaterThan(0);
  });

  it('lets an owner see every branch and closed leads', async () => {
    const { user } = await renderLeads('OWNER');

    await user.selectOptions(filters().getByRole('combobox', { name: 'Filter by branch' }), 'ALL');
    await waitFor(() => expect(bodyRows()).toHaveLength(7));
    expect(table()).toHaveTextContent('Amal Dissanayake');
    expect(table()).not.toHaveTextContent('Other Gym'); // another tenant

    await user.selectOptions(filters().getByRole('combobox', { name: 'Status' }), 'ALL');
    await waitFor(() => expect(bodyRows()).toHaveLength(10));
  });

  it('filters by follow-up state', async () => {
    const { user } = await renderLeads('RECEPTIONIST');

    await user.selectOptions(filters().getByRole('combobox', { name: 'Follow-up' }), 'OVERDUE');

    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    expect(bodyRows()[0]).toHaveTextContent('Nimali Perera');
  });

  it('blocks a second open lead with the same phone, then adds a new one', async () => {
    const { user, router } = await renderLeads('RECEPTIONIST');

    await user.click(screen.getByRole('button', { name: 'New lead' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'New lead' }));
    await user.type(dialog.getByLabelText(/^First name/), 'Dinuka');
    await user.type(dialog.getByLabelText(/^Phone/), '077 123 4501');
    await user.click(dialog.getByRole('button', { name: 'Add lead' }));

    expect(
      await dialog.findByText('Another open lead already has this phone number.', {}, READY),
    ).toBeInTheDocument();
    expect(dialog.getByRole('link', { name: 'Find the other lead' })).toBeInTheDocument();

    await user.clear(dialog.getByLabelText(/^Phone/));
    await user.type(dialog.getByLabelText(/^Phone/), '0779998877');
    await user.click(dialog.getByRole('button', { name: 'Add lead' }));

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/app\/leads\/[\w-]+$/));
    expect(await screen.findByRole('heading', { name: 'Dinuka' }, READY)).toBeInTheDocument();
    // The first follow-up was scheduled with the lead.
    const followUps = await screen.findByRole('list', { name: 'Follow-ups' }, READY);
    expect(within(followUps).getByText('Call')).toBeInTheDocument();
  });
});
