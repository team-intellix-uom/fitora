import type { ComponentType } from 'react';

import type { UUID } from '@/lib/api/types';
import type { Role } from '@/lib/auth';

/**
 * Extension registry for the member profile screen.
 *
 * Other features add tabs WITHOUT editing the members feature, e.g. in
 * src/features/billing/index.ts:
 *
 *   import { registerMemberProfileTab } from '@/features/members';
 *   registerMemberProfileTab({
 *     id: 'billing', label: 'Invoices', order: 40, roles: ['OWNER', 'FINANCE'],
 *     component: lazy(() => import('./components/MemberInvoicesTab')),
 *   });
 *
 * The member profile page renders getMemberProfileTabs(user.role).
 */
export interface MemberProfileTabProps {
  memberId: UUID;
}

export interface MemberProfileTab {
  /** Unique id; registering the same id again replaces the tab. */
  id: string;
  label: string;
  /** Lower = further left. */
  order: number;
  /** Omit to show to every role that can open a member profile. */
  roles?: readonly Role[];
  component: ComponentType<MemberProfileTabProps>;
}

const tabs: MemberProfileTab[] = [];

/** Returns an unregister function (handy in tests). */
export function registerMemberProfileTab(tab: MemberProfileTab): () => void {
  const existing = tabs.findIndex((t) => t.id === tab.id);
  if (existing >= 0) tabs.splice(existing, 1, tab);
  else tabs.push(tab);

  return () => {
    const index = tabs.indexOf(tab);
    if (index >= 0) tabs.splice(index, 1);
  };
}

/** Registered tabs sorted by `order`, optionally filtered to those visible for `role`. */
export function getMemberProfileTabs(role?: Role): MemberProfileTab[] {
  return tabs
    .filter((t) => !role || !t.roles || t.roles.includes(role))
    .sort((a, b) => a.order - b.order);
}
