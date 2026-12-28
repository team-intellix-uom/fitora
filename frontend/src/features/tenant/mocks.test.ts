import type { ApiError } from '@/lib/api/errors';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_TENANT_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  branchesOf,
  setMockTenant,
} from '@/mocks/db';

import {
  changeTenantStatus,
  createBranch,
  getTenant,
  getTenantBranches,
  listBranches,
  listTenants,
  registerTenant,
  updateBranch,
} from './api';
import { signInAs } from './testUtils';
import type { RegisterTenantRequest } from './types';

/** The rejection of `promise`, as the ApiError the client turns it into. */
async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    return error as ApiError;
  }
  throw new Error('Expected the request to fail');
}

const NEW_GYM: RegisterTenantRequest = {
  gym: {
    name: 'Iron Forge',
    slug: 'iron-forge',
    contactPhone: '+94771234567',
    address: '12 Galle Road, Colombo 03',
  },
  owner: { fullName: 'Sunil Silva', email: 'sunil@ironforge.lk', phone: '+94771234568' },
  plan: 'STANDARD',
  startTrial: true,
};

const NEW_BRANCH = {
  name: 'Dehiwala',
  code: 'DHW',
  address: '5 Station Road, Dehiwala',
  phone: '+94112345678',
};

describe('tenant mock API (docs/api/tenant.md)', () => {
  describe('platform tenants', () => {
    beforeEach(() => signInAs('SUPER_ADMIN'));

    it('lists tenants newest first with paging', async () => {
      const page = await listTenants({ size: 5 });
      expect(page.totalElements).toBe(12);
      expect(page.totalPages).toBe(3);
      expect(page.content).toHaveLength(5);
      const dates = page.content.map((t) => t.createdAt);
      expect(dates).toEqual([...dates].sort().reverse());
    });

    it('filters by status, plan and search', async () => {
      const suspended = await listTenants({ status: 'SUSPENDED', size: 100 });
      expect(suspended.content.length).toBeGreaterThan(0);
      expect(suspended.content.every((t) => t.status === 'SUSPENDED')).toBe(true);

      const premium = await listTenants({ plan: 'PREMIUM', size: 100 });
      expect(premium.content.length).toBeGreaterThan(0);
      expect(premium.content.every((t) => t.plan === 'PREMIUM')).toBe(true);

      const atlas = await listTenants({ search: 'ATLAS' });
      expect(atlas.content.map((t) => t.id)).toEqual([ATLAS_TENANT_ID]);
      expect(atlas.content[0]).toMatchObject({
        branchCount: 2,
        ownerEmail: 'owner@atlasfitness.lk',
      });
    });

    it('registers a gym with a Main branch, then rejects a duplicate slug and owner email', async () => {
      const tenant = await registerTenant(NEW_GYM);
      expect(tenant).toMatchObject({ status: 'TRIAL', plan: 'STANDARD', branchCount: 1 });
      expect(tenant.subscription.trialEndsOn).not.toBeNull();
      expect(await getTenantBranches(tenant.id)).toEqual([
        expect.objectContaining({ name: 'Main', code: 'MAIN', active: true }),
      ]);
      // Other features' mocks see the new tenant's branch.
      expect(branchesOf(tenant.id)).toHaveLength(1);

      const slugTaken = await failure(registerTenant(NEW_GYM));
      expect(slugTaken.status).toBe(409);
      expect(slugTaken.code).toBe('TENANT_SLUG_TAKEN');
      expect(slugTaken.fieldErrors[0]?.field).toBe('gym.slug');

      const emailTaken = await failure(
        registerTenant({ ...NEW_GYM, gym: { ...NEW_GYM.gym, slug: 'iron-forge-2' } }),
      );
      expect(emailTaken.code).toBe('OWNER_EMAIL_TAKEN');
      expect(emailTaken.fieldErrors[0]?.field).toBe('owner.email');
    });

    it('validates the registration body', async () => {
      const error = await failure(
        registerTenant({ ...NEW_GYM, gym: { ...NEW_GYM.gym, slug: 'Bad Slug' } }),
      );
      expect(error.status).toBe(400);
      expect(error.code).toBe('VALIDATION_FAILED');
      expect(error.fieldErrors.map((f) => f.field)).toContain('gym.slug');
    });

    it('uses the contract fieldErrors codes', async () => {
      const error = await failure(
        registerTenant({
          ...NEW_GYM,
          gym: { ...NEW_GYM.gym, name: ' ', slug: 'bad slug', contactPhone: '0771234567' },
          owner: { ...NEW_GYM.owner, fullName: 'X', email: 'not-an-email' },
        }),
      );
      const codes = Object.fromEntries(error.fieldErrors.map((f) => [f.field, f.code]));
      expect(codes).toEqual({
        'gym.name': 'REQUIRED',
        'gym.slug': 'INVALID_SLUG',
        'gym.contactPhone': 'INVALID_PHONE',
        'owner.fullName': 'TOO_SHORT',
        'owner.email': 'INVALID_EMAIL',
      });
    });

    it('lower-cases the slug before checking it, like the backend', async () => {
      const tenant = await registerTenant({
        ...NEW_GYM,
        gym: { ...NEW_GYM.gym, slug: ' Iron-Forge ' },
      });
      expect(tenant.slug).toBe('iron-forge');
    });

    it('sorts like the backend and rejects bad list parameters', async () => {
      const byName = await listTenants({ sort: 'name', size: 100 });
      const names = byName.content.map((t) => t.name.toLowerCase());
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));

      const bySlug = await listTenants({ sort: 'slug,desc', size: 100 });
      const slugs = bySlug.content.map((t) => t.slug);
      expect(slugs).toEqual([...slugs].sort((a, b) => b.localeCompare(a)));

      const badSort = await failure(listTenants({ sort: 'ownerEmail,asc' }));
      expect(badSort.status).toBe(400);
      expect(badSort.fieldErrors).toEqual([
        expect.objectContaining({ field: 'sort', code: 'INVALID_SORT' }),
      ]);

      const badQuery = await failure(
        listTenants({ status: 'CLOSED' as never, plan: 'GOLD' as never, size: 101 }),
      );
      expect(badQuery.fieldErrors.map((f) => [f.field, f.code])).toEqual([
        ['status', 'INVALID_FORMAT'],
        ['plan', 'INVALID_FORMAT'],
        ['size', 'OUT_OF_RANGE'],
      ]);
    });

    it('follows the status transition table', async () => {
      // Pulse Studio starts in TRIAL.
      const suspended = await changeTenantStatus(PULSE_TENANT_ID, {
        action: 'SUSPEND',
        reason: 'Unpaid',
      });
      expect(suspended).toMatchObject({ status: 'SUSPENDED', statusReason: 'Unpaid' });

      const again = await failure(
        changeTenantStatus(PULSE_TENANT_ID, { action: 'SUSPEND', reason: 'Again' }),
      );
      expect(again.status).toBe(422);
      expect(again.code).toBe('INVALID_STATUS_TRANSITION');

      const active = await changeTenantStatus(PULSE_TENANT_ID, { action: 'ACTIVATE' });
      expect(active.status).toBe('ACTIVE');
      expect(active.subscription.currentPeriodEndsOn).not.toBeNull();

      await changeTenantStatus(PULSE_TENANT_ID, { action: 'CANCEL', reason: 'Closed' });
      const reopen = await failure(changeTenantStatus(PULSE_TENANT_ID, { action: 'ACTIVATE' }));
      expect(reopen.code).toBe('INVALID_STATUS_TRANSITION');
    });

    it('requires a reason to suspend or cancel', async () => {
      const error = await failure(changeTenantStatus(ATLAS_TENANT_ID, { action: 'CANCEL' }));
      expect(error.status).toBe(400);
      expect(error.fieldErrors[0]).toMatchObject({ field: 'reason', code: 'REQUIRED' });

      // Checked before the tenant is looked up, as on the backend.
      const unknownTenant = await failure(
        changeTenantStatus('00000000-0000-0000-0000-00000000dead', { action: 'SUSPEND' }),
      );
      expect(unknownTenant.status).toBe(400);

      const tooLong = await failure(
        changeTenantStatus(ATLAS_TENANT_ID, { action: 'SUSPEND', reason: 'x'.repeat(501) }),
      );
      expect(tooLong.fieldErrors[0]).toMatchObject({ field: 'reason', code: 'TOO_LONG' });
    });

    it('returns 404 TENANT_NOT_FOUND for an unknown tenant', async () => {
      const error = await failure(getTenant('00000000-0000-0000-0000-00000000dead'));
      expect(error.status).toBe(404);
      expect(error.code).toBe('TENANT_NOT_FOUND');
    });

    it('is for SUPER_ADMIN only', async () => {
      signInAs('OWNER');
      expect((await failure(listTenants({}))).status).toBe(403);
      expect((await failure(getTenant(ATLAS_TENANT_ID))).status).toBe(403);
    });
  });

  describe('branches', () => {
    it('lists every branch for the owner and only assigned ones for other staff', async () => {
      signInAs('OWNER');
      expect((await listBranches()).map((b) => b.name)).toEqual(['Colombo', 'Nugegoda']);

      signInAs('RECEPTIONIST');
      expect((await listBranches()).map((b) => b.id)).toEqual([ATLAS_COLOMBO_BRANCH_ID]);
    });

    it('lets the owner add a branch and rejects a duplicate code', async () => {
      signInAs('OWNER');
      const branch = await createBranch(NEW_BRANCH);
      expect(branch).toMatchObject({ name: 'Dehiwala', code: 'DHW', active: true, email: null });
      expect(await listBranches()).toHaveLength(3);

      const error = await failure(createBranch({ ...NEW_BRANCH, code: 'cmb' }));
      expect(error.status).toBe(409);
      expect(error.code).toBe('BRANCH_CODE_TAKEN');
      expect(error.fieldErrors[0]?.field).toBe('code');
    });

    it('updates settings but keeps one active branch', async () => {
      signInAs('OWNER');
      const renamed = await updateBranch(ATLAS_COLOMBO_BRANCH_ID, { name: 'Colombo 07' });
      expect(renamed.name).toBe('Colombo 07');

      await updateBranch(ATLAS_COLOMBO_BRANCH_ID, { active: false });
      const last = (await listBranches()).find((b) => b.active)!;
      const error = await failure(updateBranch(last.id, { active: false }));
      expect(error.status).toBe(422);
      expect(error.code).toBe('LAST_ACTIVE_BRANCH');
    });

    it('uses the contract fieldErrors codes for branches', async () => {
      signInAs('OWNER');
      const created = await failure(
        createBranch({ ...NEW_BRANCH, code: 'way-too-long-code', timezone: 'Mars/Olympus' }),
      );
      expect(created.fieldErrors.map((f) => [f.field, f.code])).toEqual([
        ['code', 'INVALID_BRANCH_CODE'],
        ['timezone', 'INVALID_TIMEZONE'],
      ]);

      // PATCH: null clears only the email; null for another field is REQUIRED.
      const patched = await failure(
        updateBranch(ATLAS_COLOMBO_BRANCH_ID, { name: null as never, email: null }),
      );
      expect(patched.fieldErrors).toEqual([
        expect.objectContaining({ field: 'name', code: 'REQUIRED' }),
      ]);
    });

    it('refuses branch writes for non-owners and every call for members', async () => {
      signInAs('RECEPTIONIST');
      expect((await failure(createBranch(NEW_BRANCH))).status).toBe(403);
      signInAs('MEMBER');
      expect((await failure(listBranches())).status).toBe(403);
    });

    it('isolates tenants: another tenant’s branch is never listed and is a 404', async () => {
      setMockTenant(PULSE_TENANT_ID);
      signInAs('OWNER');

      expect((await listBranches()).map((b) => b.id)).toEqual([PULSE_KANDY_BRANCH_ID]);
      const error = await failure(updateBranch(ATLAS_COLOMBO_BRANCH_ID, { name: 'Hijacked' }));
      expect(error.status).toBe(404);
      expect(error.code).toBe('BRANCH_NOT_FOUND');

      // Branch codes are unique per tenant only.
      expect((await createBranch({ ...NEW_BRANCH, code: 'CMB' })).code).toBe('CMB');
    });
  });
});
