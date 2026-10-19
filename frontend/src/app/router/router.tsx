import { createBrowserRouter, Outlet, type RouteObject } from 'react-router-dom';

import { NotFound } from '@/components/common';
import { STAFF_ROLES } from '@/lib/auth';
import type { FeatureRoute, Shell } from '@/lib/router';

import { featureRoutes } from '../features';
import { AuthLayout } from '../layouts/AuthLayout';
import { MemberPortalLayout } from '../layouts/MemberPortalLayout';
import { PlatformLayout } from '../layouts/PlatformLayout';
import { StaffLayout } from '../layouts/StaffLayout';

import { ProtectedRoute } from './ProtectedRoute';
import { RoleRedirect } from './RoleRedirect';
import { RouteError } from './RouteError';
import { ROUTES } from './routes';

/** Feature route -> React Router route: lazy page + optional per-route role guard. */
function toRouteObject(route: FeatureRoute): RouteObject {
  const leaf: RouteObject = {
    path: route.path,
    lazy: async () => ({ Component: (await route.page()).default }),
  };
  return route.roles ? { element: <ProtectedRoute roles={route.roles} />, children: [leaf] } : leaf;
}

const routesFor = (shell: Shell) => featureRoutes(shell).map(toRouteObject);

export function createAppRoutes(): RouteObject[] {
  return [
    {
      element: <Outlet />,
      errorElement: <RouteError />,
      children: [
        { path: ROUTES.root, element: <RoleRedirect /> },

        // Public auth screens
        { element: <AuthLayout />, children: routesFor('auth') },

        // SaaS operator console
        {
          element: <ProtectedRoute roles={['SUPER_ADMIN']} />,
          children: [{ element: <PlatformLayout />, children: routesFor('platform') }],
        },

        // Gym staff app
        {
          element: <ProtectedRoute roles={STAFF_ROLES} />,
          children: [
            {
              element: <StaffLayout />,
              children: [
                { path: ROUTES.app.root, element: <RoleRedirect /> },
                ...routesFor('staff'),
              ],
            },
          ],
        },

        // Member self-service portal
        {
          element: <ProtectedRoute roles={['MEMBER']} />,
          children: [{ element: <MemberPortalLayout />, children: routesFor('portal') }],
        },

        // Component gallery — not even bundled in production builds
        ...(import.meta.env.DEV
          ? [
              {
                path: ROUTES.dev.components,
                lazy: async () => ({
                  Component: (await import('../dev/DevComponentsPage')).default,
                }),
              },
            ]
          : []),

        { path: '*', element: <NotFound /> },
      ],
    },
  ];
}

export const ROUTER_FUTURE_FLAGS = {
  v7_fetcherPersist: true,
  v7_normalizeFormMethod: true,
  v7_relativeSplatPath: true,
  v7_skipActionErrorRevalidation: true,
} as const;

export function createAppRouter() {
  return createBrowserRouter(createAppRoutes(), { future: ROUTER_FUTURE_FLAGS });
}
