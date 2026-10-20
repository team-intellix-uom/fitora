import { todayInColombo } from './fieldRules';
import {
  emptyRegistration,
  registrationSchema,
  toRegisterRequest,
  type RegistrationInput,
} from './registration';

const BRANCH = '00000000-0000-0000-0000-0000000000b1';

function validInput(overrides: Partial<RegistrationInput> = {}): RegistrationInput {
  return {
    ...emptyRegistration(BRANCH),
    firstName: ' Sanduni ',
    lastName: 'Perera',
    gender: 'FEMALE',
    dateOfBirth: '1995-04-12',
    phone: '077 123 4567',
    email: '',
    address: { line1: '12 Galle Rd', line2: '', city: 'Colombo 03', postalCode: '' },
    emergencyContacts: [
      { name: 'Kamala Perera', relationship: 'Mother', phone: '0711234567', alternatePhone: '' },
    ],
    idType: 'NIC',
    idNumber: '199510301234',
    ...overrides,
  };
}

/** Error messages by field path ("address.city", "emergencyContacts.0.phone"). */
function errorsOf(input: RegistrationInput): Record<string, string> {
  const result = registrationSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message]));
}

describe('registration schema', () => {
  it('accepts a complete registration and normalises it for the API', () => {
    const result = registrationSchema.safeParse(validInput({ idNumber: '941234567v' }));
    expect(result.success).toBe(true);
    if (!result.success) return;

    const request = toRegisterRequest(result.data);
    expect(request.firstName).toBe('Sanduni');
    expect(request.phone).toBe('+94771234567');
    expect(request.emergencyContacts[0]).toEqual({
      name: 'Kamala Perera',
      relationship: 'Mother',
      phone: '+94711234567',
      alternatePhone: null,
    });
    expect(request.email).toBeNull();
    expect(request.preferredName).toBeNull();
    expect(request.address.line2).toBeNull();
    expect(request.idNumber).toBe('941234567V');
    expect(request.createPortalAccess).toBe(false);
  });

  it('reports every required field of an empty form', () => {
    const errors = errorsOf(emptyRegistration(BRANCH));
    expect(Object.keys(errors)).toEqual(
      expect.arrayContaining([
        'firstName',
        'lastName',
        'gender',
        'dateOfBirth',
        'phone',
        'address.line1',
        'address.city',
        'emergencyContacts.0.name',
        'emergencyContacts.0.relationship',
        'emergencyContacts.0.phone',
        'idNumber',
      ]),
    );
    expect(errors).not.toHaveProperty('email');
    expect(errors).not.toHaveProperty('preferredName');
  });

  it('rejects phone numbers that are neither local nor E.164', () => {
    expect(errorsOf(validInput({ phone: '12345' })).phone).toMatch(/valid phone/);
    expect(errorsOf(validInput({ phone: '+94 77 123 4567' }))).toEqual({});
  });

  it('checks the ID number against the chosen ID type', () => {
    expect(errorsOf(validInput({ idType: 'NIC', idNumber: '199510301234' }))).toEqual({});
    expect(errorsOf(validInput({ idType: 'NIC', idNumber: '941234567X' }))).toEqual({});
    expect(errorsOf(validInput({ idType: 'NIC', idNumber: '94123456V' })).idNumber).toMatch(/NIC/);
    expect(errorsOf(validInput({ idType: 'PASSPORT', idNumber: 'n1234567' }))).toEqual({});
    expect(errorsOf(validInput({ idType: 'PASSPORT', idNumber: 'N12' })).idNumber).toMatch(
      /passport/,
    );
    expect(errorsOf(validInput({ idType: 'DRIVING_LICENCE', idNumber: 'b1234567' }))).toEqual({});
    expect(
      errorsOf(validInput({ idType: 'DRIVING_LICENCE', idNumber: '12345678' })).idNumber,
    ).toMatch(/licence/);
  });

  it('needs an email only when portal access is requested', () => {
    expect(errorsOf(validInput({ createPortalAccess: true, email: '' })).email).toMatch(
      /needed to create portal access/,
    );
    expect(errorsOf(validInput({ createPortalAccess: true, email: 'a@b.lk' }))).toEqual({});
    expect(errorsOf(validInput({ email: 'not-an-email' })).email).toMatch(/valid email/);
  });

  it('keeps the date of birth in the past and the age in range', () => {
    const year = Number(todayInColombo().slice(0, 4));
    expect(errorsOf(validInput({ dateOfBirth: `${year + 1}-01-01` })).dateOfBirth).toMatch(
      /future/,
    );
    expect(errorsOf(validInput({ dateOfBirth: `${year - 5}-01-01` })).dateOfBirth).toMatch(
      /10–120/,
    );
    expect(errorsOf(validInput({ joinedOn: `${year + 1}-01-01` })).joinedOn).toMatch(/future/);
  });

  it('needs at least one emergency contact and validates health warnings', () => {
    expect(errorsOf(validInput({ emergencyContacts: [] })).emergencyContacts).toMatch(
      /at least one/,
    );
    const errors = errorsOf(
      validInput({
        healthWarnings: [{ condition: '', severity: 'HIGH', notes: '', active: true }],
      }),
    );
    expect(errors['healthWarnings.0.condition']).toMatch(/required/);
  });

  it('always registers health warnings as active', () => {
    const result = registrationSchema.parse(
      validInput({
        healthWarnings: [{ condition: 'Asthma', severity: 'MEDIUM', notes: '', active: false }],
      }),
    );
    expect(toRegisterRequest(result).healthWarnings).toEqual([
      { condition: 'Asthma', severity: 'MEDIUM', notes: null, active: true },
    ]);
  });
});
