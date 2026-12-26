import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { formatDate } from '@/lib/utils/date';
import { apiUrl, ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { addDays, formatDay, startOfWeek, todayBusinessDate } from '../lib/dates';
import { MOCK_ROOMS, MOCK_TYPES } from '../mocks';
import { allowSlowRenders, signInAs } from '../testUtils';

allowSlowRenders();

// The seed is relative to today, so tests open the week a seeded class falls in.
const TODAY = todayBusinessDate();
const THIS_MONDAY = startOfWeek(TODAY);
const NEXT_MONDAY = addDays(THIS_MONDAY, 7);
const weekUrl = (date: string, extra = '') => `/app/classes?week=${date}${extra}`;

async function renderTimetable(route = weekUrl(NEXT_MONDAY), role: Role = 'OWNER') {
  const result = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('heading', { level: 1, name: 'Classes' });
  await waitFor(() => expect(screen.queryByText('Loading timetable…')).not.toBeInTheDocument());
  return result;
}

const day = (date: string) => screen.findByRole('region', { name: formatDay(date) });

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('ClassesPage: timetable', () => {
  it('puts each class under its day with room, instructor and spots left', async () => {
    await renderTimetable();
    const wednesday = await day(addDays(NEXT_MONDAY, 2));
    const yoga = within(wednesday).getByRole('article', { name: 'Yoga, 06:30' });
    expect(within(yoga).getByText('Studio A')).toBeInTheDocument();
    expect(within(yoga).getByText('Kasun Jayasuriya')).toBeInTheDocument();
    expect(within(yoga).getByText('17 spots left')).toBeInTheDocument();
  });

  it('marks full classes with their waitlist, and cancelled ones', async () => {
    const tomorrow = addDays(TODAY, 1);
    const { unmount } = await renderTimetable(weekUrl(tomorrow));
    const full = within(await day(tomorrow)).getByRole('article', { name: 'Spin, 07:00' });
    expect(within(full).getByText('Full · 2 waiting')).toBeInTheDocument();
    unmount();

    await renderTimetable();
    const hiit = within(await day(addDays(NEXT_MONDAY, 1))).getByRole('article', { name: /HIIT/ });
    expect(within(hiit).getByText('Cancelled')).toBeInTheDocument();
  });

  it('moves between weeks and back to this week', async () => {
    const { user, router } = await renderTimetable('/app/classes');
    expect(screen.getByRole('button', { name: 'This week' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(router.state.location.search).toBe(`?week=${NEXT_MONDAY}`);
    expect(
      screen.getByText(`${formatDate(NEXT_MONDAY)} – ${formatDate(addDays(NEXT_MONDAY, 6))}`),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(router.state.location.search).toBe(`?week=${addDays(THIS_MONDAY, -7)}`);
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(router.state.location.search).toBe('');
  });

  it('filters by type, instructor and room, and clears the filters', async () => {
    const { user, router } = await renderTimetable();
    await screen.findAllByRole('article', { name: /Yoga/ });
    await screen.findByRole('option', { name: 'Yoga' });

    await user.selectOptions(screen.getByLabelText('Class type'), 'Yoga');
    await waitFor(() => expect(screen.queryByRole('article', { name: /Spin/ })).toBeNull());
    expect((await screen.findAllByRole('article', { name: /Yoga/ })).length).toBeGreaterThan(0);
    expect(router.state.location.search).toContain(`type=${MOCK_TYPES.yoga}`);

    await user.selectOptions(screen.getByLabelText('Instructor'), 'Hiruni Wickramasinghe');
    expect(await screen.findByText('No classes match')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await user.selectOptions(screen.getByLabelText('Room'), 'Spin Room');
    expect((await screen.findAllByRole('article', { name: /Spin/ })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('article', { name: /Yoga/ })).not.toBeInTheDocument();
    expect(router.state.location.search).toContain(`room=${MOCK_ROOMS.spinRoom}`);
  });

  it('drops the room filter, but keeps the others, when the branch changes', async () => {
    const { user, router } = await renderTimetable(
      weekUrl(NEXT_MONDAY, `&type=${MOCK_TYPES.pilates}&room=${MOCK_ROOMS.studioA}`),
    );
    expect(await screen.findByText('No classes match')).toBeInTheDocument();
    try {
      await user.selectOptions(screen.getByLabelText('Branch'), ATLAS_NUGEGODA_BRANCH_ID);
      expect((await screen.findAllByRole('article', { name: /Pilates/ })).length).toBe(2);
      expect(router.state.location.search).toBe(`?week=${NEXT_MONDAY}&type=${MOCK_TYPES.pilates}`);
    } finally {
      window.localStorage.clear(); // the switcher remembers the branch
    }
  });

  it('shows an empty week and a retry after an error', async () => {
    const { unmount } = await renderTimetable(weekUrl(addDays(THIS_MONDAY, 70)));
    expect(await screen.findByText('No classes this week')).toBeInTheDocument();
    unmount();

    server.use(
      http.get(apiUrl('/classes/sessions'), () => HttpResponse.json({}, { status: 500 }), {
        once: true,
      }),
    );
    const { user } = await renderTimetable();
    await screen.findByText('Could not load the timetable');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect((await screen.findAllByRole('article')).length).toBeGreaterThan(0);
  });
});

describe('ClassesPage: new class', () => {
  async function openForm() {
    const result = await renderTimetable();
    await result.user.click(screen.getByRole('button', { name: 'New class' }));
    const dialog = screen.getByRole('dialog', { name: 'New class' });
    await within(dialog).findByRole('option', { name: 'Zumba' });
    await within(dialog).findByRole('option', { name: 'Studio A' });
    await within(dialog).findByRole('option', { name: 'Ravindu Peiris' });
    return { ...result, dialog, form: within(dialog) };
  }

  it('schedules a weekly class and opens its first week', async () => {
    const { user, router, form } = await openForm();
    // Inactive types cannot be scheduled.
    expect(form.queryByRole('option', { name: 'Boxercise' })).not.toBeInTheDocument();
    await user.selectOptions(form.getByLabelText(/Class type/), 'HIIT');
    expect(form.getByLabelText(/Duration/)).toHaveValue(45);
    expect(form.getByLabelText(/Capacity/)).toHaveValue(16);
    await user.selectOptions(form.getByLabelText(/Instructor/), 'Ravindu Peiris');
    await user.selectOptions(form.getByLabelText(/Room/), 'Studio A');
    await user.click(form.getByLabelText('Sat'));
    const start = addDays(THIS_MONDAY, 14);
    await user.clear(form.getByLabelText(/Start date/));
    await user.type(form.getByLabelText(/Start date/), start);
    await user.type(form.getByLabelText(/End date/), addDays(start, 13));
    await user.type(form.getByLabelText(/Start time/), '10:00');
    expect(form.getByText('Creates 2 classes.')).toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Schedule class' }));

    expect(await screen.findByText('HIIT scheduled: 2 classes created')).toBeInTheDocument();
    expect(router.state.location.search).toBe(`?week=${start}`);
    expect(
      within(await day(addDays(start, 5))).getByRole('article', { name: 'HIIT, 10:00' }),
    ).toBeInTheDocument();
  });

  it('schedules a one-time class without days or an end date', async () => {
    const { user, form } = await openForm();
    await user.click(form.getByLabelText('One-time'));
    expect(form.queryByLabelText('Sat')).not.toBeInTheDocument();
    expect(form.queryByLabelText(/End date/)).not.toBeInTheDocument();
    await user.selectOptions(form.getByLabelText(/Class type/), 'Zumba');
    await user.selectOptions(form.getByLabelText(/Instructor/), 'Ravindu Peiris');
    await user.selectOptions(form.getByLabelText(/Room/), 'Studio A');
    const date = addDays(NEXT_MONDAY, 6);
    await user.clear(form.getByLabelText(/Class date/));
    await user.type(form.getByLabelText(/Class date/), date);
    await user.type(form.getByLabelText(/Start time/), '15:00');
    await user.click(form.getByRole('button', { name: 'Schedule class' }));

    expect(await screen.findByText('Zumba scheduled: 1 class created')).toBeInTheDocument();
    expect(
      await within(await day(date)).findByRole('article', { name: 'Zumba, 15:00' }),
    ).toBeInTheDocument();
  });

  it('rejects a class past midnight until the start time is moved', async () => {
    const { user, form } = await openForm();
    await user.selectOptions(form.getByLabelText(/Class type/), 'Zumba'); // 60 minutes
    await user.type(form.getByLabelText(/Start time/), '23:30');
    await user.selectOptions(form.getByLabelText(/Instructor/), 'Ravindu Peiris');
    await user.selectOptions(form.getByLabelText(/Room/), 'Studio A');
    await user.click(form.getByRole('button', { name: 'Schedule class' }));
    expect(await form.findByText('Class must end by midnight')).toBeInTheDocument();
    await user.clear(form.getByLabelText(/Start time/));
    await user.type(form.getByLabelText(/Start time/), '23:00');
    await waitFor(() =>
      expect(form.queryByText('Class must end by midnight')).not.toBeInTheDocument(),
    );
  });

  it('shows what is missing, and a server rule on its field', async () => {
    const { user, form } = await openForm();
    await user.click(form.getByRole('button', { name: 'Schedule class' }));
    expect(await form.findByText('Choose a class type', { selector: 'p' })).toBeInTheDocument();
    expect(form.getByText('Choose at least one day')).toBeInTheDocument();
    expect(form.getByText('Enter an end date')).toBeInTheDocument();

    server.use(
      http.post(apiUrl('/classes/schedules'), () =>
        HttpResponse.json(
          { status: 422, code: 'ROOM_INACTIVE', title: 'Rule', detail: 'Studio A is inactive' },
          { status: 422 },
        ),
      ),
    );
    await user.click(form.getByLabelText('One-time'));
    await user.selectOptions(form.getByLabelText(/Class type/), 'Zumba');
    await user.selectOptions(form.getByLabelText(/Instructor/), 'Ravindu Peiris');
    await user.selectOptions(form.getByLabelText(/Room/), 'Studio A');
    await user.type(form.getByLabelText(/Start time/), '15:00');
    await user.click(form.getByRole('button', { name: 'Schedule class' }));
    expect(await form.findByText('Studio A is inactive')).toBeInTheDocument();
    expect(form.getByLabelText(/Room/)).toHaveAttribute('aria-invalid', 'true');
  });

  it.each<Role>(['RECEPTIONIST', 'TRAINER'])('is not offered to %s', async (role) => {
    await renderTimetable(undefined, role);
    expect((await screen.findAllByRole('article')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'New class' })).not.toBeInTheDocument();
  });
});
