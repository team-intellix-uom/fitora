import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { apiClient } from '@/lib/api/client';
import type { PageResponse } from '@/lib/api/types';
import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { sessionWhen } from '../labels';
import { addDays, addMinutes, instantAt, nextDateOn, todayBusinessDate } from '../lib/time';
import { MOCK_MEMBER_PT_PACKAGES, MOCK_PT_SESSIONS, MOCK_TRAINERS } from '../mocks';
import { signInAs } from '../testUtils';
import type { PtSession } from '../types';

const ROUTE = '/app/trainers/sessions';

/** Piumi's sessions with Kasun: 07:00 on the first Mon/Wed/Fri ≥ today + 7. */
const nextMwf = () =>
  nextDateOn(['MONDAY', 'WEDNESDAY', 'FRIDAY'], addDays(todayBusinessDate(), 7));

type User = ReturnType<typeof renderApp>['user'];

async function renderSessions(route = ROUTE, role: Role = 'OWNER') {
  const result = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('heading', { level: 1, name: 'PT sessions' });
  return result;
}

async function getSession(id: string) {
  const { data } = await apiClient.get<PtSession>(`/pt-sessions/${id}`);
  return data;
}

const table = () => within(screen.getByRole('table', { name: 'PT sessions' }));
const rowText = (s: PtSession) => sessionWhen(s.startAt, s.endAt);

