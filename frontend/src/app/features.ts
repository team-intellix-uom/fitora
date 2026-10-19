import { attendanceFeature } from '@/features/attendance';
import { authFeature } from '@/features/auth';
import { billingFeature } from '@/features/billing';
import { classesFeature } from '@/features/classes';
import { crmFeature } from '@/features/crm';
import { membersFeature } from '@/features/members';
import { membershipsFeature } from '@/features/memberships';
import { notificationsFeature } from '@/features/notifications';
import { platformFeature } from '@/features/platform';
import { portalFeature } from '@/features/portal';
import { reportingFeature } from '@/features/reporting';
import { tenantFeature } from '@/features/tenant';
import { trainingFeature } from '@/features/training';
import type { FeatureModule, NavItem, Shell } from '@/lib/router';

/**
 * Feature registry — the ONLY place features are wired into the app.
 * Adding a feature = one import + one array entry here. Routes and navigation
 * are derived from this list; order within a menu comes from NavItem.order.
 */
export const FEATURES: readonly FeatureModule[] = [
  authFeature,
  platformFeature,
  tenantFeature,
  crmFeature,
  membersFeature,
  membershipsFeature,
  trainingFeature,
  billingFeature,
  classesFeature,
  attendanceFeature,
  portalFeature,
  notificationsFeature,
  reportingFeature,
];

export function featureRoutes(shell: Shell) {
  return FEATURES.flatMap((f) => f.routes?.[shell] ?? []);
}

export function featureNav(shell: Exclude<Shell, 'auth'>): NavItem[] {
  return FEATURES.flatMap((f) => f.nav?.[shell] ?? []).sort((a, b) => a.order - b.order);
}
