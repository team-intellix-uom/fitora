import type { Role } from '@/lib/auth';

import { registerBuiltInProfileTabs } from './builtInTabs';
import { getMemberProfileTabs, registerMemberProfileTab } from './profileTabs';

const Dummy = () => null;

/**
 * The registry is module state and other features (and this one, via index.ts)
 * register tabs on import, so these tests only look at the tabs they add.
 */
const testIds = (role?: Role) =>
  getMemberProfileTabs(role)
    .map((t) => t.id)
    .filter((id) => id.startsWith('test-'));

describe('member profile tab registry', () => {
  it('sorts by order, filters by role and supports unregistering', () => {
    const before = getMemberProfileTabs().length;

    const offB = registerMemberProfileTab({
      id: 'test-billing',
      label: 'Invoices',
      order: 30,
      roles: ['OWNER', 'FINANCE'],
      component: Dummy,
    });
    const offA = registerMemberProfileTab({
      id: 'test-first',
      label: 'First',
      order: 5,
      component: Dummy,
    });

    expect(testIds()).toEqual(['test-first', 'test-billing']);
    expect(testIds('TRAINER')).toEqual(['test-first']);
    expect(testIds('FINANCE')).toEqual(['test-first', 'test-billing']);

    offA();
    offB();
    expect(testIds()).toEqual([]);
    expect(getMemberProfileTabs()).toHaveLength(before);
  });

  it('replaces a tab registered twice with the same id', () => {
    const off1 = registerMemberProfileTab({
      id: 'test-x',
      label: 'One',
      order: 1,
      component: Dummy,
    });
    const off2 = registerMemberProfileTab({
      id: 'test-x',
      label: 'Two',
      order: 1,
      component: Dummy,
    });
    expect(
      getMemberProfileTabs()
        .filter((t) => t.id === 'test-x')
        .map((t) => t.label),
    ).toEqual(['Two']);
    off1();
    off2();
    expect(testIds()).toEqual([]);
  });
});

describe('built-in profile tabs', () => {
  // Idempotent: registering again replaces the same ids.
  beforeAll(() => registerBuiltInProfileTabs());

  const builtIn = (role?: Role) =>
    getMemberProfileTabs(role)
      .map((t) => t.id)
      .filter((id) => ['overview', 'documents', 'notes'].includes(id));

  it('registers Overview, Documents and Notes in that order', () => {
    expect(builtIn('OWNER')).toEqual(['overview', 'documents', 'notes']);
    expect(builtIn('RECEPTIONIST')).toEqual(['overview', 'documents', 'notes']);
  });

  it('shows a trainer only the overview (no notes or documents)', () => {
    expect(builtIn('TRAINER')).toEqual(['overview']);
  });

  it('leaves room before Documents for other modules’ tabs', () => {
    const order = (id: string) => getMemberProfileTabs().find((t) => t.id === id)?.order ?? NaN;
    expect(order('overview')).toBeLessThan(20);
    expect(order('documents')).toBeGreaterThan(60);
  });
});
