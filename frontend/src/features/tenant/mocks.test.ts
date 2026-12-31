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
  changeTenantPlan,
  changeTenantStatus,
  createBranch,
  getTenant,
  listBranches,
  listTenantBranches,
  listTenantStatusHistory,
  registerTenant,
  searchTenants,
  updateBranch,
} from './api';
import { signInAs } from './testUtils';
import type {
  ChangeTenantPlanRequest,
  ChangeTenantStatusRequest,
  RegisterTenantRequest,
  TenantStatusAction,
  TenantSummary,
} from './types';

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

/** A body without a reason, which the type no longer allows: the server must refuse it. */
const withoutReason = (action: TenantStatusAction) => ({ action }) as ChangeTenantStatusRequest;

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

  it.each<TenantStatusAction>(['ACTIVATE', 'SUSPEND', 'CANCEL'])(
    'needs a reason to %s',
    async (action) => {
      const missing = { status: 400, fieldErrors: [{ field: 'reason', code: 'REQUIRED' }] };
      expect(
        await failure(changeTenantStatus(PULSE_TENANT_ID, withoutReason(action))),
      ).toMatchObject(missing);
      expect(
        await failure(changeTenantStatus(PULSE_TENANT_ID, { action, reason: '   ' })),
      ).toMatchObject(missing);
      expect(await getTenant(PULSE_TENANT_ID)).toMatchObject({ status: 'TRIAL' });
      expect(await listTenantStatusHistory(PULSE_TENANT_ID)).toHaveLength(1);
    },
  );

  it('follows the status table and keeps the latest reason', async () => {
    expect(
      await failure(changeTenantStatus(ATLAS_TENANT_ID, { action: 'ACTIVATE', reason: 'x' })),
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

    const active = await changeTenantStatus(PULSE_TENANT_ID, {
      action: 'ACTIVATE',
      reason: 'Paid',
    });
    expect(active).toMatchObject({ status: 'ACTIVE', statusReason: 'Paid' });

    await changeTenantStatus(PULSE_TENANT_ID, { action: 'CANCEL', reason: 'Closed' });
    expect(
      await failure(changeTenantStatus(PULSE_TENANT_ID, { action: 'ACTIVATE', reason: 'x' })),
    ).toMatchObject({ status: 422, detail: "A cancelled gym can't be activated." });
  });

  it('records a history entry for every change, newest first', async () => {
    const gym = await registerTenant(newGym);
    expect(await listTenantStatusHistory(gym.id)).toMatchObject([
      { action: 'REGISTER', fromStatus: null, toStatus: 'TRIAL', reason: null, changedBy: null },
    ]);

    await changeTenantStatus(gym.id, { action: 'SUSPEND', reason: ' Unpaid ' });
    await changeTenantStatus(gym.id, { action: 'ACTIVATE', reason: 'Paid' });
    await failure(changeTenantStatus(gym.id, { action: 'ACTIVATE', reason: 'twice' }));
    await changeTenantStatus(gym.id, { action: 'CANCEL', reason: 'Closed' });

    const history = await listTenantStatusHistory(gym.id);
    expect(history.map((h) => [h.action, h.fromStatus, h.toStatus, h.reason])).toEqual([
      ['CANCEL', 'ACTIVE', 'CANCELLED', 'Closed'],
      ['ACTIVATE', 'SUSPENDED', 'ACTIVE', 'Paid'],
      ['SUSPEND', 'TRIAL', 'SUSPENDED', 'Unpaid'],
      ['REGISTER', null, 'TRIAL', null],
    ]);
    expect(new Set(history.map((h) => h.id)).size).toBe(4);
    expect(history[0]!.changedAt).toBe((await getTenant(gym.id)).statusChangedAt);
    expect(history[0]).not.toHaveProperty('tenantId');
  });

  it('seeds a history that matches each gym', async () => {
    expect(await listTenantStatusHistory(ATLAS_TENANT_ID)).toMatchObject([
      { action: 'REGISTER', toStatus: 'ACTIVE' },
    ]);
    const [suspended] = (await searchTenants({ status: 'SUSPENDED' })).content;
    const gym = await getTenant(suspended!.id);
    expect(await listTenantStatusHistory(gym.id)).toMatchObject([
      { action: 'SUSPEND', fromStatus: 'ACTIVE', toStatus: 'SUSPENDED', reason: gym.statusReason },
      { action: 'REGISTER', toStatus: 'ACTIVE' },
    ]);
  });

  it('keeps the status history for the Super Admin only', async () => {
    signInAs('OWNER');
    expect(await failure(listTenantStatusHistory(ATLAS_TENANT_ID))).toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
  });

  it('answers 404 for an unknown gym', async () => {
    const missing = '00000000-0000-0000-0000-0000000000ff';
    expect(await failure(getTenant(missing))).toMatchObject({
      status: 404,
      code: 'TENANT_NOT_FOUND',
    });
    expect(await failure(listTenantBranches(missing))).toMatchObject({ status: 404 });
    expect(await failure(listTenantStatusHistory(missing))).toMatchObject({
      status: 404,
      code: 'TENANT_NOT_FOUND',
    });
    expect(
      await failure(changeTenantPlan(missing, { plan: 'PREMIUM', reason: 'x' })),
    ).toMatchObject({ status: 404, code: 'TENANT_NOT_FOUND' });
  });
});

