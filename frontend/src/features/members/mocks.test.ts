import type { ApiError } from '@/lib/api/errors';
import { branchStore } from '@/lib/branch/branchStore';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  setMockTenant,
} from '@/mocks/db';

import {
  archiveMember,
  createMemberNote,
  eraseMember,
  findArchivedMemberById,
  getMember,
  listMemberDocuments,
  listMemberNotes,
  registerMember,
  restoreMember,
  searchMembers,
} from './api';
import { signInAs } from './testUtils';
import type { Member, RegisterMemberRequest } from './types';

/** The rejection of `promise`, as the ApiError the client turns it into. */
async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    return error as ApiError;
  }
  throw new Error('Expected the request to fail');
}

/** A register body for someone with the ID document (and phone) of `member`. */
function newHolderOf(member: Member): RegisterMemberRequest {
  if (!member.idType || !member.idNumber || !member.phone) throw new Error('member was erased');
  return {
    firstName: 'New',
    lastName: 'Holder',
    preferredName: null,
    gender: 'OTHER',
    dateOfBirth: '1990-01-01',
    phone: member.phone,
    email: null,
    address: { line1: '1 Main St', line2: null, city: 'Colombo', postalCode: null },
    idType: member.idType,
    idNumber: member.idNumber,
    emergencyContacts: [
      { name: 'Someone', relationship: 'Friend', phone: '+94710000000', alternatePhone: null },
    ],
    healthWarnings: [],
    createPortalAccess: false,
  };
}

