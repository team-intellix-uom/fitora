import { screen, waitFor, within } from '@testing-library/react';

import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

beforeAll(async () => {
  await Promise.all([
    import('./LeadsPage'),
    import('./LeadDetailPage'),
    import('./ConvertLeadPage'),
  ]);
}, 30_000);

const READY = { timeout: 5_000 };

/** Open a lead from the list, as a user would. */
async function openLead(name: string, role: 'OWNER' | 'RECEPTIONIST' = 'RECEPTIONIST') {
  const ui = renderApp({ route: '/app/leads', user: signInAs(role) });
  const table = await screen.findByRole('table', { name: 'Leads' }, READY);
  await ui.user.click(await within(table).findByRole('link', { name }, READY));
  await screen.findByRole('heading', { name, level: 1 }, READY);
  return ui;
}

describe('LeadDetailPage', () => {
  it('logging a contact moves a new lead to Contacted', async () => {
    const { user } = await openLead('Ruwan Jayasinghe');
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(await screen.findByText('No follow-ups yet', {}, READY)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Log contact' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Log a contact' }));
    await user.selectOptions(dialog.getByLabelText(/^Outcome/), 'REACHED');
    await user.type(dialog.getByLabelText(/^Notes/), 'Coming on Saturday');
    await user.click(dialog.getByRole('button', { name: 'Log' }));

    expect(await screen.findByText('Contacted', {}, READY)).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Follow-ups' }, READY);
    expect(list).toHaveTextContent('Reached');
    expect(list).toHaveTextContent('Coming on Saturday');
  });

  it('completes a follow-up and schedules the next one', async () => {
    const { user } = await openLead('Nimali Perera');
    const list = await screen.findByRole('list', { name: 'Follow-ups' }, READY);
    expect(within(list).getByText('Overdue')).toBeInTheDocument();

    await user.click(within(list).getByRole('button', { name: 'Done' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Follow-up done' }));
    await user.selectOptions(dialog.getByLabelText(/^Outcome/), 'NO_ANSWER');
    await user.click(dialog.getByLabelText('Schedule the next follow-up'));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), READY);
    const updated = screen.getByRole('list', { name: 'Follow-ups' });
    await waitFor(() => expect(updated).toHaveTextContent('No answer'));
    expect(within(updated).queryByText('Overdue')).not.toBeInTheDocument();
    expect(within(updated).getAllByRole('button', { name: 'Done' })).toHaveLength(1);
  });

  it('needs a reason to mark a lead lost, and closes its follow-ups', async () => {
    const { user } = await openLead('Kasun Silva');

    await user.click(screen.getByRole('button', { name: 'Change status' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Change status' }));
    await user.selectOptions(dialog.getByLabelText(/^New status/), 'LOST');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await dialog.findByText('Say why the lead was lost')).toBeInTheDocument();

    await user.type(dialog.getByLabelText(/^Why was the lead lost/), 'Too expensive');
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Too expensive', {}, READY)).toBeInTheDocument();
    expect(screen.getByText('Lost')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Schedule' })).not.toBeInTheDocument();
    // A lost lead who comes back can still be converted.
    expect(screen.getByRole('link', { name: 'Convert to member' })).toBeInTheDocument();
  });

  it('only an owner can delete a lead', async () => {
    await openLead('Ishara Fernando');
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('an owner deletes a lead and returns to the list', async () => {
    const { user, router } = await openLead('Ishara Fernando', 'OWNER');

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Delete lead' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/app/leads'), READY);
    const table = await screen.findByRole('table', { name: 'Leads' }, READY);
    await waitFor(() => expect(table).not.toHaveTextContent('Ishara'));
  });
});
