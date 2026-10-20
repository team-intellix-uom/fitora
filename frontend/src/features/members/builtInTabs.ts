import { lazy } from 'react';

import { MEMBER_MANAGER_ROLES } from './access';
import { registerMemberProfileTab } from './profileTabs';

/**
 * The members feature's own profile tabs, registered like any other feature's
 * (see profileTabs.ts). Orders leave room for other modules: e.g. membership
 * 20, PT 30, billing 40, classes 50, attendance 60.
 */
export function registerBuiltInProfileTabs(): void {
  registerMemberProfileTab({
    id: 'overview',
    label: 'Overview',
    order: 10,
    component: lazy(() => import('./components/tabs/OverviewTab')),
  });
  registerMemberProfileTab({
    id: 'documents',
    label: 'Documents',
    order: 80,
    roles: MEMBER_MANAGER_ROLES,
    component: lazy(() => import('./components/tabs/DocumentsTab')),
  });
  registerMemberProfileTab({
    id: 'notes',
    label: 'Notes',
    order: 90,
    roles: MEMBER_MANAGER_ROLES,
    component: lazy(() => import('./components/tabs/NotesTab')),
  });
}
