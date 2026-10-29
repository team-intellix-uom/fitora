import type { ClassType } from '../../types';

import {
  classTypeSchema,
  classTypeToValues,
  classTypeValuesToRequest,
  emptyClassTypeValues,
  emptyRoomValues,
  roomSchema,
} from './settingsSchemas';

const messages = (result: { success: boolean; error?: { issues: { path: unknown[] }[] } }) =>
  result.success ? [] : (result.error?.issues.map((i) => i.path.join('.')) ?? []);

describe('roomSchema', () => {
  it('accepts a room with a name and a capacity of 1 to 500', () => {
    expect(roomSchema.safeParse({ ...emptyRoomValues(), name: 'Studio A' }).success).toBe(true);
    expect(roomSchema.safeParse({ name: 'Hall', capacity: 500, active: false }).success).toBe(true);
  });

  it.each([
    [{ name: '  ', capacity: 10 }, ['name']],
    [{ name: 'x'.repeat(61), capacity: 10 }, ['name']],
    [{ name: 'Hall', capacity: 0 }, ['capacity']],
    [{ name: 'Hall', capacity: 501 }, ['capacity']],
    [{ name: 'Hall', capacity: 2.5 }, ['capacity']],
    [{ name: 'Hall', capacity: Number.NaN }, ['capacity']],
  ])('rejects %o', (values, paths) => {
    expect(messages(roomSchema.safeParse({ active: true, ...values }))).toEqual(paths);
  });
});

describe('classTypeSchema', () => {
  const valid = { ...emptyClassTypeValues(), name: 'Yoga' };

  it('accepts the defaults with a name', () => {
    expect(classTypeSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    [{ description: 'x'.repeat(501) }, ['description']],
    [{ color: 'PURPLE' }, ['color']],
    [{ defaultDurationMinutes: 10 }, ['defaultDurationMinutes']],
    [{ defaultDurationMinutes: 241 }, ['defaultDurationMinutes']],
    [{ defaultCapacity: 0 }, ['defaultCapacity']],
  ])('rejects %o', (change, paths) => {
    expect(messages(classTypeSchema.safeParse({ ...valid, ...change }))).toEqual(paths);
  });

  it('round-trips a type and sends an empty description as null', () => {
    const type: ClassType = {
      id: 't1',
      name: 'Spin',
      description: null,
      color: 'BRAND',
      defaultDurationMinutes: 45,
      defaultCapacity: 12,
      active: true,
    };
    const values = classTypeToValues(type);
    expect(values.description).toBe('');
    expect(classTypeValuesToRequest({ ...values, name: '  Spin  ' })).toEqual({
      name: 'Spin',
      description: null,
      color: 'BRAND',
      defaultDurationMinutes: 45,
      defaultCapacity: 12,
      active: true,
    });
  });
});
