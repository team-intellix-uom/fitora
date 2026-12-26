import {
  scheduleDates,
  scheduleSchema,
  scheduleValuesToRequest,
  type ScheduleFormValues,
} from './scheduleSchema';

const TODAY = '2026-11-02'; // Monday
const ROOMS = [{ id: 'room', name: 'Studio A', capacity: 20 }];

const weekly: ScheduleFormValues = {
  recurrence: 'WEEKLY',
  classTypeId: 'type',
  roomId: 'room',
  instructorId: 'trainer',
  daysOfWeek: [5, 1],
  startDate: TODAY,
  endDate: '2026-11-15',
  startTime: '06:30',
  durationMinutes: 60,
  capacity: 20,
};

function errorsOf(over: Partial<ScheduleFormValues>): Record<string, string> {
  const result = scheduleSchema(ROOMS, TODAY).safeParse({ ...weekly, ...over });
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]));
}

describe('scheduleSchema', () => {
  it('accepts a valid weekly and one-time class', () => {
    expect(errorsOf({})).toEqual({});
    expect(errorsOf({ recurrence: 'ONCE', daysOfWeek: [], endDate: '' })).toEqual({});
  });

  it('requires days and an end date for weekly classes only', () => {
    expect(errorsOf({ daysOfWeek: [], endDate: '' })).toEqual({
      daysOfWeek: 'Choose at least one day',
      endDate: 'Enter an end date',
    });
  });

  it('checks the dates', () => {
    expect(errorsOf({ startDate: '2026-11-01' })).toHaveProperty(
      'startDate',
      'Date cannot be in the past',
    );
    expect(errorsOf({ startDate: '2026-11-16' })).toHaveProperty('endDate');
    expect(errorsOf({ endDate: '2027-01-25' })).toEqual({}); // exactly 12 weeks
    expect(errorsOf({ endDate: '2027-01-26' })).toEqual({
      endDate: 'At most 12 weeks after the start date',
    });
    expect(errorsOf({ daysOfWeek: [7], endDate: '2026-11-04' })).toHaveProperty('daysOfWeek');
  });

  it('does not let a class run past midnight', () => {
    expect(errorsOf({ startTime: '23:00', durationMinutes: 60 })).toEqual({});
    expect(errorsOf({ startTime: '23:00', durationMinutes: 61 })).toEqual({
      durationMinutes: 'Class must end by midnight',
    });
  });

  it('limits capacity to the room', () => {
    expect(errorsOf({ capacity: 21 })).toEqual({
      capacity: 'Studio A holds at most 20 people',
    });
  });
});

describe('schedule helpers', () => {
  it('lists the matching dates', () => {
    expect(scheduleDates(weekly)).toEqual(['2026-11-02', '2026-11-06', '2026-11-09', '2026-11-13']);
    expect(scheduleDates({ ...weekly, recurrence: 'ONCE' })).toEqual([TODAY]);
  });

  it('drops weekly-only fields from a one-time request', () => {
    expect(scheduleValuesToRequest(weekly).daysOfWeek).toEqual([1, 5]);
    expect(scheduleValuesToRequest({ ...weekly, recurrence: 'ONCE' })).toMatchObject({
      daysOfWeek: [],
      endDate: null,
    });
  });
});
