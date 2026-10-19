import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

import type { Role } from '@/lib/auth/roles';

/**
 * The contract every feature exposes from its index.ts. The app shell
 * (src/app/features.ts) composes these into the router and the navigation, so
 * adding a feature never requires editing another feature's files.
 */

export interface FeatureMeta {
  /** Backend module number (docs/contracts.md); null for a shared module with no number. */
  module: number | null;
  /** Human-readable module name. */
  name: string;
  /** Team member who owns the module. */
  owner: string;
}

/** The app area (layout) a route renders in. */
export type Shell = 'auth' | 'staff' | 'platform' | 'portal';

/** A lazily loaded page module; the page must be the module's default export. */
export type PageLoader = () => Promise<{ default: ComponentType }>;

export interface FeatureRoute {
  /** Absolute path — use the constants in src/app/router/routes.ts. */
  path: string;
  page: PageLoader;
  /**
   * Restrict to these roles (in addition to the shell's own guard).
   * Omit to allow every role that can enter the shell.
   */
  roles?: readonly Role[];
}

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  /** Roles that see this item. Keep in sync with the route's `roles`. */
  roles: readonly Role[];
  /** Sort position within the shell's navigation (lower = higher up). */
  order: number;
  /** Match the path exactly (for index-like routes such as /portal). */
  end?: boolean;
}

export interface FeatureModule {
  meta: FeatureMeta;
  routes?: Partial<Record<Shell, FeatureRoute[]>>;
  nav?: Partial<Record<Exclude<Shell, 'auth'>, NavItem[]>>;
}

/** Identity helper that gives feature modules full type inference. */
export function defineFeature(feature: FeatureModule): FeatureModule {
  return feature;
}
