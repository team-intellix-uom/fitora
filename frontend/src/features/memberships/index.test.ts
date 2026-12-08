import * as memberships from './index';

/** Other features depend on these names; removing one is a breaking change. */
describe('memberships public API', () => {
  it('exports the membership status hook and badge', () => {
    expect(memberships.useMemberMembershipStatus).toEqual(expect.any(Function));
    expect(memberships.MembershipStatusBadge).toEqual(expect.any(Function));
  });

  it('exports the feature, its mocks and the (not yet called) profile tab registration', () => {
    expect(memberships.membershipsFeature).toBeDefined();
    expect(memberships.mockHandlers.length).toBeGreaterThan(0);
    expect(memberships.registerMembershipsTab).toEqual(expect.any(Function));
  });
});
