import { render, type RenderOptions } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom';

import { AppProviders } from '@/app/providers/AppProviders';
import { createAppRoutes, ROUTER_FUTURE_FLAGS } from '@/app/router/router';
import type { AuthUser, Role } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { createQueryClient } from '@/lib/query/queryClient';

export interface ProviderOptions {
  /** Initial URL. */
  route?: string;
  /** Signed-in user: a Role (builds a demo user), a full AuthUser, or null (signed out). */
  user?: Role | AuthUser | null;
  /**
   * Ignore `user` and run the real session restore instead (hits the MSW
   * /auth/refresh handler), e.g. to test loading states.
   */
  restoreSession?: boolean;
}

export function testUser(role: Role): AuthUser {
  return createMockUser(role);
}

function initialUser({
  user = null,
  restoreSession,
}: ProviderOptions): AuthUser | null | undefined {
  if (restoreSession) return undefined;
  return typeof user === 'string' ? testUser(user) : user;
}

export function createTestQueryClient() {
  return createQueryClient({ retry: false, gcTime: Infinity });
}

/** Render a component inside every app provider + a MemoryRouter. */
export function renderWithProviders(
  ui: ReactElement,
  {
    route = '/',
    user,
    restoreSession,
    ...options
  }: ProviderOptions & Omit<RenderOptions, 'wrapper'> = {},
) {
  const queryClient = createTestQueryClient();
  const result = render(
    <AppProviders queryClient={queryClient} initialUser={initialUser({ user, restoreSession })}>
      <MemoryRouter
        initialEntries={[route]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        {ui}
      </MemoryRouter>
    </AppProviders>,
    options,
  );
  return { ...result, queryClient, user: userEvent.setup() };
}

/** Render the REAL route tree (layouts, guards, lazy pages) at `route`. */
export function renderApp({ route = '/', ...rest }: ProviderOptions = {}) {
  const queryClient = createTestQueryClient();
  const router = createMemoryRouter(createAppRoutes(), {
    initialEntries: [route],
    future: ROUTER_FUTURE_FLAGS,
  });
  const result = render(
    <AppProviders queryClient={queryClient} initialUser={initialUser(rest)}>
      <RouterProvider router={router} future={{ v7_startTransition: true }} />
    </AppProviders>,
  );
  return { ...result, router, queryClient, user: userEvent.setup() };
}
