import { HttpResponse, http } from 'msw';

import { apiClient } from '@/lib/api/client';
import { toApiError, type ApiError } from '@/lib/api/errors';
import type { PageResponse } from '@/lib/api/types';
import { tokenStore } from '@/lib/auth';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  ATLAS_TENANT_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  apiUrl,
  branchesOf,
} from '@/mocks/db';
import { server } from '@/test/msw/server';

import {
  changeTenantStatus,
  createBranch,
  getTenant,
  listBranches,
  listTenantBranches,
  registerTenant,
  searchTenants,
  updateBranch,
} from './api';
import { signInAs } from './testUtils';
import type { RegisterTenantRequest, TenantSummary } from './types';

/** The mock API must behave like docs/api/tenant.md, or the screens are built on sand. */

async function failure(request: Promise<unknown>): Promise<ApiError> {
  try {
    await request;
  } catch (error) {
    return toApiError(error);
  }
  throw new Error('Expected the request to fail');
}

const newGym: RegisterTenantRequest = {
  gym: {
    name: 'Titan Gym',
    slug: 'titan-gym',
    contactPhone: '+94771234567',
    address: '12 Galle Rd, Colombo 03',
  },
  owner: { fullName: 'Sunil Silva', email: 'sunil@titan.lk', phone: '+94771234568' },
  plan: 'STANDARD',
  startTrial: true,
};

const newBranch = {
  name: 'Galle',
  code: 'GAL',
  address: '5 Lighthouse Street, Galle',
  phone: '+94912223344',
  email: null,
  timezone: 'Asia/Colombo',
};

describe('platform tenants mock', () => {
  beforeEach(() => {
    signInAs('SUPER_ADMIN');
  });

  it('is for the Super Admin only', async () => {
    signInAs('OWNER');
    expect(await failure(searchTenants({}))).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(await failure(registerTenant(newGym))).toMatchObject({ status: 403 });
  });

  it('refuses an unknown token', async () => {
    tokenStore.set('mock.someone-else');
    server.use(http.post(apiUrl('/auth/refresh'), () => new HttpResponse(null, { status: 401 })));
    expect(await failure(searchTenants({}))).toMatchObject({ status: 401 });
  });

  it('lists newest first, with paging', async () => {
    const first = await searchTenants({ page: 0, size: 20 });
    const second = await searchTenants({ page: 1, size: 20 });

    expect(first).toMatchObject({ totalElements: 24, totalPages: 2, page: 0 });
    expect(first.content).toHaveLength(20);
    expect(second.content).toHaveLength(4);
    const dates = [...first.content, ...second.content].map((t) => t.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('filters by status and plan, searches name, slug and owner email, and sorts', async () => {
    const suspended = await searchTenants({ status: 'SUSPENDED', plan: 'BASIC' });
    expect(suspended.content.map((t) => t.name).sort()).toEqual([
      'Ridge Runners',
      'Riverbend Fitness',
    ]);

    expect((await searchTenants({ search: 'OWNER@atlas' })).content).toMatchObject([
      { id: ATLAS_TENANT_ID, branchCount: 2, plan: 'PREMIUM', status: 'ACTIVE' },
    ]);
    expect((await searchTenants({ search: 'pulse-st' })).totalElements).toBe(1);

    const names = (await searchTenants({ sort: 'name,asc', size: 100 })).content.map((t) => t.name);
    expect(names[0]).toBe('Atlas Fitness');
    expect(names).toEqual([...names].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1)));
  });

  it.each([
    ['status', 'PAUSED', 'INVALID_FORMAT'],
    ['plan', 'GOLD', 'INVALID_FORMAT'],
    ['size', '101', 'OUT_OF_RANGE'],
    ['page', '-1', 'OUT_OF_RANGE'],
    ['sort', 'ownerEmail,asc', 'INVALID_SORT'],
  ])('rejects %s=%s', async (field, value, code) => {
    const request = apiClient.get<PageResponse<TenantSummary>>('/platform/tenants', {
      params: { [field]: value },
    });
    expect(await failure(request)).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      fieldErrors: [{ field, code }],
    });
  });

  it('registers a gym on trial with its first branch', async () => {
    const gym = await registerTenant(newGym);

    expect(gym).toMatchObject({
      slug: 'titan-gym',
      status: 'TRIAL',
      branchCount: 1,
      statusReason: null,
      subscription: { status: 'TRIAL', currentPeriodEndsOn: null },
    });
    const { startedOn, trialEndsOn } = gym.subscription;
    expect(Date.parse(trialEndsOn!) - Date.parse(startedOn)).toBe(14 * 24 * 60 * 60_000);
    expect(await getTenant(gym.id)).toEqual(gym);
    expect(await listTenantBranches(gym.id)).toMatchObject([
      { name: 'Main', code: 'MAIN', address: newGym.gym.address, active: true },
    ]);
  });

  it('starts without a trial as active', async () => {
    const { subscription } = await registerTenant({ ...newGym, startTrial: false });
    expect(subscription).toMatchObject({ status: 'ACTIVE', trialEndsOn: null });
    expect(subscription.currentPeriodEndsOn).not.toBeNull();
  });

  it('refuses a taken gym ID or owner email, and reports every broken field', async () => {
    const slugTaken = { ...newGym, gym: { ...newGym.gym, slug: 'ATLAS-FITNESS' } };
    expect(await failure(registerTenant(slugTaken))).toMatchObject({
      status: 409,
      code: 'TENANT_SLUG_TAKEN',
      fieldErrors: [{ field: 'gym.slug' }],
    });
    const emailTaken = { ...newGym, owner: { ...newGym.owner, email: 'owner@atlasfitness.lk' } };
    expect(await failure(registerTenant(emailTaken))).toMatchObject({
      status: 409,
      code: 'OWNER_EMAIL_TAKEN',
      fieldErrors: [{ field: 'owner.email' }],
    });
    const broken = {
      ...newGym,
      gym: { name: ' ', slug: 'a--b', contactPhone: '0771234567', address: 'x' },
    };
    expect((await failure(registerTenant(broken))).fieldErrors).toMatchObject([
      { field: 'gym.name', code: 'REQUIRED' },
      { field: 'gym.slug', code: 'INVALID_SLUG' },
      { field: 'gym.contactPhone', code: 'INVALID_PHONE' },
      { field: 'gym.address', code: 'TOO_SHORT' },
    ]);
  });

  it('follows the status table, needs a reason, and keeps it after re-activation', async () => {
    expect(await failure(changeTenantStatus(ATLAS_TENANT_ID, { action: 'SUSPEND' }))).toMatchObject(
      {
        status: 400,
        fieldErrors: [{ field: 'reason', code: 'REQUIRED' }],
      },
    );
    expect(
      await failure(changeTenantStatus(ATLAS_TENANT_ID, { action: 'ACTIVATE' })),
    ).toMatchObject({ status: 422, code: 'INVALID_STATUS_TRANSITION' });

    const suspended = await changeTenantStatus(PULSE_TENANT_ID, {
      action: 'SUSPEND',
      reason: ' Unpaid ',
    });
    expect(suspended).toMatchObject({
      status: 'SUSPENDED',
      statusReason: 'Unpaid',
      subscription: { status: 'SUSPENDED', trialEndsOn: null },
    });

    const active = await changeTenantStatus(PULSE_TENANT_ID, { action: 'ACTIVATE' });
    expect(active).toMatchObject({ status: 'ACTIVE', statusReason: 'Unpaid' });

    await changeTenantStatus(PULSE_TENANT_ID, { action: 'CANCEL', reason: 'Closed' });
    expect(
      await failure(changeTenantStatus(PULSE_TENANT_ID, { action: 'ACTIVATE' })),
    ).toMatchObject({ status: 422, detail: "A cancelled gym can't be activated." });
  });

  it('answers 404 for an unknown gym', async () => {
    const missing = '00000000-0000-0000-0000-0000000000ff';
    expect(await failure(getTenant(missing))).toMatchObject({
      status: 404,
      code: 'TENANT_NOT_FOUND',
    });
    expect(await failure(listTenantBranches(missing))).toMatchObject({ status: 404 });
  });
});