describe('gym currency mock (FR-TEN-02)', () => {
  beforeEach(() => {
    signInAs('SUPER_ADMIN');
  });

  it('defaults to LKR and keeps the chosen currency', async () => {
    expect((await registerTenant(newGym)).currency).toBe('LKR');
    const usd = await registerTenant({
      ...newGym,
      gym: { ...newGym.gym, slug: 'titan-usd' },
      owner: { ...newGym.owner, email: 'usd@titan.lk' },
      currency: 'USD',
    });
    expect(usd.currency).toBe('USD');
    expect((await getTenant(usd.id)).currency).toBe('USD');
    expect((await searchTenants({ search: 'titan-usd' })).content).toMatchObject([
      { currency: 'USD' },
    ]);
    expect((await getTenant(ATLAS_TENANT_ID)).currency).toBe('LKR');
  });

  it.each(['JPY', 'usd', '', 42])('refuses currency %j', async (currency) => {
    const body = { ...newGym, currency } as unknown as RegisterTenantRequest;
    expect(await failure(registerTenant(body))).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      fieldErrors: [{ field: 'currency', code: 'INVALID_FORMAT' }],
    });
  });
});

describe('plan change mock (FR-TEN-08)', () => {
  beforeEach(() => {
    signInAs('SUPER_ADMIN');
  });

  it('changes the plan, keeps the status and records it', async () => {
    await changeTenantStatus(PULSE_TENANT_ID, { action: 'SUSPEND', reason: 'Unpaid' });

    const gym = await changeTenantPlan(PULSE_TENANT_ID, { plan: 'PREMIUM', reason: ' Bigger ' });

    expect(gym).toMatchObject({
      plan: 'PREMIUM',
      status: 'SUSPENDED',
      statusReason: 'Unpaid',
      subscription: { plan: 'PREMIUM', status: 'SUSPENDED' },
    });
    const [latest, suspended] = await listTenantStatusHistory(PULSE_TENANT_ID);
    expect(latest).toMatchObject({
      action: 'CHANGE_PLAN',
      fromStatus: 'SUSPENDED',
      toStatus: 'SUSPENDED',
      fromPlan: 'BASIC',
      toPlan: 'PREMIUM',
      reason: 'Bigger',
      changedBy: null,
    });
    expect(suspended).toMatchObject({ action: 'SUSPEND', fromPlan: null, toPlan: null });
  });

  it('does nothing for the same plan', async () => {
    const before = await getTenant(ATLAS_TENANT_ID);
    expect(await changeTenantPlan(ATLAS_TENANT_ID, { plan: 'PREMIUM', reason: 'x' })).toEqual(
      before,
    );
    expect(await listTenantStatusHistory(ATLAS_TENANT_ID)).toHaveLength(1);
  });

  it('refuses a cancelled gym, even for the same plan', async () => {
    await changeTenantStatus(PULSE_TENANT_ID, { action: 'CANCEL', reason: 'Closed' });
    for (const plan of ['PREMIUM', 'BASIC'] as const) {
      expect(await failure(changeTenantPlan(PULSE_TENANT_ID, { plan, reason: 'x' }))).toMatchObject(
        { status: 422, code: 'TENANT_CANCELLED' },
      );
    }
    expect(await getTenant(PULSE_TENANT_ID)).toMatchObject({ plan: 'BASIC' });
  });

  it('checks the plan and the reason', async () => {
    const send = (body: unknown) =>
      failure(changeTenantPlan(PULSE_TENANT_ID, body as ChangeTenantPlanRequest));
    expect((await send({})).fieldErrors).toMatchObject([
      { field: 'plan', code: 'REQUIRED' },
      { field: 'reason', code: 'REQUIRED' },
    ]);
    expect(await send({ plan: 'GOLD', reason: 'x' })).toMatchObject({
      status: 400,
      fieldErrors: [{ field: 'plan', code: 'INVALID_FORMAT' }],
    });
    expect(await send({ plan: 'PREMIUM', reason: '   ' })).toMatchObject({
      fieldErrors: [{ field: 'reason', code: 'REQUIRED' }],
    });
    expect(await send({ plan: 'PREMIUM', reason: 'x'.repeat(501) })).toMatchObject({
      fieldErrors: [{ field: 'reason', code: 'TOO_LONG' }],
    });
    expect(await listTenantStatusHistory(PULSE_TENANT_ID)).toHaveLength(1);
  });

  it('is for the Super Admin only', async () => {
    signInAs('OWNER');
    expect(
      await failure(changeTenantPlan(PULSE_TENANT_ID, { plan: 'PREMIUM', reason: 'x' })),
    ).toMatchObject({ status: 403, code: 'FORBIDDEN' });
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
