import { screen, waitFor, within } from '@testing-library/react';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { renderApp } from '@/test/render';

import { allowSlowRenders, signInAs } from '../testUtils';

allowSlowRenders();

const ROUTE = '/app/classes/settings';

async function renderSettings(route = ROUTE, role: Role = 'OWNER') {
  const result = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('heading', { level: 1, name: 'Class settings' });
  return result;
}

const row = (name: RegExp) => screen.getByRole('row', { name });

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('ClassSettingsPage: class types', () => {
  it('lists the tenant’s class types with colour and status', async () => {
    await renderSettings();
    const yoga = await screen.findByRole('row', { name: /Yoga/ });
    expect(within(yoga).getByRole('img', { name: 'Green colour' })).toBeInTheDocument();
    expect(within(yoga).getByText('60 min')).toBeInTheDocument();
    expect(within(row(/Boxercise/)).getByText('Inactive')).toBeInTheDocument();
    expect(within(row(/Spin/)).getByText('Active')).toBeInTheDocument();
  });

  it('searches and filters by status', async () => {
    const { user } = await renderSettings();
    await screen.findByRole('row', { name: /Yoga/ });
    await user.type(screen.getByRole('searchbox', { name: 'Search class types' }), 'pil');
    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /Yoga/ })).not.toBeInTheDocument(),
    );
    expect(row(/Pilates/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    const drawer = screen.getByRole('dialog', { name: 'Filter class types' });
    await user.selectOptions(within(drawer).getByLabelText('Status'), 'INACTIVE');
    await user.click(within(drawer).getByRole('button', { name: 'Apply filters' }));
    expect(await screen.findByRole('row', { name: /Boxercise/ })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Yoga/ })).not.toBeInTheDocument();
  });

  it('creates a class type', async () => {
    const { user } = await renderSettings();
    await screen.findByRole('row', { name: /Yoga/ });
    await user.click(screen.getByRole('button', { name: 'New class type' }));
    const dialog = screen.getByRole('dialog', { name: 'New class type' });
    await user.type(within(dialog).getByLabelText(/Name/), 'Kickboxing');
    await user.click(within(dialog).getByLabelText('Red'));
    await user.clear(within(dialog).getByLabelText(/Default duration/));
    await user.type(within(dialog).getByLabelText(/Default duration/), '50');
    await user.click(within(dialog).getByRole('button', { name: 'Create class type' }));

    expect(await screen.findByText('Kickboxing created')).toBeInTheDocument();
    const created = await screen.findByRole('row', { name: /Kickboxing/ });
    expect(within(created).getByRole('img', { name: 'Red colour' })).toBeInTheDocument();
    expect(within(created).getByText('50 min')).toBeInTheDocument();
  });

  it('validates the form and shows a duplicate name on the name field', async () => {
    const { user } = await renderSettings();
    await screen.findByRole('row', { name: /Yoga/ });
    await user.click(screen.getByRole('button', { name: 'New class type' }));
    const dialog = screen.getByRole('dialog', { name: 'New class type' });
    await user.click(within(dialog).getByRole('button', { name: 'Create class type' }));
    expect(await within(dialog).findByText('Name is required')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/Name/), 'yoga');
    await user.click(within(dialog).getByRole('button', { name: 'Create class type' }));
    expect(
      await within(dialog).findByText('A class type with this name already exists'),
    ).toBeInTheDocument();
  });

  it('deactivates a type only after confirmation', async () => {
    const { user } = await renderSettings();
    await screen.findByRole('row', { name: /Zumba/ });
    await user.click(screen.getByRole('button', { name: 'Actions for Zumba' }));
    await user.click(screen.getByRole('menuitem', { name: 'Deactivate' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Deactivate Zumba?' });
    await user.click(within(confirm).getByRole('button', { name: 'Deactivate' }));

    expect(await screen.findByText('Zumba deactivated')).toBeInTheDocument();
    await waitFor(() => expect(within(row(/Zumba/)).getByText('Inactive')).toBeInTheDocument());
  });
});

describe('ClassSettingsPage: rooms', () => {
  it('lists the rooms of the current branch only', async () => {
    await renderSettings(`${ROUTE}?tab=rooms`);
    expect(await screen.findByRole('row', { name: /Studio A/ })).toBeInTheDocument();
    expect(row(/Spin Room/)).toBeInTheDocument();
    expect(within(row(/Old Studio/)).getByText('Inactive')).toBeInTheDocument();
    // Studio B belongs to the Nugegoda branch.
    expect(screen.queryByRole('row', { name: /Studio B/ })).not.toBeInTheDocument();
  });

  it('edits a room and rejects a name already used in the branch', async () => {
    const { user } = await renderSettings(`${ROUTE}?tab=rooms`);
    await screen.findByRole('row', { name: /Spin Room/ });
    await user.click(screen.getByRole('button', { name: 'Actions for Spin Room' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Spin Room' });

    const name = within(dialog).getByLabelText(/Name/);
    await user.clear(name);
    await user.type(name, 'Studio A');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(
      await within(dialog).findByText('This branch already has a room with this name'),
    ).toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'Cycle Studio');
    const capacity = within(dialog).getByLabelText(/Capacity/);
    await user.clear(capacity);
    await user.type(capacity, '14');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Cycle Studio saved')).toBeInTheDocument();
    expect(
      within(await screen.findByRole('row', { name: /Cycle Studio/ })).getByText('14'),
    ).toBeInTheDocument();
  });

  it('switches tabs through the tab list', async () => {
    const { user } = await renderSettings();
    await user.click(screen.getByRole('tab', { name: 'Rooms' }));
    expect(await screen.findByRole('row', { name: /Studio A/ })).toBeInTheDocument();
  });
});

describe('ClassSettingsPage: access', () => {
  it.each<Role>(['RECEPTIONIST', 'TRAINER'])('is denied to %s', async (role) => {
    renderApp({ route: ROUTE, user: signInAs(role) });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });

  it('shows the Settings tab to OWNER only', async () => {
    renderApp({ route: '/app/classes', user: signInAs('RECEPTIONIST') });
    await screen.findByRole('heading', { level: 1, name: 'Classes' });
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });
});
