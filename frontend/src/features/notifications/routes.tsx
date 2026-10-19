import type { FeatureModule } from '@/lib/router';

// Notifications has no page of its own yet; it will own the top-bar bell
// (see AppShell) and may add a /app/notifications route later.
export const routes: FeatureModule['routes'] = {};

export const nav: FeatureModule['nav'] = {};
