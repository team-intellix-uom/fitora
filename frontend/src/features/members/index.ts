/**
 * Public API of the Members feature — the ONLY file other code may import from:
 *   import { membersFeature } from '@/features/members';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const membersFeature = defineFeature({ meta: featureMeta, routes, nav });

export {
  getMemberProfileTabs,
  registerMemberProfileTab,
  type MemberProfileTab,
  type MemberProfileTabProps,
} from './profileTabs';
export { handlers as mockHandlers } from './mocks';
