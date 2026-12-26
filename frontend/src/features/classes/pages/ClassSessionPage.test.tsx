import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { apiUrl, ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { ELIGIBILITY_MESSAGE } from '../labels';
import { addDays, formatDay, startOfWeek, todayBusinessDate } from '../lib/dates';
import { MOCK_SESSIONS } from '../mocks';
import { sessionPath, timetablePath } from '../paths';
import { allowSlowRenders, signInAs } from '../testUtils';
import { ELIGIBILITY_CODES } from '../types';

allowSlowRenders();

async function renderSession(id: string = MOCK_SESSIONS.full, role: Role = 'OWNER') {
  const result = renderApp({ route: sessionPath(id), user: signInAs(role) });
  // The waitlist renders once the bookings are in.
  await screen.findByText('Waitlist', { selector: 'p' });
  return result;
}

type User = Awaited<ReturnType<typeof renderSession>>['user'];

const table = (name: string) => within(screen.getByRole('table', { name }));
const memberRows = (name: string) =>
  table(name)
    .getAllByRole('row')
    .slice(1)
    .map((r) => r.textContent);

const bookingDialog = () => within(screen.getByRole('dialog', { name: 'Book member' }));

async function openBooking(user: User) {
  await user.click(screen.getByRole('button', { name: 'Book member' }));
  return bookingDialog();
}

async function pick(
  user: User,
  dialog: ReturnType<typeof bookingDialog>,
  search: string,
  name: RegExp,
) {
  await user.type(dialog.getByRole('combobox', { name: /Member/ }), search);
  await user.click(await dialog.findByRole('option', { name }));
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('ClassSessionPage: detail', () => {
  it('shows capacity, participants and the waitlist in order', async () => {
    await renderSession();
    expect(screen.getByRole('heading', { level: 1, name: 'Spin' })).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Capacity' })).toHaveAttribute(
      'aria-valuetext',
      '4 of 4 booked',
    );
    expect(memberRows('Participants')).toHaveLength(4);
    const waitlist = memberRows('Waitlist');
    expect(waitlist[0]).toMatch(/#1.*Kavindi Herath/);
    expect(waitlist[1]).toMatch(/#2.*Malsha Ekanayake/);
    // Attendance opens on the day of the class.
    expect(screen.queryByRole('button', { name: /^Mark/ })).not.toBeInTheDocument();
  });

  it('shows why a class was cancelled and offers no actions', async () => {
    await renderSession(MOCK_SESSIONS.cancelled);
    expect(screen.getByText('Instructor on leave')).toBeInTheDocument();
    expect(memberRows('Cancelled bookings')[0]).toMatch(/Ruwan Perera/);
    expect(screen.queryByRole('button', { name: 'Book member' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel class' })).not.toBeInTheDocument();
  });

  it("shows another tenant's class as not found", async () => {
    renderApp({ route: sessionPath(MOCK_SESSIONS.pulse), user: signInAs('OWNER') });
    expect(await screen.findByText('Class not found')).toBeInTheDocument();
  });
});

describe('ClassSessionPage: booking', () => {
  it('books a member found by search', async () => {
    const { user } = await renderSession(MOCK_SESSIONS.open, 'RECEPTIONIST');
    const dialog = await openBooking(user);
    await user.click(dialog.getByRole('button', { name: 'Book' }));
    expect(await dialog.findByText('Choose a member')).toBeInTheDocument();

    await pick(user, dialog, 'Dinesh Perera', /Dinesh Perera/);
    await user.click(dialog.getByRole('button', { name: 'Book' }));
    expect(await screen.findByText('Dinesh Perera booked')).toBeInTheDocument();
    expect(await table('Participants').findByText('Dinesh Perera')).toBeInTheDocument();
    expect(screen.getByText('2 of 20 booked')).toBeInTheDocument();
  });

  it('says beforehand that a full class means the waitlist', async () => {
    const { user } = await renderSession();
    const dialog = await openBooking(user);
    expect(dialog.getByText(/joins the waitlist as number 3/)).toBeInTheDocument();
    server.use(
      http.get(apiUrl('/members'), () =>
        HttpResponse.json({
          content: [
            {
              id: '33333333-0000-0000-0001-000000000016',
              memberNumber: 'MEM-000020',
              firstName: 'Tharindu',
              lastName: 'Gunawardena',
            },
          ],
        }),
      ),
    );
    await pick(user, dialog, 'Tharindu', /Tharindu/);
    await user.click(dialog.getByRole('button', { name: 'Add to waitlist' }));
    expect(
      await screen.findByText('Tharindu Gunawardena is number 3 on the waitlist'),
    ).toBeInTheDocument();
    await waitFor(() => expect(memberRows('Waitlist')).toHaveLength(3));
  });

  it('says so when the member is already booked', async () => {
    const { user } = await renderSession();
    const dialog = await openBooking(user);
    await pick(user, dialog, 'Dinesh Perera', /Dinesh Perera/);
    await user.click(dialog.getByRole('button', { name: 'Add to waitlist' }));
    expect(
      await dialog.findByText('Dinesh Perera is already booked for this class'),
    ).toBeInTheDocument();
  });

  it.each(ELIGIBILITY_CODES)('explains %s in the dialog', async (code) => {
    server.use(
      http.post(apiUrl('/classes/sessions/:id/bookings'), () =>
        HttpResponse.json({ status: 422, code, title: 'Not eligible' }, { status: 422 }),
      ),
    );
    const { user } = await renderSession(MOCK_SESSIONS.open);
    const dialog = await openBooking(user);
    await pick(user, dialog, 'Dinesh Perera', /Dinesh Perera/);
    await user.click(dialog.getByRole('button', { name: 'Book' }));
    expect(await dialog.findByText(ELIGIBILITY_MESSAGE[code])).toBeInTheDocument();

    // Choosing someone else drops the message about the previous member.
    await user.click(dialog.getByRole('button', { name: 'Clear member Dinesh Perera' }));
    expect(dialog.queryByText(ELIGIBILITY_MESSAGE[code])).not.toBeInTheDocument();
  });

  it('closes the results, not the dialog, on Escape', async () => {
    const { user } = await renderSession(MOCK_SESSIONS.open);
    const dialog = await openBooking(user);
    await user.type(dialog.getByRole('combobox', { name: /Member/ }), 'Dinesh');
    await dialog.findAllByRole('option');
    await user.keyboard('{Escape}');
    expect(dialog.queryByRole('option')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Book member' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Book member' })).not.toBeInTheDocument();
  });

  it('cancelling a booking promotes the first on the waitlist', async () => {
    const { user } = await renderSession(MOCK_SESSIONS.full, 'RECEPTIONIST');
    await user.click(screen.getByRole('button', { name: 'Cancel booking of Dinesh Perera' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Cancel Dinesh Perera’s booking?' });
    expect(within(confirm).getByText(/Kavindi Herath is first on the waitlist/)).toBeVisible();
    await user.click(within(confirm).getByRole('button', { name: 'Cancel booking' }));

    expect(
      await screen.findByText(/Kavindi Herath moved up from the waitlist/),
    ).toBeInTheDocument();
    await waitFor(() => expect(memberRows('Waitlist')).toHaveLength(1));
    expect(memberRows('Waitlist')[0]).toMatch(/#1.*Malsha/);
    expect(table('Participants').getByText('Kavindi Herath')).toBeInTheDocument();
    expect(memberRows('Cancelled bookings')[0]).toMatch(/Dinesh Perera/);
  });
});

describe('ClassSessionPage: attendance', () => {
  it('lets a trainer open a past class and correct a mark', async () => {
    const lastMonday = addDays(startOfWeek(todayBusinessDate()), -7);
    const { user } = renderApp({ route: timetablePath(lastMonday), user: signInAs('TRAINER') });
    const monday = await screen.findByRole('region', { name: formatDay(lastMonday) });
    await user.click(within(monday).getByRole('link', { name: 'Yoga' }));

    const attended = await screen.findByRole('button', { name: 'Mark Piumi Herath attended' });
    expect(attended).toHaveAttribute('aria-pressed', 'false');
    await user.click(attended);
    expect(await screen.findByText('Piumi Herath marked attended')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Mark Piumi Herath attended' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    // Trainers mark attendance, nothing else.
    expect(screen.queryByRole('button', { name: /Cancel booking/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Book member' })).not.toBeInTheDocument();
  });
});

describe('ClassSessionPage: cancel class', () => {
  it('asks for a reason, then confirms, then cancels every booking', async () => {
    const { user } = await renderSession();
    await user.click(screen.getByRole('button', { name: 'Cancel class' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Cancel class' }));
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    expect(await dialog.findByText('Give a reason')).toBeInTheDocument();
    await user.type(dialog.getByLabelText(/Reason/), 'Instructor unwell');
    await user.click(dialog.getByRole('button', { name: 'Continue' }));

    const confirm = await screen.findByRole('alertdialog', { name: 'Cancel Spin?' });
    expect(
      within(confirm).getByText(/6 bookings and waitlist places will be cancelled/),
    ).toBeInTheDocument();
    // Going back keeps the reason.
    await user.click(within(confirm).getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText(/Reason/)).toHaveValue('Instructor unwell');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel class' }),
    );

    expect(await screen.findByText('Spin cancelled')).toBeInTheDocument();
    expect(await screen.findByText('This class was cancelled')).toBeInTheDocument();
    expect(screen.getByText('Instructor unwell')).toBeInTheDocument();
    await waitFor(() => expect(memberRows('Cancelled bookings')).toHaveLength(6));
  });

  it('is not offered to a receptionist', async () => {
    await renderSession(MOCK_SESSIONS.full, 'RECEPTIONIST');
    expect(screen.queryByRole('button', { name: 'Cancel class' })).not.toBeInTheDocument();
  });
});
