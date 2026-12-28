import { colomboLocalIn } from './fieldRules';
import {
  completeSchema,
  convertSchema,
  emptyCompletion,
  emptyLead,
  leadSchema,
  statusSchema,
  toConvertRequest,
  toLeadRequest,
  toStatusRequest,
 convertDefaults } from './schemas';
import type { Lead } from './types';

const BRANCH = '00000000-0000-0000-0000-0000000000b1';

describe('leadSchema', () => {
  it('normalises a local phone to E.164 and maps the first follow-up', () => {
    const values = leadSchema.parse({
      ...emptyLead(BRANCH),
      firstName: ' Nimali ',
      phone: '077 123 4567',
      email: 'Nimali@Example.com',
    });
    const request = toLeadRequest(values);
    expect(request).toMatchObject({
      firstName: 'Nimali',
      lastName: null,
      phone: '+94771234567',
      email: 'nimali@example.com',
      branchId: BRANCH,
      firstFollowUp: { channel: 'CALL' },
    });
    expect(request.firstFollowUp?.dueAt).toMatch(/Z$/);
  });

  it('requires a name and a valid phone, and a due time only when scheduling', () => {
    const result = leadSchema.safeParse({
      ...emptyLead(BRANCH),
      phone: '123',
      firstDueAt: '',
    });
    expect(result.success).toBe(false);
    const paths = result.error!.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['firstName', 'phone', 'firstDueAt']));

    const noFollowUp = leadSchema.safeParse({
      ...emptyLead(BRANCH),
      firstName: 'A',
      phone: '+94771234567',
      scheduleFirst: false,
      firstDueAt: '',
    });
    expect(noFollowUp.success).toBe(true);
  });

  it('rejects a follow-up more than a year ahead', () => {
    const result = leadSchema.safeParse({
      ...emptyLead(BRANCH),
      firstName: 'A',
      phone: '+94771234567',
      firstDueAt: colomboLocalIn(400 * 24 * 60),
    });
    expect(result.error?.issues[0]?.path).toEqual(['firstDueAt']);
  });
});

describe('statusSchema', () => {
  it('needs a reason to mark a lead lost, and drops it otherwise', () => {
    expect(statusSchema.safeParse({ status: 'LOST', lostReason: ' ' }).success).toBe(false);
    expect(toStatusRequest(statusSchema.parse({ status: 'LOST', lostReason: 'Too far' }))).toEqual({
      status: 'LOST',
      lostReason: 'Too far',
    });
    expect(toStatusRequest(statusSchema.parse({ status: 'TRIAL', lostReason: 'x' }))).toEqual({
      status: 'TRIAL',
    });
  });
});

describe('completeSchema', () => {
  it('needs an outcome', () => {
    expect(completeSchema.safeParse(emptyCompletion()).success).toBe(false);
    expect(completeSchema.safeParse({ ...emptyCompletion(), outcome: 'REACHED' }).success).toBe(
      true,
    );
  });
});

describe('convertSchema', () => {
  const lead = {
    id: 'l1',
    branchId: BRANCH,
    firstName: 'Nimali',
    lastName: 'Perera',
    phone: '+94771234501',
    email: 'nimali@example.com',
  } as Lead;

  it('prefills from the lead and asks for what a member needs', () => {
    const defaults = convertDefaults(lead);
    expect(defaults).toMatchObject({
      firstName: 'Nimali',
      lastName: 'Perera',
      phone: '+94771234501',
      homeBranchId: BRANCH,
    });
    const paths = convertSchema
      .safeParse(defaults)
      .error!.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(
      expect.arrayContaining([
        'gender',
        'dateOfBirth',
        'address.line1',
        'address.city',
        'idNumber',
        'emergencyContacts.0.name',
      ]),
    );
  });

  it('checks the ID number against its type and builds the request', () => {
    const values = {
      ...convertDefaults(lead),
      gender: 'FEMALE',
      dateOfBirth: '1995-04-02',
      address: { line1: '1 Main St', line2: '', city: 'Colombo', postalCode: '' },
      idNumber: '951234567v',
      emergencyContacts: [
        { name: 'Kamal', relationship: 'Father', phone: '0771234599', alternatePhone: '' },
      ],
    };
    expect(convertSchema.safeParse({ ...values, idNumber: '12' }).success).toBe(false);
    const request = toConvertRequest(convertSchema.parse(values));
    expect(request).toMatchObject({
      idType: 'NIC',
      idNumber: '951234567V',
      address: { line2: null, postalCode: null },
      emergencyContacts: [{ phone: '+94771234599', alternatePhone: null }],
    });
  });
});