async function openRowAction(user: User, s: PtSession, action: string) {
  await user.click(
    await screen.findByRole('button', { name: `Actions for ${s.member.fullName}, ${rowText(s)}` }),
  );
  await user.click(await screen.findByRole('menuitem', { name: action }));
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('PT sessions list', () => {
  it('lists the booked sessions at the selected branch from today', async () => {
    signInAs('OWNER');
    const next = await getSession(MOCK_PT_SESSIONS.piumiNext);
    const later = await getSession(MOCK_PT_SESSIONS.piumiLater);
    await renderSessions();
    expect(await table().findByText(rowText(next))).toBeInTheDocument();
    expect(table().getByText(rowText(later))).toBeInTheDocument();
    // Nadeesha's first session is at Nugegoda.
    expect(table().queryByText('Nadeesha Jayawardena')).not.toBeInTheDocument();
    expect(table().getAllByText('Booked').length).toBeGreaterThan(0);
  });

  it('filters by trainer and status, keeping them in the URL', async () => {
    const { user, router } = await renderSessions();
    await table().findAllByText('Piumi Herath');
    await user.selectOptions(screen.getByLabelText('Trainer'), MOCK_TRAINERS.ruwan);
    expect(await screen.findByText('No sessions match')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Status'), 'all');
    expect(router.state.location.search).toBe(`?trainerId=${MOCK_TRAINERS.ruwan}&status=all`);
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(await table().findAllByText('Piumi Herath')).not.toHaveLength(0);
  });

  it('shows an error with a retry', async () => {
    server.use(
      http.get(apiUrl('/pt-sessions'), () =>
        HttpResponse.json({ status: 500, detail: 'Sessions are unavailable' }, { status: 500 }),
      ),
    );
    await renderSessions();
    expect(await screen.findByText('Sessions are unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('is open to reception', async () => {
    await renderSessions(ROUTE, 'RECEPTIONIST');
    expect(screen.getByRole('button', { name: 'Book PT session' })).toBeInTheDocument();
  });

  it.each<Role>(['TRAINER', 'FINANCE'])('turns %s away', async (role) => {
    renderApp({ route: ROUTE, user: signInAs(role) });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});

describe('Booking a PT session', () => {
  const modal = () => within(screen.getByRole('dialog', { name: 'Book PT session' }));

  async function start(user: User, memberName: string) {
    await user.click(screen.getByRole('button', { name: 'Book PT session' }));
    await user.type(modal().getByRole('combobox', { name: /Member/ }), memberName);
    await user.click(await screen.findByRole('option', { name: new RegExp(memberName) }));
  }

  async function chooseTrainerAndDay(user: User, trainer: string, date: string) {
    const select = modal().getByRole('combobox', { name: /Trainer/ });
    await waitFor(() => expect(select).toBeEnabled());
    await user.selectOptions(select, trainer);
    fireEvent.change(modal().getByLabelText(/^Date/), { target: { value: date } });
  }

  it('books a free slot: member, package with balance, trainer, day, time', async () => {
    const { user } = await renderSessions();
    await start(user, 'Piumi Herath');
    const pkg = await modal().findByRole('radio', { name: /PT Standard 10/ });
    expect(modal().getByText('2 of 10 sessions left')).toBeInTheDocument();
    await user.click(pkg);
    const day = nextMwf();
    await chooseTrainerAndDay(user, 'Kasun Jayasuriya', day);

    const times = within(await modal().findByRole('group', { name: 'Free times' }));
    // 07:00 is Piumi's own booking that day.
    expect(times.getByRole('button', { name: '06:00' })).toBeInTheDocument();
    expect(times.queryByRole('button', { name: '07:00' })).not.toBeInTheDocument();
    await user.click(times.getByRole('button', { name: '08:00' }));
    expect(times.getByRole('button', { name: '08:00' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(modal().getByRole('button', { name: 'Book session' }));

    expect(await screen.findByText('Session booked')).toBeInTheDocument();
    const booked = sessionWhen(instantAt(day, 8 * 60), instantAt(day, 9 * 60));
    expect(await table().findByText(booked)).toBeInTheDocument();
  });

  it('shows a double booking from the server and offers fresh times', async () => {
    let slotRequests = 0;
    server.use(
      http.get(apiUrl('/trainers/:id/free-slots'), () => {
        slotRequests += 1;
        return undefined;
      }),
      http.post(
        apiUrl('/pt-sessions'),
        () =>
          HttpResponse.json(
            {
              status: 409,
              code: 'TRAINER_SLOT_TAKEN',
              detail: 'The trainer already has a session then',
            },
            { status: 409 },
          ),
        { once: true },
      ),
    );
    const { user } = await renderSessions();
    await start(user, 'Piumi Herath');
    await user.click(await modal().findByRole('radio', { name: /PT Standard 10/ }));
    await chooseTrainerAndDay(user, 'Kasun Jayasuriya', nextMwf());
    const times = within(await modal().findByRole('group', { name: 'Free times' }));
    await user.click(times.getByRole('button', { name: '08:00' }));
    const before = slotRequests;
    await user.click(modal().getByRole('button', { name: 'Book session' }));

    expect(
      await modal().findByText('That time was just taken. Choose another.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(slotRequests).toBeGreaterThan(before));
    expect(
      within(modal().getByRole('group', { name: 'Free times' })).queryByRole('button', {
        pressed: true,
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Session booked')).not.toBeInTheDocument();
  });

  it('disables a package whose sessions are all booked', async () => {
    signInAs('OWNER');
    await apiClient.post('/pt-sessions', {
      memberPtPackageId: MOCK_MEMBER_PT_PACKAGES.lahiru,
      trainerId: MOCK_TRAINERS.kasun,
      branchId: ATLAS_COLOMBO_BRANCH_ID,
      startAt: instantAt(nextMwf(), 9 * 60),
    });
    const { user } = await renderSessions();
    await start(user, 'Lahiru Wijesinghe');
    expect(await modal().findByRole('radio', { name: /PT Starter 5/ })).toBeDisabled();
    expect(modal().getByText('No sessions left (1 booked)')).toBeInTheDocument();
  });

  it('points to selling a package when the member has none', async () => {
    const { user } = await renderSessions();
    await start(user, 'Nuwan Senanayake');
    expect(await modal().findByText('No active PT package')).toBeInTheDocument();
    expect(modal().getByRole('link', { name: 'Sell PT package' })).toHaveAttribute(
      'href',
      expect.stringContaining('/app/trainers/packages/sell?memberId='),
    );
  });

  it('explains a day the trainer is on leave', async () => {
    const { user } = await renderSessions();
    await start(user, 'Piumi Herath');
    await user.click(await modal().findByRole('radio', { name: /PT Standard 10/ }));
    await chooseTrainerAndDay(user, 'Ruwan Fernando', addDays(todayBusinessDate(), 2));
    expect(await modal().findByText('Ruwan Fernando is on leave that day.')).toBeInTheDocument();
  });

  it('asks for the missing choices', async () => {
    const { user } = await renderSessions();
    await user.click(screen.getByRole('button', { name: 'Book PT session' }));
    await user.click(modal().getByRole('button', { name: 'Book session' }));
    expect(await modal().findByText('Choose a member')).toBeInTheDocument();
    expect(modal().getByText('Choose a trainer')).toBeInTheDocument();
    expect(modal().getByText('Choose a time')).toBeInTheDocument();
  });
});

/** A booked session of Piumi with Kasun starting in about 2 hours: inside the 12-hour window. */
async function serveSoonSession(): Promise<PtSession> {
  signInAs('OWNER');
  const base = await getSession(MOCK_PT_SESSIONS.piumiNext);
  const quarter = 15 * 60_000;
  const startAt = new Date(
    Math.ceil((Date.now() + 2 * 3_600_000) / quarter) * quarter,
  ).toISOString();
  const soon: PtSession = {
    ...base,
    startAt,
    endAt: addMinutes(startAt, 60),
    lateCancelAt: addMinutes(startAt, -12 * 60),
  };
  const page: PageResponse<PtSession> = {
    content: [soon],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
  };
  server.use(http.get(apiUrl('/pt-sessions'), () => HttpResponse.json(page)));
  return soon;
}

describe('Rescheduling a PT session', () => {
  const dialog = () => within(screen.getByRole('dialog', { name: 'Reschedule session' }));

  it('moves a session 15 minutes later, overlapping its old time', async () => {
    signInAs('OWNER');
    const next = await getSession(MOCK_PT_SESSIONS.piumiNext);
    const { user } = await renderSessions();
    await openRowAction(user, next, 'Reschedule');

    expect(dialog().queryByText('Inside the late-cancel window')).not.toBeInTheDocument();
    const times = within(await dialog().findByRole('group', { name: 'Free times' }));
    expect(times.getByRole('button', { name: '07:00, current time' })).toBeInTheDocument();
    await user.click(times.getByRole('button', { name: '07:15' }));
    await user.click(dialog().getByRole('button', { name: 'Move session' }));

    expect(await screen.findByText('Session moved')).toBeInTheDocument();
    const moved = sessionWhen(addMinutes(next.startAt, 15), addMinutes(next.endAt, 15));
    expect(await table().findByText(moved)).toBeInTheDocument();
  });

  it('warns inside the late-cancel window', async () => {
    const soon = await serveSoonSession();
    const { user } = await renderSessions();
    await openRowAction(user, soon, 'Reschedule');
    expect(await dialog().findByText('Inside the late-cancel window')).toBeInTheDocument();
    expect(
      dialog().getByText(
        /starts in less than 12 hours\. Rescheduling is allowed and nothing is charged/,
      ),
    ).toBeInTheDocument();
  });
});

describe('Cancelling a PT session', () => {
  const dialog = () => within(screen.getByRole('dialog', { name: 'Cancel session' }));

  it('cancels in time after a reason and a confirmation; the session goes back', async () => {
    signInAs('OWNER');
    const next = await getSession(MOCK_PT_SESSIONS.piumiNext);
    const { user } = await renderSessions();
    await openRowAction(user, next, 'Cancel session');

    expect(await dialog().findByText('Cancelled in time')).toBeInTheDocument();
    await user.click(dialog().getByRole('button', { name: 'Cancel session' }));
    expect(await dialog().findByText('Enter a reason')).toBeInTheDocument();

    await user.type(dialog().getByLabelText(/^Reason/), 'Feeling unwell');
    await user.click(dialog().getByRole('button', { name: 'Cancel session' }));
    const confirm = within(
      await screen.findByRole('alertdialog', { name: "Cancel Piumi Herath's session?" }),
    );
    expect(confirm.getByText(/Cancelled in time: The session goes back/)).toBeInTheDocument();
    await user.click(confirm.getByRole('button', { name: 'Yes, cancel it' }));

    expect(await screen.findByText('Session cancelled')).toBeInTheDocument();
    await waitFor(() => expect(table().queryByText(rowText(next))).not.toBeInTheDocument());
    expect((await getSession(next.id)).status).toBe('CANCELLED');
  });

  it('warns that a cancel inside the window uses the session up', async () => {
    const soon = await serveSoonSession();
    server.use(
      http.post(apiUrl(`/pt-sessions/${soon.id}/cancel`), () =>
        HttpResponse.json({ ...soon, status: 'LATE_CANCELLED', cancelReason: 'Stuck at work' }),
      ),
    );
    const { user } = await renderSessions();
    await openRowAction(user, soon, 'Cancel session');

    expect(await dialog().findByText('Late cancel')).toBeInTheDocument();
    expect(dialog().getByText(/less than 12 hours before the start/)).toBeInTheDocument();
    await user.type(dialog().getByLabelText(/^Reason/), 'Stuck at work');
    await user.click(dialog().getByRole('button', { name: 'Cancel session' }));
    await user.click(await screen.findByRole('button', { name: 'Yes, cancel it' }));
    expect(await screen.findByText('Late cancel recorded')).toBeInTheDocument();
  });
});

describe('Booking from a trainer profile', () => {
  it('preselects the trainer for the front desk', async () => {
    const { user } = renderApp({
      route: `/app/trainers/${MOCK_TRAINERS.kasun}`,
      user: signInAs('RECEPTIONIST'),
    });
    await user.click(await screen.findByRole('button', { name: 'Book PT session' }));
    const modal = within(await screen.findByRole('dialog', { name: 'Book PT session' }));
    await waitFor(() =>
      expect(modal.getByRole('combobox', { name: /Trainer/ })).toHaveValue(MOCK_TRAINERS.kasun),
    );
  });

  it('is not offered to the trainer', async () => {
    renderApp({ route: '/app/trainers/me', user: signInAs('TRAINER') });
    await screen.findByRole('heading', { level: 1, name: 'Kasun Jayasuriya' });
    expect(screen.queryByRole('button', { name: 'Book PT session' })).not.toBeInTheDocument();
  });
});