describe('branches mock', () => {
  it('gives the owner every branch of their gym and staff only their own', async () => {
    signInAs('OWNER');
    expect((await listBranches()).map((b) => b.name)).toEqual(['Colombo', 'Nugegoda']);
    signInAs('RECEPTIONIST');
    expect((await listBranches()).map((b) => b.name)).toEqual(['Colombo']);
    signInAs('TRAINER');
    expect(await listBranches()).toHaveLength(2);
  });

  it.each(['MEMBER', 'SUPER_ADMIN'] as const)('refuses %s', async (role) => {
    signInAs(role);
    expect(await failure(listBranches())).toMatchObject({ status: 403 });
  });

  it('lets only the owner change branches', async () => {
    signInAs('RECEPTIONIST');
    expect(await failure(createBranch(newBranch))).toMatchObject({ status: 403 });
    expect(await failure(updateBranch(ATLAS_COLOMBO_BRANCH_ID, { active: false }))).toMatchObject({
      status: 403,
    });
  });

  it("answers 404 for another gym's branch", async () => {
    signInAs('OWNER');
    expect(await failure(updateBranch(PULSE_KANDY_BRANCH_ID, { name: 'Mine' }))).toMatchObject({
      status: 404,
      code: 'BRANCH_NOT_FOUND',
    });
  });

  it('adds a branch that the other mocks accept too, and refuses a taken code', async () => {
    signInAs('OWNER');
    const branch = await createBranch(newBranch);

    expect(branch).toMatchObject({ ...newBranch, active: true });
    expect(branch).not.toHaveProperty('tenantId');
    expect(branchesOf(ATLAS_TENANT_ID)).toContainEqual({
      id: branch.id,
      tenantId: ATLAS_TENANT_ID,
      name: 'Galle',
    });
    expect(await failure(createBranch({ ...newBranch, code: 'cmb' }))).toMatchObject({
      status: 409,
      code: 'BRANCH_CODE_TAKEN',
      fieldErrors: [{ field: 'code' }],
    });
  });

  it('changes only the fields sent; null clears the email and nothing else', async () => {
    signInAs('OWNER');
    const withEmail = await updateBranch(ATLAS_COLOMBO_BRANCH_ID, { email: 'CMB@atlas.lk' });
    expect(withEmail).toMatchObject({ email: 'cmb@atlas.lk', name: 'Colombo', code: 'CMB' });
    expect(await updateBranch(ATLAS_COLOMBO_BRANCH_ID, { email: null })).toMatchObject({
      email: null,
    });

    const nullName = apiClient.patch(`/branches/${ATLAS_COLOMBO_BRANCH_ID}`, { name: null });
    expect(await failure(nullName)).toMatchObject({
      status: 400,
      fieldErrors: [{ field: 'name', code: 'REQUIRED' }],
    });
  });

  it('keeps one branch active', async () => {
    signInAs('OWNER');
    await updateBranch(ATLAS_NUGEGODA_BRANCH_ID, { active: false });
    expect(await failure(updateBranch(ATLAS_COLOMBO_BRANCH_ID, { active: false }))).toMatchObject({
      status: 422,
      code: 'LAST_ACTIVE_BRANCH',
    });
  });
});
