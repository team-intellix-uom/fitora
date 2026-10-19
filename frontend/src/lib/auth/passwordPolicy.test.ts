import { evaluatePassword, passwordSchema } from './passwordPolicy';

const failing = (password: string, email?: string) =>
  evaluatePassword(password, email)
    .filter((r) => !r.passed)
    .map((r) => r.id);

describe('password policy', () => {
  it.each([
    ['short1', ['TOO_SHORT']],
    ['12345678', ['NEEDS_LETTER']],
    ['abcdefgh', ['NEEDS_NUMBER']],
    ['', ['TOO_SHORT', 'NEEDS_LETTER', 'NEEDS_NUMBER']],
    ['gymrat2026', []],
  ])('%j fails %j', (password, expected) => {
    expect(failing(password)).toEqual(expected);
  });

  it('rejects the email as password, ignoring case and spaces', () => {
    expect(failing(' Kasun1@Gym.lk ', 'kasun1@gym.lk')).toEqual(['EQUALS_EMAIL']);
  });

  it('only lists the email rule when the email is known', () => {
    expect(evaluatePassword('x').map((r) => r.id)).not.toContain('EQUALS_EMAIL');
    expect(evaluatePassword('x', 'a@b.lk').map((r) => r.id)).toContain('EQUALS_EMAIL');
  });

  it('zod schema reports the first failing rule', () => {
    const schema = passwordSchema('kasun1@gym.lk');
    expect(schema.safeParse('gymrat2026').success).toBe(true);
    const result = schema.safeParse('short1');
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Password must be at least 8 characters');
    expect(schema.safeParse('KASUN1@gym.lk').error?.issues[0]?.message).toBe(
      'Password must not be your email address',
    );
  });
});
