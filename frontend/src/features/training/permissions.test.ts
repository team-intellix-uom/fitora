import { createMockUser } from '@/lib/auth/mockAuth';

import { MOCK_TRAINERS } from './mocks';
import { canAddTrainer, packagePermissions, trainerPermissions } from './permissions';

describe('trainerPermissions', () => {
  const owner = createMockUser('OWNER');
  const reception = createMockUser('RECEPTIONIST');
  const kasun = createMockUser('TRAINER');

  it('lets the owner change everything', () => {
    expect(trainerPermissions(owner, MOCK_TRAINERS.kasun)).toEqual({
      canEditProfile: true,
      canEditAdminFields: true,
      canDeactivate: true,
      canEditSchedule: true,
    });
    expect(canAddTrainer(owner)).toBe(true);
  });

  it('lets a trainer edit their own profile and schedule, not branches or active', () => {
    expect(kasun.id).toBe(MOCK_TRAINERS.kasun);
    expect(trainerPermissions(kasun, MOCK_TRAINERS.kasun)).toEqual({
      canEditProfile: true,
      canEditAdminFields: false,
      canDeactivate: false,
      canEditSchedule: true,
    });
    expect(canAddTrainer(kasun)).toBe(false);
  });

  it("gives a trainer nothing on someone else's profile", () => {
    expect(Object.values(trainerPermissions(kasun, MOCK_TRAINERS.tharushi))).not.toContain(true);
  });

  it('keeps reception read-only', () => {
    expect(Object.values(trainerPermissions(reception, MOCK_TRAINERS.kasun))).not.toContain(true);
    expect(canAddTrainer(reception)).toBe(false);
    expect(Object.values(trainerPermissions(null, MOCK_TRAINERS.kasun))).not.toContain(true);
  });
});

describe('packagePermissions', () => {
  it('lets the owner manage and sell, reception sell, and finance only read', () => {
    expect(packagePermissions(createMockUser('OWNER'))).toEqual({ canManage: true, canSell: true });
    expect(packagePermissions(createMockUser('RECEPTIONIST'))).toEqual({
      canManage: false,
      canSell: true,
    });
    expect(packagePermissions(createMockUser('FINANCE'))).toEqual({
      canManage: false,
      canSell: false,
    });
    expect(packagePermissions(null)).toEqual({ canManage: false, canSell: false });
  });
});
