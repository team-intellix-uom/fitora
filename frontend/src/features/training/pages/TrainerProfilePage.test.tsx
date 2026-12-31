import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID, problem } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { addDays, todayBusinessDate } from '../lib/time';
import { MOCK_TRAINERS } from '../mocks';
import { signInAs } from '../testUtils';

const T = MOCK_TRAINERS;

async function renderProfile(trainerId: string, role: Role = 'OWNER', name?: string) {
  const result = renderApp({ route: `/app/trainers/${trainerId}`, user: signInAs(role) });
  if (name) await screen.findByRole('heading', { level: 1, name });
  return result;
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('Trainer profile', () => {
  it('shows contact, specialisations, branches and qualifications', async () => {
    await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    expect(screen.getByText('trainer@atlasfitness.lk')).toBeInTheDocument();
    expect(screen.getByText('+94771500100')).toBeInTheDocument();
    const specialisations = within(screen.getByRole('list', { name: 'Specialisations' }));
    expect(specialisations.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Strength',
      'Weight loss',
      'Powerlifting',
    ]);
    expect(screen.getByText('Colombo, Nugegoda')).toBeInTheDocument();
    expect(screen.getByText('Certified Personal Trainer')).toBeInTheDocument();
    expect(screen.getByText('NASM · 2018')).toBeInTheDocument();
    expect(screen.getByText('Valid until 30 Jun 2027')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All trainers/ })).toHaveAttribute(
      'href',
      '/app/trainers',
    );
  });

  it('shows the weekly availability and upcoming leave', async () => {
    await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    const monday = (await screen.findByText('Monday')).closest('div');
    expect(monday).toHaveTextContent('06:00–12:00 · Colombo');
    expect(monday).toHaveTextContent('16:00–20:00 · Colombo');
    expect(screen.getByText('Tuesday').closest('div')).toHaveTextContent('07:00–13:00 · Nugegoda');
    expect(screen.getByText('Sunday').closest('div')).toHaveTextContent('Not available');
    expect(await screen.findByText('Coaching course')).toBeInTheDocument();
  });

  it('marks a trainer who is on leave today', async () => {
    await renderProfile(T.ruwan, 'OWNER', 'Ruwan Fernando');
    expect(await screen.findByText('On leave now')).toBeInTheDocument();
    expect(screen.getByText('Annual leave')).toBeInTheDocument();
    expect(screen.getByText('On leave')).toBeInTheDocument();
  });

  it('lists the members assigned to the trainer', async () => {
    await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    const table = within(await screen.findByRole('table', { name: 'Assigned members' }));
    const links = await table.findAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute('href', expect.stringMatching(/^\/app\/members\//));
  });

  it('shows an empty state when nobody is assigned', async () => {
    await renderProfile(T.tharushi, 'OWNER', 'Tharushi Silva');
    expect(await screen.findByText('No assigned members')).toBeInTheDocument();
  });

  it('lets a trainer open their own profile from /me, without the list link', async () => {
    renderApp({ route: '/app/trainers/me', user: signInAs('TRAINER') });
    await screen.findByRole('heading', { level: 1, name: 'Kasun Jayasuriya' });
    expect(screen.queryByRole('link', { name: /All trainers/ })).not.toBeInTheDocument();
  });

  it("does not let a trainer open someone else's profile", async () => {
    await renderProfile(T.ruwan, 'TRAINER');
    expect(await screen.findByText("You can't open this profile")).toBeInTheDocument();
  });

  it('says when the trainer does not exist', async () => {
    await renderProfile(crypto.randomUUID(), 'RECEPTIONIST');
    expect(await screen.findByText('Trainer not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All trainers/ })).toBeInTheDocument();
  });
});

describe('Editing a trainer', () => {
  const dialog = (name: string) => within(screen.getByRole('dialog', { name }));

  it('lets the owner edit the bio and add a specialisation', async () => {
    const { user } = await renderProfile(T.tharushi, 'OWNER', 'Tharushi Silva');
    await user.click(screen.getByRole('button', { name: 'Edit profile' }));
    const drawer = dialog('Edit profile');
    expect(drawer.getByRole('group', { name: 'Branches' })).toBeInTheDocument();
    expect(drawer.getByRole('switch', { name: /Active/ })).toBeInTheDocument();

    await user.clear(drawer.getByLabelText('Bio'));
    await user.type(drawer.getByLabelText('Bio'), 'Beginners and mums-to-be.');
    await user.click(drawer.getByRole('button', { name: 'Add specialisation' }));
    await user.type(drawer.getByLabelText('Specialisation 3'), 'Mobility');
    await user.click(drawer.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Beginners and mums-to-be.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Edit profile' })).not.toBeInTheDocument();
    const specialisations = within(screen.getByRole('list', { name: 'Specialisations' }));
    expect(specialisations.getByText('Mobility')).toBeInTheDocument();
  });

  it('stops a specialisation listed twice before saving', async () => {
    const { user } = await renderProfile(T.tharushi, 'OWNER', 'Tharushi Silva');
    await user.click(screen.getByRole('button', { name: 'Edit profile' }));
    const drawer = dialog('Edit profile');
    await user.click(drawer.getByRole('button', { name: 'Add specialisation' }));
    await user.type(drawer.getByLabelText('Specialisation 3'), 'beginners');
    await user.click(drawer.getByRole('button', { name: 'Save changes' }));
    expect(await drawer.findByText('Listed twice')).toBeInTheDocument();
  });

  it('lets a trainer edit their own profile, but not branches or active', async () => {
    const { user } = renderApp({ route: '/app/trainers/me', user: signInAs('TRAINER') });
    await screen.findByRole('heading', { level: 1, name: 'Kasun Jayasuriya' });
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit profile' }));
    const drawer = dialog('Edit profile');
    expect(drawer.queryByRole('group', { name: 'Branches' })).not.toBeInTheDocument();
    expect(drawer.queryByRole('switch')).not.toBeInTheDocument();
    await user.clear(drawer.getByLabelText('Bio'));
    await user.type(drawer.getByLabelText('Bio'), 'Strength first.');
    await user.click(drawer.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Strength first.')).toBeInTheDocument();
    expect(await screen.findByText('Profile saved')).toBeInTheDocument();
  });

  it('keeps reception read-only', async () => {
    await renderProfile(T.kasun, 'RECEPTIONIST', 'Kasun Jayasuriya');
    await screen.findByText('Coaching course');
    for (const name of [
      'Edit profile',
      'Deactivate',
      'Change photo',
      'Edit availability',
      'Add leave',
      /^Delete leave/,
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('deactivates a trainer after confirmation, and reactivates them', async () => {
    const { user } = await renderProfile(T.ruwan, 'OWNER', 'Ruwan Fernando');
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    const confirm = within(screen.getByRole('alertdialog', { name: 'Deactivate Ruwan Fernando?' }));
    await user.click(confirm.getByRole('button', { name: 'Deactivate' }));
    expect(await screen.findByText('Inactive')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reactivate' }));
    expect(await screen.findByRole('button', { name: 'Deactivate' })).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('refuses to deactivate a trainer with booked sessions', async () => {
    const { user } = await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }),
    );
    expect(
      await screen.findByText(
        'Kasun Jayasuriya has booked sessions. Reschedule or cancel them first.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('rejects a photo that is not an image before uploading', async () => {
    await renderProfile(T.tharushi, 'OWNER', 'Tharushi Silva');
    const file = new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' });
    // fireEvent: user.upload would drop the file because of the input's accept list.
    fireEvent.change(screen.getByLabelText('Photo file'), { target: { files: [file] } });
    expect(await screen.findByText('Use a JPEG, PNG or WebP image')).toBeInTheDocument();
  });
});

describe('Weekly availability editor', () => {
  const editor = () => within(screen.getByRole('dialog', { name: 'Edit weekly availability' }));

  async function openEditor() {
    const result = await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    await result.user.click(await screen.findByRole('button', { name: 'Edit availability' }));
    return result;
  }

  it('flags an overlapping slot before saving', async () => {
    const { user } = await openEditor();
    await user.click(editor().getByRole('button', { name: 'Add Monday slot' }));
    await user.click(editor().getByRole('button', { name: 'Save availability' }));
    const added = within(editor().getByRole('group', { name: 'Monday slot 3' }));
    expect(await added.findByText('Overlaps another slot that day')).toBeInTheDocument();
  });

  it('puts the server field errors on the matching row', async () => {
    server.use(
      http.put(apiUrl('/trainers/:id/availability'), () =>
        problem({
          status: 422,
          code: 'OUTSIDE_OPENING_HOURS',
          message: 'A slot is outside the branch opening hours',
          fieldErrors: [
            { field: 'slots[0]', message: 'Outside the branch opening hours', code: 'X' },
          ],
        }),
      ),
    );
    const { user } = await openEditor();
    await user.click(editor().getByRole('button', { name: 'Remove Monday slot 2' }));
    await user.click(editor().getByRole('button', { name: 'Save availability' }));
    const first = within(editor().getByRole('group', { name: 'Monday slot 1' }));
    expect(await first.findByText('Outside the branch opening hours')).toBeInTheDocument();
  });

  it('saves the week and shows it on the profile', async () => {
    const { user } = await openEditor();
    await user.click(editor().getByRole('button', { name: 'Remove Monday slot 2' }));
    await user.click(editor().getByRole('button', { name: 'Save availability' }));
    expect(await screen.findByText('Availability saved')).toBeInTheDocument();
    const monday = screen.getByText('Monday').closest('div');
    expect(monday).toHaveTextContent('06:00–12:00 · Colombo');
    expect(monday).not.toHaveTextContent('16:00–20:00');
  });
});

describe('Leave', () => {
  const form = () => within(screen.getByRole('dialog', { name: 'Add leave' }));

  async function addLeave(fromOffset: number, toOffset: number, reason: string) {
    const result = await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    await result.user.click(await screen.findByRole('button', { name: 'Add leave' }));
    const today = todayBusinessDate();
    fireEvent.change(form().getByLabelText(/^From/), {
      target: { value: addDays(today, fromOffset) },
    });
    fireEvent.change(form().getByLabelText(/^To/), {
      target: { value: addDays(today, toOffset) },
    });
    await result.user.type(form().getByLabelText(/^Reason/), reason);
    await result.user.click(form().getByRole('button', { name: 'Add leave' }));
    return result;
  }

  it('adds leave to the list', async () => {
    await addLeave(40, 41, 'Family visit');
    expect(await screen.findByText('Family visit')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Add leave' })).not.toBeInTheDocument();
  });

  it('refuses leave over booked sessions', async () => {
    // Piumi has a session on the first Mon/Wed/Fri on or after today + 7.
    await addLeave(7, 13, 'Holiday');
    expect(await form().findByText('Sessions are booked then')).toBeInTheDocument();
  });

  it('deletes leave after confirmation', async () => {
    const { user } = await renderProfile(T.kasun, 'OWNER', 'Kasun Jayasuriya');
    const row = within((await screen.findByText('Coaching course')).closest('li') as HTMLElement);
    await user.click(row.getByRole('button', { name: /^Delete leave/ }));
    const confirm = within(screen.getByRole('alertdialog', { name: 'Delete this leave?' }));
    await user.click(confirm.getByRole('button', { name: 'Delete leave' }));
    await waitFor(() => expect(screen.queryByText('Coaching course')).not.toBeInTheDocument());
    expect(screen.getByText('No leave coming up.')).toBeInTheDocument();
  });
});
