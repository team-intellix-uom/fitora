/**
 * Public API of the Members feature — the ONLY file other code may import from:
 *   import { membersFeature } from '@/features/members';
 */
import { defineFeature } from '@/lib/router';

import { registerBuiltInProfileTabs } from './builtInTabs';
import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const membersFeature = defineFeature({ meta: featureMeta, routes, nav });

// Overview, Documents and Notes; other features add theirs from their own index.
registerBuiltInProfileTabs();

export { DigitalMemberCard, type DigitalMemberCardProps } from './components/DigitalMemberCard';
export { WarningBanner, type WarningBannerProps } from './components/WarningBanner';
export { memberProfilePath } from './paths';
export type { HealthWarning, Member, MemberSummary, Severity } from './types';

export {
  getMemberProfileTabs,
  registerMemberProfileTab,
  type MemberProfileTab,
  type MemberProfileTabProps,
} from './profileTabs';
export { handlers as mockHandlers } from './mocks';