describe('members mock API (docs/api/members.md)', () => {
  beforeEach(() => branchStore.set(ATLAS_COLOMBO_BRANCH_ID));

  it('scopes search to X-Branch-Id and hides archived members by default', async () => {
    signInAs('RECEPTIONIST');
    const page = await searchMembers({ size: 100 });

    expect(page.totalElements).toBeGreaterThan(0);
    expect(page.content.every((m) => m.homeBranchId === ATLAS_COLOMBO_BRANCH_ID)).toBe(true);
    expect(page.content.some((m) => m.status === 'ARCHIVED')).toBe(false);

    const archived = await searchMembers({ size: 100, status: ['ARCHIVED'] });
    expect(archived.content.length).toBeGreaterThan(0);
    expect(archived.content.every((m) => m.status === 'ARCHIVED')).toBe(true);
  });

  it('lets only the owner widen the branch with branchId', async () => {
    signInAs('OWNER');
    const all = await searchMembers({ size: 100, branchId: 'ALL' });
    const branches = new Set(all.content.map((m) => m.homeBranchId));
    expect(branches).toEqual(new Set([ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID]));

    signInAs('RECEPTIONIST');
    const error = await failure(searchMembers({ branchId: 'ALL' }));
    expect(error.status).toBe(403);
  });

  it('shows a trainer only their assigned members', async () => {
    const trainer = signInAs('TRAINER');
    const page = await searchMembers({ size: 100 });
    expect(page.content.length).toBeGreaterThan(0);
    expect(page.content.every((m) => m.assignedTrainerId === trainer.id)).toBe(true);
  });

  it('refuses FINANCE and a missing branch', async () => {
    signInAs('FINANCE');
    expect((await failure(searchMembers({}))).code).toBe('FORBIDDEN');

    signInAs('RECEPTIONIST');
    branchStore.set(null);
    expect((await failure(searchMembers({}))).code).toBe('BRANCH_REQUIRED');
  });

  it('matches search on name, member number and local phone', async () => {
    signInAs('OWNER');
    const [first] = (await searchMembers({ size: 1 })).content;
    if (!first) throw new Error('no seed members');

    const byName = await searchMembers({ search: first.lastName.toLowerCase(), size: 100 });
    expect(byName.content.map((m) => m.id)).toContain(first.id);

    const byNumber = await searchMembers({ search: first.memberNumber.slice(4), size: 100 });
    expect(byNumber.content.map((m) => m.id)).toContain(first.id);

    const localPhone = `0${first.phone!.slice(3)}`;
    const byPhone = await searchMembers({ search: localPhone });
    expect(byPhone.content.map((m) => m.id)).toEqual([first.id]);
  });

  it("does not leak another tenant's members", async () => {
    signInAs('OWNER');
    const atlasIds = (await searchMembers({ size: 100, branchId: 'ALL' })).content.map((m) => m.id);

    setMockTenant(PULSE_TENANT_ID);
    // An Atlas branch is not one of Pulse's branches.
    expect((await failure(searchMembers({}))).status).toBe(403);

    branchStore.set(PULSE_KANDY_BRANCH_ID);
    const pulse = await searchMembers({ size: 100, branchId: 'ALL' });
    expect(pulse.content.length).toBeGreaterThan(0);
    expect(pulse.content.some((m) => atlasIds.includes(m.id))).toBe(false);
  });

  it('finds an archived member by ID number only when archived members are asked for', async () => {
    signInAs('RECEPTIONIST');
    const [hit] = (await searchMembers({ status: ['ARCHIVED'], size: 1 })).content;
    if (!hit) throw new Error('no archived seed member in Colombo');
    const archived = await getMember(hit.id);

    const { idType, idNumber } = archived;
    if (!idType || !idNumber) throw new Error('an archived member keeps their ID');
    const byId = await searchMembers({ search: idNumber, status: ['ARCHIVED'] });
    expect(byId.content.map((m) => m.id)).toEqual([archived.id]);
    const byDefault = await searchMembers({ search: idNumber });
    expect(byDefault.content).toEqual([]);

    const found = await findArchivedMemberById(idType, idNumber.toLowerCase());
    expect(found?.id).toBe(archived.id);
    const otherType = idType === 'NIC' ? 'PASSPORT' : 'NIC';
    expect(await findArchivedMemberById(otherType, idNumber)).toBeNull();
  });

  it('refuses to restore a member whose ID another member took while archived', async () => {
    signInAs('RECEPTIONIST');
    const [hit] = (await searchMembers({ status: ['ARCHIVED'], size: 1 })).content;
    if (!hit) throw new Error('no archived seed member in Colombo');
    const archived = await getMember(hit.id);

    await registerMember(newHolderOf(archived));

    const error = await failure(restoreMember(archived.id));
    expect(error.status).toBe(409);
    expect(error.code).toBe('ID_NUMBER_ALREADY_EXISTS');
  });

  it('erases an archived member for the owner only, and for good', async () => {
    // MEM-000036: has notes and a document.
    const id = '22222222-0000-0000-0000-000000000001';
    signInAs('OWNER');
    const before = await getMember(id);
    expect((await failure(eraseMember(id))).code).toBe('MEMBER_NOT_ARCHIVED');
    await archiveMember(id);

    signInAs('RECEPTIONIST');
    expect((await failure(eraseMember(id))).status).toBe(403);

    signInAs('OWNER');
    const erased = await eraseMember(id);
    expect(erased).toMatchObject({
      id,
      memberNumber: before.memberNumber,
      status: 'ERASED',
      firstName: 'Erased',
      lastName: 'member',
      phone: null,
      email: null,
      dateOfBirth: null,
      address: null,
      idType: null,
      idNumber: null,
      emergencyContacts: [],
      healthWarnings: [],
    });
    expect((await listMemberNotes(id, 0)).content).toEqual([]);
    expect(await listMemberDocuments(id)).toEqual([]);

    for (const write of [
      eraseMember(id),
      restoreMember(id),
      archiveMember(id),
      createMemberNote(id, { body: 'New', pinned: false }),
    ]) {
      expect((await failure(write)).code).toBe('MEMBER_ERASED');
    }

    // The same person can register again.
    const again = await registerMember(newHolderOf(before));
    expect(again.idNumber).toBe(before.idNumber);
  });
});
