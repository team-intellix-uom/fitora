import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';

import { ATLAS_TENANT_ID, PULSE_TENANT_ID, apiUrl, validationError } from '@/mocks/db';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { changeTenantStatus } from '../api';
import { signInAs } from '../testUtils';

beforeAll(async () => {
  await import('./TenantDetailPage');
}, 30_000);

async function renderGym(id: string, name: string) {
  const ui = renderApp({ route: `/platform/tenants/${id}`, user: signInAs('SUPER_ADMIN') });
  await screen.findByRole('heading', { level: 1, name });
  return ui;
}

const button = (name: string) => screen.queryByRole('button', { name });

describe('TenantDetailPage', () => {
  it('shows the gym, its owner, its subscription and its branches', async () => {
    await renderGym(ATLAS_TENANT_ID, 'Atlas Fitness');

    expect(screen.getByText('atlas-fitness')).toBeInTheDocument();
    expect(screen.getByText('Nimal Perera')).toBeInTheDocument();
    expect(screen.getByText('Premium')).toBeInTheDocument();
    expect(screen.getByText('Period ends')).toBeInTheDocument();
    expect(screen.getByText('LKR — Sri Lankan rupee')).toBeInTheDocument(); // FR-TEN-02
    const branches = within(await screen.findByRole('table', { name: 'Branches' }));
    expect(await branches.findByText('Nugegoda')).toBeInTheDocument();
    expect(branches.getByText('CMB')).toBeInTheDocument();
  });

  it('suspends a gym with a reason, then activates it again', async () => {
    const { user } = await renderGym(ATLAS_TENANT_ID, 'Atlas Fitness');
    expect(button('Activate')).not.toBeInTheDocument(); // already active

    await user.click(button('Suspend')!);
    const suspend = within(
      await screen.findByRole('alertdialog', { name: 'Suspend Atlas Fitness?' }),
    );
    await user.click(suspend.getByRole('button', { name: 'Suspend gym' }));
    expect(await suspend.findByText('Give a reason')).toBeInTheDocument();
    await user.type(suspend.getByLabelText(/^Reason/), 'Unpaid invoice INV-000123');
    await user.click(suspend.getByRole('button', { name: 'Suspend gym' }));

    expect(await screen.findByText('Reason: Unpaid invoice INV-000123')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(button('Suspend')).not.toBeInTheDocument();

    await user.click(button('Activate')!);
    const activate = within(
      await screen.findByRole('alertdialog', { name: 'Activate Atlas Fitness?' }),
    );
    await user.click(activate.getByRole('button', { name: 'Activate gym' }));
    expect(await activate.findByText('Give a reason')).toBeInTheDocument(); // FR-TEN-07
    await user.type(activate.getByLabelText(/^Reason/), 'Invoice paid');
    await user.click(activate.getByRole('button', { name: 'Activate gym' }));
    await waitFor(() => expect(button('Suspend')).toBeInTheDocument());
    expect(screen.queryByText(/^Reason:/)).not.toBeInTheDocument();

    const history = within(screen.getByRole('table', { name: 'Status history' }));
    await waitFor(() => expect(history.getAllByRole('row')).toHaveLength(4)); // header + 3
    const [, latest, suspended, registered] = history.getAllByRole('row');
    expect(within(latest!).getByText('Activated')).toBeInTheDocument();
    expect(within(latest!).getByText('Invoice paid')).toBeInTheDocument();
    expect(within(suspended!).getByText('Unpaid invoice INV-000123')).toBeInTheDocument();
    expect(within(registered!).getByText('Registered')).toBeInTheDocument();
  });

  it('shows the status history, newest first', async () => {
    await renderGym(PULSE_TENANT_ID, 'Pulse Studio');
    const history = within(await screen.findByRole('table', { name: 'Status history' }));
    expect(await history.findByText('Registered')).toBeInTheDocument();
    for (const header of ['Date', 'Action', 'From', 'To', 'Reason']) {
      expect(history.getByRole('columnheader', { name: header })).toBeInTheDocument();
    }
    expect(history.getByText('Trial')).toBeInTheDocument();
  });

  it("shows the server's reason error inline", async () => {
    server.use(
      http.patch(apiUrl('/platform/tenants/:id/status'), () =>
        validationError([{ field: 'reason', code: 'REQUIRED', message: 'Give a reason' }]),
      ),
    );
    const { user } = await renderGym(PULSE_TENANT_ID, 'Pulse Studio');
    await user.click(button('Suspend')!);
    const dialog = within(await screen.findByRole('alertdialog'));
    await user.type(dialog.getByRole('textbox'), 'Unpaid');
    await user.click(dialog.getByRole('button', { name: 'Suspend gym' }));

    expect(await dialog.findByText('Give a reason')).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument(); // stays open to fix it
  });

  it('cancels a gym for good', async () => {
    const { user } = await renderGym(PULSE_TENANT_ID, 'Pulse Studio');
    expect(screen.getByText('Trial ends')).toBeInTheDocument();

    await user.click(button('Cancel gym')!);
    const dialog = within(await screen.findByRole('alertdialog', { name: 'Cancel Pulse Studio?' }));
    await user.type(dialog.getByLabelText(/^Reason/), 'The owner closed the gym');
    await user.click(dialog.getByRole('button', { name: 'Cancel gym' }));

    expect(await screen.findByText('Reason: The owner closed the gym')).toBeInTheDocument();
    for (const name of ['Activate', 'Suspend', 'Cancel gym']) {
      expect(button(name)).not.toBeInTheDocument();
    }
  });

  it('shows the real status when someone else changed it first', async () => {
    const { user } = await renderGym(PULSE_TENANT_ID, 'Pulse Studio');
    await changeTenantStatus(PULSE_TENANT_ID, { action: 'CANCEL', reason: 'Closed' });

    await user.click(button('Activate')!);
    const dialog = within(await screen.findByRole('alertdialog'));
    await user.type(dialog.getByLabelText(/^Reason/), 'Paid');
    await user.click(dialog.getByRole('button', { name: 'Activate gym' }));

    expect(await screen.findByText("A cancelled gym can't be activated.")).toBeInTheDocument();
    expect(await screen.findByText('Reason: Closed')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('changes the plan with a reason and shows it in the history (FR-TEN-08)', async () => {
    const { user } = await renderGym(PULSE_TENANT_ID, 'Pulse Studio');

    await user.click(button('Change plan')!);
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Change plan of Pulse Studio' }),
    );
    const save = dialog.getByRole('button', { name: 'Change plan' });
    expect(dialog.getByLabelText(/^New plan/)).toHaveValue('BASIC');
    expect(save).toBeDisabled(); // the same plan would change nothing

    await user.selectOptions(dialog.getByLabelText(/^New plan/), 'PREMIUM');
    await user.click(save);
    expect(await dialog.findByText('Give a reason')).toBeInTheDocument();
    await user.type(dialog.getByLabelText(/^Reason/), 'Opening a second branch');
    await user.click(save);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Premium')).toBeInTheDocument();
    expect(screen.getByText('Trial ends')).toBeInTheDocument(); // still on trial
    expect(button('Activate')).toBeInTheDocument();

    const history = within(screen.getByRole('table', { name: 'Status history' }));
    await waitFor(() => expect(history.getAllByRole('row')).toHaveLength(3)); // header + 2
    const [, latest] = history.getAllByRole('row');
    expect(within(latest!).getByText('Plan changed')).toBeInTheDocument();
    expect(within(latest!).getByText('Basic plan')).toBeInTheDocument();
    expect(within(latest!).getByText('Premium plan')).toBeInTheDocument();
    expect(within(latest!).getByText('Opening a second branch')).toBeInTheDocument();
  });

  it("shows the server's plan errors inline and hides the action for a cancelled gym", async () => {
    server.use(
      http.patch(apiUrl('/platform/tenants/:id/plan'), () =>
        validationError([{ field: 'reason', code: 'TOO_LONG', message: 'Too long' }]),
      ),
    );
    const { user } = await renderGym(PULSE_TENANT_ID, 'Pulse Studio');
    await user.click(button('Change plan')!);
    const dialog = within(await screen.findByRole('dialog'));
    await user.selectOptions(dialog.getByLabelText(/^New plan/), 'STANDARD');
    await user.type(dialog.getByLabelText(/^Reason/), 'More classes');
    await user.click(dialog.getByRole('button', { name: 'Change plan' }));
    expect(await dialog.findByText('Too long')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument(); // stays open to fix it

    await user.click(dialog.getByRole('button', { name: 'Go back' }));
    await user.click(button('Cancel gym')!);
    const cancel = within(await screen.findByRole('alertdialog'));
    await user.type(cancel.getByLabelText(/^Reason/), 'Closed');
    await user.click(cancel.getByRole('button', { name: 'Cancel gym' }));
    await waitFor(() => expect(button('Change plan')).not.toBeInTheDocument());
  });

  it('says when someone else cancelled the gym before the plan change', async () => {
    const { user } = await renderGym(PULSE_TENANT_ID, 'Pulse Studio');
    await changeTenantStatus(PULSE_TENANT_ID, { action: 'CANCEL', reason: 'Closed' });

    await user.click(button('Change plan')!);
    const dialog = within(await screen.findByRole('dialog'));
    await user.selectOptions(dialog.getByLabelText(/^New plan/), 'PREMIUM');
    await user.type(dialog.getByLabelText(/^Reason/), 'Upgrade');
    await user.click(dialog.getByRole('button', { name: 'Change plan' }));

    expect(await screen.findByText("A cancelled gym's plan can't be changed.")).toBeInTheDocument();
    expect(await screen.findByText('Reason: Closed')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says when a gym does not exist', async () => {
    renderApp({
      route: '/platform/tenants/00000000-0000-0000-0000-0000000000ff',
      user: signInAs('SUPER_ADMIN'),
    });
    expect(await screen.findByText('Gym not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to gyms' })).toHaveAttribute(
      'href',
      '/platform/tenants',
    );
  });
});
