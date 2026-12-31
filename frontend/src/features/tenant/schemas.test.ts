import { slugify, timeZoneOptions, toE164 } from './fieldRules';
import {
  branchSchema,
  branchToForm,
  changePlanSchema,
  emptyRegistration,
  registerTenantSchema,
  statusReasonSchema,
  toBranchRequest,
  toRegisterRequest,
  type RegisterTenantForm,
} from './schemas';

const validGym: RegisterTenantForm = {
  gym: {
    name: ' Iron Temple ',
    slug: 'Iron-Temple',
    contactPhone: '077 123 4567',
    address: '12 Galle Rd, Colombo 03',
  },
  owner: { fullName: 'Sunil Silva', email: 'Sunil@IronTemple.lk', phone: '+94771234568' },
  plan: 'STANDARD',
  startTrial: true,
  currency: 'LKR',
};

/** Field path → first message. */
function errorsOf(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  const errors: Record<string, string> = {};
  for (const { path, message } of result.error?.issues ?? []) errors[path.join('.')] ??= message;
  return errors;
}

describe('registerTenantSchema', () => {
  it('normalises a valid registration for the API', () => {
    expect(toRegisterRequest(registerTenantSchema.parse(validGym))).toEqual({
      gym: {
        name: 'Iron Temple',
        slug: 'iron-temple',
        contactPhone: '+94771234567',
        address: '12 Galle Rd, Colombo 03',
      },
      owner: {
        fullName: 'Sunil Silva',
        email: 'sunil@irontemple.lk',
        phone: '+94771234568',
      },
      plan: 'STANDARD',
      startTrial: true,
      currency: 'LKR',
    });
  });

  it('starts with LKR and sends the chosen currency (FR-TEN-02)', () => {
    expect(emptyRegistration.currency).toBe('LKR');
    expect(
      toRegisterRequest(registerTenantSchema.parse({ ...validGym, currency: 'GBP' })).currency,
    ).toBe('GBP');
    expect(
      errorsOf(registerTenantSchema.safeParse({ ...validGym, currency: 'JPY' })),
    ).toEqual({ currency: 'Choose a currency' });
  });

  it('asks for every field of an empty form', () => {
    expect(errorsOf(registerTenantSchema.safeParse(emptyRegistration))).toEqual({
      'gym.name': 'Gym name is required',
      'gym.slug': 'Gym ID is required',
      'gym.contactPhone': 'Phone is required',
      'gym.address': 'Address is required',
      'owner.fullName': 'Full name is required',
      'owner.email': 'Email is required',
      'owner.phone': 'Phone is required',
    });
  });

  it.each([
    ['iron--temple', 'Use letters, numbers and single hyphens, e.g. iron-temple'],
    ['-iron', 'Use letters, numbers and single hyphens, e.g. iron-temple'],
    ['iron temple', 'Use letters, numbers and single hyphens, e.g. iron-temple'],
    ['ab', 'Use at least 3 characters'],
    ['a'.repeat(41), 'Use at most 40 characters'],
  ])('rejects the gym ID "%s"', (slug, message) => {
    const result = registerTenantSchema.safeParse({ ...validGym, gym: { ...validGym.gym, slug } });
    expect(errorsOf(result)).toEqual({ 'gym.slug': message });
  });
});

describe('branchSchema', () => {
  const valid = {
    ...branchToForm(),
    name: 'Galle',
    code: 'gal-1',
    address: '5 Lighthouse Street, Galle',
    phone: '091 222 3344',
  };

  it('upper-cases the code and sends an empty email as null', () => {
    expect(toBranchRequest(branchSchema.parse(valid))).toEqual({
      name: 'Galle',
      code: 'GAL-1',
      address: '5 Lighthouse Street, Galle',
      phone: '+94912223344',
      email: null,
      timezone: 'Asia/Colombo',
    });
  });

  it('rejects bad codes, phones, emails and time zones', () => {
    const result = branchSchema.safeParse({
      ...valid,
      code: 'G_1',
      phone: '12345',
      email: 'galle@',
      timezone: '+05:30',
    });
    expect(errorsOf(result)).toEqual({
      code: 'Use 2 to 10 letters, numbers or hyphens, e.g. CMB',
      phone: 'Enter a valid phone number, e.g. 077 123 4567',
      email: 'Enter a valid email address',
      timezone: 'Choose a time zone',
    });
  });
});

describe('statusReasonSchema', () => {
  it('needs a reason of at most 500 characters', () => {
    expect(errorsOf(statusReasonSchema.safeParse({ reason: '  ' }))).toEqual({
      reason: 'Give a reason',
    });
    expect(statusReasonSchema.safeParse({ reason: 'x'.repeat(501) }).success).toBe(false);
    expect(statusReasonSchema.parse({ reason: ' Unpaid ' })).toEqual({ reason: 'Unpaid' });
  });
});

describe('changePlanSchema', () => {
  it('needs a known plan and a reason of at most 500 characters', () => {
    expect(changePlanSchema.parse({ plan: 'PREMIUM', reason: ' Bigger ' })).toEqual({
      plan: 'PREMIUM',
      reason: 'Bigger',
    });
    expect(errorsOf(changePlanSchema.safeParse({ plan: 'GOLD', reason: ' ' }))).toEqual({
      plan: 'Choose a plan',
      reason: 'Give a reason',
    });
    expect(
      errorsOf(changePlanSchema.safeParse({ plan: 'BASIC', reason: 'x'.repeat(501) })),
    ).toEqual({ reason: 'Use at most 500 characters' });
  });
});

describe('field helpers', () => {
  it('suggests a gym ID from a name', () => {
    expect(slugify('Iron Temple (Galle)')).toBe('iron-temple-galle');
    expect(slugify('  Café 24/7  ')).toBe('cafe-24-7');
    expect(slugify(`${'a'.repeat(39)} gym`)).toBe('a'.repeat(39));
  });

  it('reads local and international phone numbers', () => {
    expect(toE164('077-123 4567')).toBe('+94771234567');
    expect(toE164('+44 20 7946 0958')).toBe('+442079460958');
    expect(toE164('771234567')).toBeNull();
  });

  it('always offers the default and the current time zone', () => {
    expect(timeZoneOptions('Asia/Calcutta')).toEqual(
      expect.arrayContaining(['Asia/Colombo', 'Asia/Calcutta']),
    );
  });
});
