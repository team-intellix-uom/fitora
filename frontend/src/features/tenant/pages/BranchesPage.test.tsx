import { screen, waitFor, within } from '@testing-library/react';

import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

beforeAll(async () => {
  await import('./BranchesPage');
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderBranches() {
  const ui = renderApp({ route: '/app/settings/branches', user: signInAs('OWNER') });
  await screen.findByRole('table', { name: 'Branches' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

const bodyRows = () =>
  within(screen.getByRole('table', { name: 'Branches' }))
    .getAllByRole('row')
    .slice(1);

async function fillBranch(
  user: ReturnType<typeof renderApp>['user'],
  dialog: HTMLElement,
  code: string,
) {
  const form = within(dialog);
  await user.type(form.getByLabelText(/Branch name/), 'Dehiwala');
  await user.type(form.getByLabelText(/^Code/), code);
  await user.type(form.getByLabelText(/^Address/), '5 Station Road, Dehiwala');
  await user.type(form.getByLabelText(/^Phone/), '+94112345678');
  await user.click(form.getByRole('button', { name: 'Add branch' }));
}

describe('BranchesPage', () => {
  it("lists the owner's branches", async () => {
    await renderBranches();

    expect(bodyRows()).toHaveLength(2);
    expect(bodyRows()[0]).toHaveTextContent('Colombo');
    expect(bodyRows()[0]).toHaveTextContent('CMB');
    expect(within(bodyRows()[0]!).getByText('Active')).toBeInTheDocument();
  });

  it('adds a branch', async () => {
    const { user } = await renderBranches();

    await user.click(screen.getByRole('button', { name: 'Add branch' }));
    await fillBranch(user, await screen.findByRole('dialog', { name: 'Add branch' }), 'dhw');

    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(screen.getByRole('table', { name: 'Branches' })).toHaveTextContent('DHW');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a duplicate code next to the code field', async () => {
    const { user } = await renderBranches();

    await user.click(screen.getByRole('button', { name: 'Add branch' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add branch' });
    await fillBranch(user, dialog, 'CMB');

    expect(
      await within(dialog).findByText('Another branch already uses this code'),
    ).toBeInTheDocument();
  });

  it('edits branch settings and deactivates after confirmation', async () => {
    const { user } = await renderBranches();

    await user.click(screen.getByRole('button', { name: 'Edit Nugegoda' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nugegoda settings' });
    const name = within(dialog).getByLabelText(/Branch name/);
    await user.clear(name);
    await user.type(name, 'Nugegoda Central');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Nugegoda Central')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Deactivate Nugegoda Central' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Deactivate Nugegoda Central?',
    });
    await user.click(within(confirm).getByRole('button', { name: 'Deactivate' }));

    expect(
      await screen.findByRole('button', { name: 'Activate Nugegoda Central' }),
    ).toBeInTheDocument();
  });

  it('is for the owner only', async () => {
    renderApp({ route: '/app/settings/branches', user: signInAs('RECEPTIONIST') });
    expect(
      await screen.findByRole('heading', { name: /access/i }, { timeout: PAGE_READY_TIMEOUT_MS }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Branches' })).not.toBeInTheDocument();
  });
});
