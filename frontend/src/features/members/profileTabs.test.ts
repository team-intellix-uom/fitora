import { getMemberProfileTabs, registerMemberProfileTab } from './profileTabs';

const Dummy = () => null;

describe('member profile tab registry', () => {
  it('starts empty, sorts by order, filters by role and supports unregistering', () => {
    expect(getMemberProfileTabs()).toEqual([]);

    const offB = registerMemberProfileTab({
      id: 'billing',
      label: 'Invoices',
      order: 30,
      roles: ['OWNER', 'FINANCE'],
      component: Dummy,
    });
    const offA = registerMemberProfileTab({
      id: 'overview',
      label: 'Overview',
      order: 10,
      component: Dummy,
    });

    expect(getMemberProfileTabs().map((t) => t.id)).toEqual(['overview', 'billing']);
    expect(getMemberProfileTabs('TRAINER').map((t) => t.id)).toEqual(['overview']);

    offA();
    offB();
    expect(getMemberProfileTabs()).toEqual([]);
  });

  it('replaces a tab registered twice with the same id', () => {
    const off1 = registerMemberProfileTab({ id: 'x', label: 'One', order: 1, component: Dummy });
    const off2 = registerMemberProfileTab({ id: 'x', label: 'Two', order: 1, component: Dummy });
    expect(getMemberProfileTabs().map((t) => t.label)).toEqual(['Two']);
    off1();
    off2();
  });
});
