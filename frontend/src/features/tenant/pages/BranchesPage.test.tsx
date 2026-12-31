import { screen, waitFor, within } from '@testing-library/react';

import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

beforeAll(async () => {
  await Promise.all([import('./BranchesPage'), import('./SettingsPage')]);
}, 30_000);

const table = () => screen.getByRole('table', { name: 'Branches' });
const bodyRows = () => within(table()).getAllByRole('row').slice(1);

async function renderBranches() {
  const ui = renderApp({ route: '/app/settings/branches', user: signInAs('OWNER') });
  await within(await screen.findByRole('table', { name: 'Branches' })).findByText('Nugegoda');
  return ui;
}

type User = Awaited<ReturnType<typeof renderBranches>>['user'];
async function rowAction(user: User, branch: string, action: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${branch}` }));
  await user.click(await screen.findByRole('menuitem', { name: action }));
}

describe('BranchesPage', () => {
  it('opens from Settings', async () => {
    const { user } = renderApp({ route: '/app/settings', user: signInAs('OWNER') });
    await screen.findByRole('heading', { level: 1, name: 'Settings' });
    await user.click(screen.getByRole('link', { name: 'Branches' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Branches' })).toBeInTheDocument();
  });

  it('is for the owner only', async () => {
    renderApp({ route: '/app/settings/branches', user: signInAs('RECEPTIONIST') });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });

  it('lists and searches the branches', async () => {
    const { user } = await renderBranches();
    expect(bodyRows()).toHaveLength(2);
    expect(bodyRows()[0]).toHaveTextContent('CMB');

    await user.type(screen.getByRole('searchbox'), 'nug');
    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    await user.type(screen.getByRole('searchbox'), 'xx');
    expect(await screen.findByText('No branches match these filters')).toBeInTheDocument();
  });

  it('adds a branch, after showing a taken code', async () => {
    const { user } = await renderBranches();
    await user.click(screen.getByRole('button', { name: 'New branch' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'New branch' }));

    await user.type(dialog.getByLabelText(/^Branch name/), 'Galle');
    await user.type(dialog.getByLabelText(/^Code/), 'cmb');
    await user.type(dialog.getByLabelText(/^Phone/), '091 222 3344');
    await user.type(dialog.getByLabelText(/^Address/), '5 Lighthouse Street, Galle');
    await user.click(dialog.getByRole('button', { name: 'Add branch' }));
    expect(await dialog.findByText('Another branch already uses this code.')).toBeInTheDocument();

    await user.clear(dialog.getByLabelText(/^Code/));
    await user.type(dialog.getByLabelText(/^Code/), 'gal');
    await user.click(dialog.getByRole('button', { name: 'Add branch' }));

    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(table()).toHaveTextContent('GAL');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('edits a branch', async () => {
    const { user } = await renderBranches();
    await rowAction(user, 'Colombo', 'Edit');
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit Colombo' }));
    expect(dialog.getByLabelText(/^Time zone/)).toHaveValue('Asia/Colombo');

    await user.clear(dialog.getByLabelText(/^Branch name/));
    await user.type(dialog.getByLabelText(/^Branch name/), 'Colombo 03');
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    expect(await within(table()).findByText('Colombo 03')).toBeInTheDocument();
    expect(table()).toHaveTextContent('CMB');
  });

  it('deactivates after confirming, keeps the last branch, and activates again', async () => {
    const { user } = await renderBranches();
    const confirm = async (branch: string) => {
      const dialog = await screen.findByRole('alertdialog', { name: `Deactivate ${branch}?` });
      await user.click(within(dialog).getByRole('button', { name: 'Deactivate branch' }));
    };

    await rowAction(user, 'Nugegoda', 'Deactivate');
    await confirm('Nugegoda');
    await waitFor(() => expect(bodyRows()[1]).toHaveTextContent('Inactive'));

    await rowAction(user, 'Colombo', 'Deactivate');
    await confirm('Colombo');
    expect(await screen.findByText('A gym needs at least one active branch.')).toBeInTheDocument();
    expect(bodyRows()[0]).not.toHaveTextContent('Inactive');

    await rowAction(user, 'Nugegoda', 'Activate');
    await waitFor(() => expect(bodyRows()[1]).not.toHaveTextContent('Inactive'));
  });
});
