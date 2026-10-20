import { Users } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { FeatureModule } from '@/lib/router';

import { MEMBERS_ROLES, MEMBER_MANAGER_ROLES } from './access';

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.members,
      page: () => import('./pages/MembersPage'),
      roles: MEMBERS_ROLES,
    },
    {
      path: ROUTES.app.memberNew,
      page: () => import('./pages/RegisterMemberPage'),
      roles: MEMBER_MANAGER_ROLES,
    },
    {
      // React Router ranks the static /new above this dynamic segment.
      path: ROUTES.app.memberProfile,
      page: () => import('./pages/MemberProfilePage'),
      roles: MEMBERS_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Members',
      path: ROUTES.app.members,
      icon: Users,
      roles: MEMBERS_ROLES,
      order: 200,
    },
  ],
};
